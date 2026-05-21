const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');
const {
  Organization,
  OrganizationMember,
  User,
  Project,
  ProjectMember,
  Team,
  TeamMember,
  Subscription,
  PaymentTransaction,
  OrganizationInvite,
} = require('../models');
const { Op } = require('sequelize');
const stripeService = require('../utils/stripe');
const { sendInviteEmail } = require('../utils/mailer');
const { getPlanLimits, getPlanPricing } = require('../utils/planConfig');

const addMonths = (date, months) => {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
};

const requireOrgAdmin = async (orgId, userId) => {
  const member = await OrganizationMember.findOne({ where: { organizationId: orgId, userId } });
  if (!member || !['owner', 'admin'].includes(member.role)) return null;
  return member;
};

exports.getOrganizations = async (req, res, next) => {
  try {
    const members = await OrganizationMember.findAll({ where: { userId: req.user.id } });
    const orgIds = members.map((m) => m.organizationId);

    const orgs = await Organization.findAll({
      where: { id: { [Op.in]: orgIds } },
      include: [{ model: User, as: 'owner', attributes: ['id', 'name', 'email', 'avatar'] }],
    });

    res.json({ success: true, data: orgs });
  } catch (err) {
    next(err);
  }
};

exports.getOrganization = async (req, res, next) => {
  try {
    const { orgSlug } = req.params;
    const org = await Organization.findOne({
      where: { slug: orgSlug },
      include: [
        { model: User, as: 'owner', attributes: ['id', 'name', 'email', 'avatar'] },
        { model: User, as: 'members', attributes: ['id', 'name', 'email', 'avatar', 'username'], through: { attributes: ['role'] } },
      ],
    });

    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });

    const isMember = await OrganizationMember.findOne({ where: { organizationId: org.id, userId: req.user.id } });
    if (!isMember) return res.status(403).json({ success: false, message: 'Access denied' });

    res.json({ success: true, data: org });
  } catch (err) {
    next(err);
  }
};

exports.createOrganization = async (req, res, next) => {
  try {
    const { name, description } = req.body;
    const slug = name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') +
      '-' + Math.floor(Math.random() * 10000);

    const org = await Organization.create({ name, slug, description, ownerId: req.user.id });
    await OrganizationMember.create({ organizationId: org.id, userId: req.user.id, role: 'owner' });

    res.status(201).json({ success: true, message: 'Organization created', data: org });
  } catch (err) {
    next(err);
  }
};

exports.updateOrganization = async (req, res, next) => {
  try {
    const { orgSlug } = req.params;
    const org = await Organization.findOne({ where: { slug: orgSlug } });
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });

    const member = await OrganizationMember.findOne({ where: { organizationId: org.id, userId: req.user.id } });
    if (!member || !['owner', 'admin'].includes(member.role)) {
      return res.status(403).json({ success: false, message: 'Insufficient permissions' });
    }

    const { name, description, website, logo, timezone, domains, workingDays, holidays, branding } = req.body;
    const updates = {};
    if (name !== undefined) updates.name = name;
    if (description !== undefined) updates.description = description;
    if (website !== undefined) updates.website = website;
    if (logo !== undefined) updates.logo = logo;
    if (timezone !== undefined) updates.timezone = timezone;
    if (domains !== undefined) updates.domains = domains;
    if (workingDays !== undefined) updates.workingDays = workingDays;
    if (holidays !== undefined) updates.holidays = holidays;
    if (branding !== undefined) updates.branding = branding;
    await org.update(updates);

    res.json({ success: true, message: 'Organization updated', data: org });
  } catch (err) {
    next(err);
  }
};

exports.updatePlan = async (req, res, next) => {
  try {
    const { orgSlug } = req.params;
    const { plan } = req.body;

    const org = await Organization.findOne({ where: { slug: orgSlug } });
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });

    const member = await OrganizationMember.findOne({ where: { organizationId: org.id, userId: req.user.id } });
    if (!member || !['owner', 'admin'].includes(member.role)) {
      return res.status(403).json({ success: false, message: 'Insufficient permissions' });
    }

    if (!['free', 'premium', 'enterprise'].includes(plan)) {
      return res.status(400).json({ success: false, message: 'Invalid plan selected' });
    }

    const limits = await getPlanLimits(plan);
    await org.update({
      plan,
      maxMembers: limits.maxMembers,
      maxProjects: limits.maxProjects,
      storageLimit: limits.storageLimit,
    });

    return res.json({ success: true, message: 'Plan updated successfully', data: org });
  } catch (err) {
    next(err);
  }
};

exports.subscribe = async (req, res, next) => {
  try {
    const { orgSlug } = req.params;
    const { plan, billingCycle = 'monthly', paymentMethod = 'demo-card' } = req.body;

    if (!['free', 'premium', 'enterprise'].includes(plan)) {
      return res.status(400).json({ success: false, message: 'Invalid plan selected' });
    }
    if (!['monthly', 'yearly'].includes(billingCycle)) {
      return res.status(400).json({ success: false, message: 'Invalid billing cycle' });
    }

    const org = await Organization.findOne({ where: { slug: orgSlug } });
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });

    const member = await requireOrgAdmin(org.id, req.user.id);
    if (!member) return res.status(403).json({ success: false, message: 'Insufficient permissions' });

    // Check if this is an upgrade requiring payment
    const isUpgrade = stripeService.isUpgradeRequiringPayment(org.plan, plan);

    if (isUpgrade && process.env.STRIPE_SECRET_KEY) {
      // Create Stripe checkout session for real payment
      try {
        const checkoutSession = await stripeService.createCheckoutSession(
          org.id,
          org.name,
          req.user.id,
          req.user.email,
          plan,
          billingCycle
        );

        // Store pending subscription intent
        let subscription = await Subscription.findOne({ where: { organizationId: org.id } });
        if (!subscription) {
          subscription = await Subscription.create({
            id: uuidv4(),
            organizationId: org.id,
            plan: org.plan, // Keep current plan until payment succeeds
            status: 'pending',
            billingCycle,
            amount: (await getPlanPricing(plan))[billingCycle],
            currency: 'USD',
            startedAt: new Date(),
            currentPeriodStart: new Date(),
            currentPeriodEnd: null,
            externalSubscriptionId: checkoutSession.id,
            metadata: { pendingPlan: plan, checkoutSessionId: checkoutSession.id },
          });
        } else {
          await subscription.update({
            status: 'pending',
            externalSubscriptionId: checkoutSession.id,
            metadata: { pendingPlan: plan, checkoutSessionId: checkoutSession.id },
          });
        }

        return res.json({
          success: true,
          message: 'Checkout session created. Redirecting to payment...',
          data: {
            checkoutUrl: checkoutSession.url,
            sessionId: checkoutSession.id,
            organization: org,
          },
        });
      } catch (stripeError) {
        console.error('Stripe checkout error:', stripeError);
        return res.status(500).json({
          success: false,
          message: 'Failed to create checkout session',
          error: stripeError.message,
        });
      }
    }

    // No payment required - apply plan change immediately (free→free, premium→premium, downgrades)
    const limits = await getPlanLimits(plan);
    const amount = (await getPlanPricing(plan))[billingCycle];
    const now = new Date();
    const currentPeriodEnd = plan === 'free' ? null : addMonths(now, billingCycle === 'yearly' ? 12 : 1);

    await org.update({
      plan,
      maxMembers: limits.maxMembers,
      maxProjects: limits.maxProjects,
      storageLimit: limits.storageLimit,
    });

    let subscription = await Subscription.findOne({ where: { organizationId: org.id } });
    if (!subscription) {
      subscription = await Subscription.create({
        id: uuidv4(),
        organizationId: org.id,
        plan,
        status: 'active',
        billingCycle,
        amount,
        currency: 'USD',
        startedAt: now,
        currentPeriodStart: now,
        currentPeriodEnd,
      });
    } else {
      await subscription.update({
        plan,
        status: 'active',
        billingCycle,
        amount,
        currency: 'USD',
        currentPeriodStart: now,
        currentPeriodEnd,
      });
    }

    // Create transaction record (no payment charge for free/same plans)
    if (amount > 0) {
      await PaymentTransaction.create({
        id: uuidv4(),
        organizationId: org.id,
        subscriptionId: subscription.id,
        userId: req.user.id,
        amount,
        currency: 'USD',
        status: 'succeeded',
        provider: 'demo',
        paymentMethod,
        description: `${billingCycle} ${plan} subscription`,
        metadata: { plan, billingCycle },
        paidAt: now,
      });
    }

    return res.json({
      success: true,
      message: 'Subscription updated successfully',
      data: { organization: org, subscription },
    });
  } catch (err) {
    next(err);
  }
};

exports.confirmCheckoutSession = async (req, res, next) => {
  try {
    const { orgSlug } = req.params;
    const { sessionId } = req.query;

    if (!sessionId || !process.env.STRIPE_SECRET_KEY) {
      return res.status(400).json({ success: false, message: 'Invalid or missing session ID' });
    }

    const org = await Organization.findOne({ where: { slug: orgSlug } });
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });

    const member = await requireOrgAdmin(org.id, req.user.id);
    if (!member) return res.status(403).json({ success: false, message: 'Insufficient permissions' });

    // Get session details from Stripe
    const session = await stripeService.getCheckoutSession(sessionId);

    if (session.payment_status !== 'paid') {
      return res.status(400).json({
        success: false,
        message: 'Payment not completed',
        paymentStatus: session.payment_status,
      });
    }

    // Get the pending subscription
    let subscription = await Subscription.findOne({ where: { organizationId: org.id } });

    if (!subscription || !subscription.metadata?.pendingPlan) {
      return res.status(400).json({
        success: false,
        message: 'No pending subscription found',
      });
    }

    const pendingPlan = subscription.metadata.pendingPlan;
    const limits = await getPlanLimits(pendingPlan);
    const now = new Date();

    // Get billing cycle from session metadata or default to monthly
    const billingCycle = subscription.billingCycle || 'monthly';
    const currentPeriodEnd = addMonths(now, billingCycle === 'yearly' ? 12 : 1);

    // Update org plan
    await org.update({
      plan: pendingPlan,
      maxMembers: limits.maxMembers,
      maxProjects: limits.maxProjects,
      storageLimit: limits.storageLimit,
    });

    // Update subscription
    const amount = (await getPlanPricing(pendingPlan))[billingCycle];
    await subscription.update({
      plan: pendingPlan,
      status: 'active',
      externalSubscriptionId: session.subscription,
      currentPeriodStart: now,
      currentPeriodEnd,
      amount,
      metadata: { stripeSessionId: sessionId, stripeSubscriptionId: session.subscription },
    });

    // Create payment transaction record
    await PaymentTransaction.create({
      id: uuidv4(),
      organizationId: org.id,
      subscriptionId: subscription.id,
      userId: req.user.id,
      amount,
      currency: session.currency?.toUpperCase() || 'USD',
      status: 'succeeded',
      provider: 'stripe',
      paymentMethod: session.payment_method_types?.[0] || 'card',
      description: `${billingCycle} ${pendingPlan} subscription`,
      metadata: { sessionId, subscriptionId: session.subscription, plan: pendingPlan },
      paidAt: now,
    });

    return res.json({
      success: true,
      message: 'Plan upgrade completed successfully',
      data: {
        organization: org,
        subscription,
      },
    });
  } catch (err) {
    console.error('Error confirming checkout session:', err);
    next(err);
  }
};

exports.getSubscription = async (req, res, next) => {
  try {
    const { orgSlug } = req.params;
    const org = await Organization.findOne({ where: { slug: orgSlug } });
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });

    const member = await OrganizationMember.findOne({ where: { organizationId: org.id, userId: req.user.id } });
    if (!member) return res.status(403).json({ success: false, message: 'Access denied' });

    const subscription = await Subscription.findOne({ where: { organizationId: org.id } });
    return res.json({
      success: true,
      data: {
        subscription: subscription || {
          organizationId: org.id,
          plan: org.plan,
          status: 'active',
          billingCycle: 'monthly',
          amount: (await getPlanPricing(org.plan))?.monthly || 0,
          currency: 'USD',
          startedAt: org.createdAt,
          currentPeriodStart: new Date(),
          currentPeriodEnd: null,
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.getPaymentHistory = async (req, res, next) => {
  try {
    const { orgSlug } = req.params;
    const org = await Organization.findOne({ where: { slug: orgSlug } });
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });

    const member = await OrganizationMember.findOne({ where: { organizationId: org.id, userId: req.user.id } });
    if (!member) return res.status(403).json({ success: false, message: 'Access denied' });

    const payments = await PaymentTransaction.findAll({
      where: { organizationId: org.id },
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email'] }],
      order: [['paidAt', 'DESC']],
      limit: 50,
    });

    return res.json({ success: true, data: { payments } });
  } catch (err) {
    next(err);
  }
};

exports.getMembers = async (req, res, next) => {
  try {
    const { orgSlug } = req.params;
    const org = await Organization.findOne({ where: { slug: orgSlug } });
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });

    const members = await OrganizationMember.findAll({
      where: { organizationId: org.id },
      include: [{ model: User, attributes: ['id', 'name', 'email', 'avatar', 'username'] }],
    });

    res.json({ success: true, data: members });
  } catch (err) {
    next(err);
  }
};

exports.inviteMember = async (req, res, next) => {
  try {
    const { orgSlug } = req.params;
    const { email, role = 'member', jobTitle = null, teamIds = [], projectIds = [] } = req.body;

    if (!email || typeof email !== 'string') {
      return res.status(400).json({ success: false, message: 'Email is required' });
    }
    if (!['admin', 'member', 'viewer'].includes(role)) {
      return res.status(400).json({ success: false, message: 'Invalid organization role' });
    }

    const org = await Organization.findOne({ where: { slug: orgSlug } });
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });

    const currentMember = await OrganizationMember.findOne({ where: { organizationId: org.id, userId: req.user.id } });
    if (!currentMember || !['owner', 'admin'].includes(currentMember.role)) {
      return res.status(403).json({ success: false, message: 'Insufficient permissions' });
    }

    const normalizedEmail = email.toLowerCase().trim();

    // Optional domain allow-list check
    const domainRules = Array.isArray(org.domains) ? org.domains : [];
    if (domainRules.length > 0) {
      const emailDomain = normalizedEmail.split('@')[1] || '';
      if (!domainRules.includes(emailDomain)) {
        return res.status(400).json({ success: false, message: `Email domain is not allowed for this organization (${emailDomain})` });
      }
    }

    const existingUser = await User.findOne({ where: { email: normalizedEmail } });
    if (existingUser) {
      const existingMembership = await OrganizationMember.findOne({ where: { organizationId: org.id, userId: existingUser.id } });
      if (existingMembership) {
        return res.status(409).json({ success: false, message: 'User is already a member' });
      }
    }

    const validTeams = await Team.findAll({
      where: {
        organizationId: org.id,
        ...(Array.isArray(teamIds) && teamIds.length ? { id: { [Op.in]: teamIds } } : {}),
      },
      attributes: ['id'],
    });
    const sanitizedTeamIds = validTeams.map((t) => t.id);

    const validProjects = await Project.findAll({
      where: {
        organizationId: org.id,
        ...(Array.isArray(projectIds) && projectIds.length ? { id: { [Op.in]: projectIds } } : {}),
      },
      attributes: ['id'],
    });
    const sanitizedProjectIds = validProjects.map((p) => p.id);

    const existingPending = await OrganizationInvite.findOne({
      where: {
        organizationId: org.id,
        email: normalizedEmail,
        status: 'pending',
        expiresAt: { [Op.gt]: new Date() },
      },
    });
    if (existingPending) {
      return res.status(409).json({ success: false, message: 'There is already a pending invitation for this email' });
    }

    const token = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const invite = await OrganizationInvite.create({
      id: uuidv4(),
      organizationId: org.id,
      invitedById: req.user.id,
      email: normalizedEmail,
      token,
      status: 'pending',
      orgRole: role,
      jobTitle,
      teamIds: sanitizedTeamIds,
      projectIds: sanitizedProjectIds,
      expiresAt,
      metadata: {},
    });

    const inviteLink = `${process.env.CLIENT_URL || 'http://localhost:5173'}/accept-invite?token=${token}`;
    await sendInviteEmail({
      to: normalizedEmail,
      inviterName: req.user.name || req.user.email,
      organizationName: org.name,
      inviteLink,
      roleLabel: `${jobTitle || role}`,
    });

    res.json({
      success: true,
      message: 'Invitation sent successfully',
      data: {
        inviteId: invite.id,
        email: normalizedEmail,
        inviteLink: process.env.NODE_ENV === 'production' ? undefined : inviteLink,
        expiresAt,
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.getInvitations = async (req, res, next) => {
  try {
    const { orgSlug } = req.params;
    const org = await Organization.findOne({ where: { slug: orgSlug } });
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });

    const member = await requireOrgAdmin(org.id, req.user.id);
    if (!member) return res.status(403).json({ success: false, message: 'Insufficient permissions' });

    const invites = await OrganizationInvite.findAll({
      where: { organizationId: org.id },
      include: [{ model: User, as: 'invitedBy', attributes: ['id', 'name', 'email'] }],
      order: [['createdAt', 'DESC']],
      limit: 100,
    });

    return res.json({ success: true, data: { invites } });
  } catch (err) {
    next(err);
  }
};

exports.revokeInvitation = async (req, res, next) => {
  try {
    const { orgSlug, inviteId } = req.params;
    const org = await Organization.findOne({ where: { slug: orgSlug } });
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });

    const member = await requireOrgAdmin(org.id, req.user.id);
    if (!member) return res.status(403).json({ success: false, message: 'Insufficient permissions' });

    const invite = await OrganizationInvite.findOne({ where: { id: inviteId, organizationId: org.id } });
    if (!invite) return res.status(404).json({ success: false, message: 'Invitation not found' });
    if (invite.status === 'accepted') {
      return res.status(400).json({ success: false, message: 'Cannot revoke an accepted invitation' });
    }

    await invite.update({ status: 'revoked' });
    return res.json({ success: true, message: 'Invitation revoked' });
  } catch (err) {
    next(err);
  }
};

exports.resendInvitation = async (req, res, next) => {
  try {
    const { orgSlug, inviteId } = req.params;
    const org = await Organization.findOne({ where: { slug: orgSlug } });
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });

    const member = await requireOrgAdmin(org.id, req.user.id);
    if (!member) return res.status(403).json({ success: false, message: 'Insufficient permissions' });

    const invite = await OrganizationInvite.findOne({ where: { id: inviteId, organizationId: org.id } });
    if (!invite) return res.status(404).json({ success: false, message: 'Invitation not found' });
    if (invite.status === 'accepted') {
      return res.status(400).json({ success: false, message: 'Invitation is already accepted' });
    }

    const token = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await invite.update({ token, expiresAt, status: 'pending', invitedById: req.user.id });

    const inviteLink = `${process.env.CLIENT_URL || 'http://localhost:5173'}/accept-invite?token=${token}`;
    await sendInviteEmail({
      to: invite.email,
      inviterName: req.user.name || req.user.email,
      organizationName: org.name,
      inviteLink,
      roleLabel: `${invite.jobTitle || invite.orgRole}`,
    });

    return res.json({
      success: true,
      message: 'Invitation resent',
      data: { inviteLink: process.env.NODE_ENV === 'production' ? undefined : inviteLink, expiresAt },
    });
  } catch (err) {
    next(err);
  }
};

exports.updateMemberRole = async (req, res, next) => {
  try {
    const { orgSlug, memberId } = req.params;
    const { role } = req.body;

    const org = await Organization.findOne({ where: { slug: orgSlug } });
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });

    const currentMember = await OrganizationMember.findOne({ where: { organizationId: org.id, userId: req.user.id } });
    if (!currentMember || !['owner', 'admin'].includes(currentMember.role)) {
      return res.status(403).json({ success: false, message: 'Insufficient permissions' });
    }

    const member = await OrganizationMember.findByPk(memberId);
    if (!member) return res.status(404).json({ success: false, message: 'Member not found' });
    if (member.role === 'owner') return res.status(403).json({ success: false, message: 'Cannot change owner role' });

    await member.update({ role });
    res.json({ success: true, message: 'Role updated' });
  } catch (err) {
    next(err);
  }
};

exports.removeMember = async (req, res, next) => {
  try {
    const { orgSlug, userId } = req.params;
    const org = await Organization.findOne({ where: { slug: orgSlug } });
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });

    const currentMember = await OrganizationMember.findOne({ where: { organizationId: org.id, userId: req.user.id } });
    if (!currentMember || !['owner', 'admin'].includes(currentMember.role)) {
      return res.status(403).json({ success: false, message: 'Insufficient permissions' });
    }

    const member = await OrganizationMember.findOne({ where: { organizationId: org.id, userId } });
    if (!member) return res.status(404).json({ success: false, message: 'Member not found' });
    if (member.role === 'owner') return res.status(403).json({ success: false, message: 'Cannot remove owner' });

    await member.destroy();
    res.json({ success: true, message: 'Member removed' });
  } catch (err) {
    next(err);
  }
};

exports.suspendMember = async (req, res, next) => {
  try {
    const { orgSlug, userId } = req.params;
    const { reason } = req.body;
    const org = await Organization.findOne({ where: { slug: orgSlug } });
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });

    const currentMember = await OrganizationMember.findOne({ where: { organizationId: org.id, userId: req.user.id } });
    if (!currentMember || !['owner', 'admin'].includes(currentMember.role)) {
      return res.status(403).json({ success: false, message: 'Insufficient permissions' });
    }

    const member = await OrganizationMember.findOne({ where: { organizationId: org.id, userId } });
    if (!member) return res.status(404).json({ success: false, message: 'Member not found' });
    if (member.role === 'owner') return res.status(403).json({ success: false, message: 'Cannot suspend owner' });

    await member.update({ isSuspended: true, suspendedAt: new Date(), suspendedReason: reason || null });
    res.json({ success: true, message: 'Member suspended' });
  } catch (err) {
    next(err);
  }
};

exports.unsuspendMember = async (req, res, next) => {
  try {
    const { orgSlug, userId } = req.params;
    const org = await Organization.findOne({ where: { slug: orgSlug } });
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });

    const currentMember = await OrganizationMember.findOne({ where: { organizationId: org.id, userId: req.user.id } });
    if (!currentMember || !['owner', 'admin'].includes(currentMember.role)) {
      return res.status(403).json({ success: false, message: 'Insufficient permissions' });
    }

    const member = await OrganizationMember.findOne({ where: { organizationId: org.id, userId } });
    if (!member) return res.status(404).json({ success: false, message: 'Member not found' });

    await member.update({ isSuspended: false, suspendedAt: null, suspendedReason: null });
    res.json({ success: true, message: 'Member unsuspended' });
  } catch (err) {
    next(err);
  }
};

exports.getDepartments = async (req, res, next) => {
  try {
    const { orgSlug } = req.params;
    const org = await Organization.findOne({ where: { slug: orgSlug } });
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });

    const isMember = await OrganizationMember.findOne({ where: { organizationId: org.id, userId: req.user.id } });
    if (!isMember) return res.status(403).json({ success: false, message: 'Access denied' });

    const members = await OrganizationMember.findAll({
      where: { organizationId: org.id },
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email', 'avatar', 'department', 'jobTitle'] }],
    });

    const byDept = {};
    for (const m of members) {
      if (!m.user) continue;
      const dept = m.user.department || 'Unassigned';
      if (!byDept[dept]) byDept[dept] = [];
      byDept[dept].push({ ...m.user.toJSON(), memberRole: m.role });
    }

    res.json({ success: true, data: byDept });
  } catch (err) {
    next(err);
  }
};
