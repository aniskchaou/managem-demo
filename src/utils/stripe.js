const Stripe = require('stripe');

const getStripeClient = () => {
  if (!process.env.STRIPE_SECRET_KEY) return null;
  return new Stripe(process.env.STRIPE_SECRET_KEY);
};

const STRIPE_PRICING = {
  premium: {
    monthly: process.env.STRIPE_PREMIUM_MONTHLY_PRICE_ID || 'price_1Q0000000000001', // $12/month
    yearly: process.env.STRIPE_PREMIUM_YEARLY_PRICE_ID || 'price_1Q0000000000002', // $120/year
  },
  enterprise: {
    monthly: process.env.STRIPE_ENTERPRISE_MONTHLY_PRICE_ID || 'price_1Q0000000000003', // Custom
    yearly: process.env.STRIPE_ENTERPRISE_YEARLY_PRICE_ID || 'price_1Q0000000000004', // Custom
  },
};

/**
 * Determine if a plan change requires payment
 * Only charge for free → premium/enterprise upgrades
 * @returns {boolean} true if payment is required
 */
exports.isUpgradeRequiringPayment = (currentPlan, newPlan) => {
  const paidPlans = ['premium', 'enterprise'];
  const isFreeToPaid = currentPlan === 'free' && paidPlans.includes(newPlan);
  const isPaidToHigher =
    currentPlan === 'premium' && newPlan === 'enterprise'; // Premium to Enterprise might have cost diff
  return isFreeToPaid || isPaidToHigher;
};

/**
 * Create a Stripe checkout session for plan upgrade
 */
exports.createCheckoutSession = async (organizationId, organizationName, userId, userEmail, plan, billingCycle) => {
  try {
    const stripe = getStripeClient();
    if (!stripe) throw new Error('Stripe is not configured');

    const priceId = STRIPE_PRICING[plan][billingCycle];

    if (!priceId) {
      throw new Error(`Price ID not configured for ${plan} ${billingCycle}`);
    }

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      mode: 'subscription',
      customer_email: userEmail,
      client_reference_id: organizationId,
      metadata: {
        organizationId,
        organizationName,
        userId,
        plan,
        billingCycle,
      },
      success_url: `${process.env.CLIENT_URL || 'http://localhost:5173'}/billing?session_id={CHECKOUT_SESSION_ID}&org=${organizationId}&status=success`,
      cancel_url: `${process.env.CLIENT_URL || 'http://localhost:5173'}/billing?org=${organizationId}&status=cancelled`,
    });

    return session;
  } catch (error) {
    console.error('Error creating Stripe checkout session:', error);
    throw error;
  }
};

/**
 * Get checkout session details
 */
exports.getCheckoutSession = async (sessionId) => {
  try {
    const stripe = getStripeClient();
    if (!stripe) throw new Error('Stripe is not configured');

    const session = await stripe.checkout.sessions.retrieve(sessionId);
    return session;
  } catch (error) {
    console.error('Error retrieving Stripe session:', error);
    throw error;
  }
};

/**
 * Verify webhook signature
 */
exports.verifyWebhookSignature = (body, signature) => {
  try {
    const stripe = getStripeClient();
    if (!stripe) throw new Error('Stripe is not configured');

    return stripe.webhooks.constructEvent(body, signature, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (error) {
    console.error('Error verifying webhook signature:', error);
    throw error;
  }
};

/**
 * Get subscription details from Stripe
 */
exports.getStripeSubscription = async (subscriptionId) => {
  try {
    const stripe = getStripeClient();
    if (!stripe) throw new Error('Stripe is not configured');

    const subscription = await stripe.subscriptions.retrieve(subscriptionId);
    return subscription;
  } catch (error) {
    console.error('Error retrieving Stripe subscription:', error);
    throw error;
  }
};

module.exports = exports;
