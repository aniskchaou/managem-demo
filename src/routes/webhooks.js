const express = require('express');
const router = express.Router();
const stripeService = require('../utils/stripe');
const { Organization, Subscription, PaymentTransaction } = require('../models');
const { v4: uuidv4 } = require('uuid');
const { getPlanLimits, getPlanPricing } = require('../utils/planConfig');

const addMonths = (date, months) => {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
};

/**
 * Stripe webhook endpoint
 * Handles checkout.session.completed events
 */
router.post('/stripe', express.raw({ type: 'application/json' }), async (req, res, next) => {
  try {
    if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) {
      return res.status(400).json({ success: false, message: 'Stripe not configured' });
    }

    const signature = req.headers['stripe-signature'];
    if (!signature) {
      return res.status(400).json({ success: false, message: 'Missing Stripe signature' });
    }

    // Verify webhook signature
    let event;
    try {
      event = stripeService.verifyWebhookSignature(req.body, signature);
    } catch (verifyErr) {
      console.error('Webhook signature verification failed:', verifyErr);
      return res.status(400).json({ success: false, message: 'Invalid signature' });
    }

    // Handle checkout.session.completed
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object;
      console.log('Checkout session completed:', session.id);

      // Get organization from client_reference_id
      const organizationId = session.client_reference_id;
      const org = await Organization.findByPk(organizationId);

      if (!org) {
        console.error('Organization not found for checkout session:', organizationId);
        return res.json({ received: true });
      }

      // Find pending subscription
      let subscription = await Subscription.findOne({ where: { organizationId } });

      if (!subscription || !subscription.metadata?.pendingPlan) {
        console.error('No pending subscription found for org:', organizationId);
        return res.json({ received: true });
      }

      const pendingPlan = subscription.metadata.pendingPlan;
      const billingCycle = subscription.billingCycle || 'monthly';
      const limits = await getPlanLimits(pendingPlan);
      const now = new Date();
      const currentPeriodEnd = addMonths(now, billingCycle === 'yearly' ? 12 : 1);
      const amount = (await getPlanPricing(pendingPlan))[billingCycle];

      try {
        // Update organization plan
        await org.update({
          plan: pendingPlan,
          maxMembers: limits.maxMembers,
          maxProjects: limits.maxProjects,
          storageLimit: limits.storageLimit,
        });

        // Update subscription
        await subscription.update({
          plan: pendingPlan,
          status: 'active',
          externalSubscriptionId: session.subscription,
          currentPeriodStart: now,
          currentPeriodEnd,
          amount,
          metadata: {
            ...subscription.metadata,
            stripeSessionId: session.id,
            stripeSubscriptionId: session.subscription,
          },
        });

        // Create payment transaction record
        await PaymentTransaction.create({
          id: uuidv4(),
          organizationId: org.id,
          subscriptionId: subscription.id,
          userId: org.ownerId,
          amount,
          currency: session.currency?.toUpperCase() || 'USD',
          status: 'succeeded',
          provider: 'stripe',
          paymentMethod: session.payment_method_types?.[0] || 'card',
          description: `${billingCycle} ${pendingPlan} subscription`,
          metadata: {
            sessionId: session.id,
            subscriptionId: session.subscription,
            plan: pendingPlan,
          },
          paidAt: now,
        });

        console.log('Subscription activated for org:', organizationId, 'plan:', pendingPlan);
      } catch (updateErr) {
        console.error('Error updating subscription after payment:', updateErr);
      }
    }

    res.json({ received: true });
  } catch (err) {
    console.error('Webhook error:', err);
    next(err);
  }
});

module.exports = router;
