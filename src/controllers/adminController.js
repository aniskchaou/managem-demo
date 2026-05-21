const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const {
  User,
  Organization,
  OrganizationMember,
  Project,
  Issue,
  AuditLog,
  SystemSetting,
  Subscription,
  PaymentTransaction,
  sequelize,
} = require('../models');

// ─── AUDIT LOG HELPER ──────────────────────────────────────────────────────────
const audit = async (userId, action, entity, entityId, details = {}, req = null) => {
  try {
    await AuditLog.create({
      userId,
      action,
      entity,
      entityId: entityId ? String(entityId) : null,
      details,
      ipAddress: req ? (req.ip || req.connection?.remoteAddress) : null,
      userAgent: req ? req.headers['user-agent'] : null,
      level: details.level || 'info',
    });
  } catch (_) { /* non-blocking */ }
};

// ─── DASHBOARD ─────────────────────────────────────────────────────────────────
exports.getDashboard = async (req, res, next) => {
  try {
    const [
      totalUsers, activeUsers, suspendedUsers,
      totalOrgs, suspendedOrgs,
      totalProjects, totalIssues,
      recentUsers, recentOrgs,
    ] = await Promise.all([
      User.count(),
      User.count({ where: { isActive: true, isSuspended: false } }),
      User.count({ where: { isSuspended: true } }),
      Organization.count(),
      Organization.count({ where: { isSuspended: true } }),
      Project.count(),
      Issue.count(),
      User.findAll({ order: [['createdAt', 'DESC']], limit: 5, attributes: ['id', 'name', 'email', 'role', 'createdAt', 'isActive', 'isSuspended'] }),
      Organization.findAll({ order: [['createdAt', 'DESC']], limit: 5 }),
    ]);

    const userGrowth = await User.findAll({
      attributes: [
        [sequelize.fn('DATE_TRUNC', 'day', sequelize.col('createdAt')), 'date'],
        [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
      ],
      where: { createdAt: { [Op.gte]: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } },
      group: [sequelize.fn('DATE_TRUNC', 'day', sequelize.col('createdAt'))],
      order: [[sequelize.fn('DATE_TRUNC', 'day', sequelize.col('createdAt')), 'ASC']],
      raw: true,
    });

    res.json({
      success: true,
      data: {
        stats: { totalUsers, activeUsers, suspendedUsers, totalOrgs, suspendedOrgs, totalProjects, totalIssues },
        recentUsers,
        recentOrgs,
        userGrowth,
      },
    });
  } catch (err) { next(err); }
};

// ─── USERS ─────────────────────────────────────────────────────────────────────
exports.getUsers = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, search, role, isSuspended } = req.query;
    const where = {};
    if (search) where[Op.or] = [
      { name: { [Op.iLike]: `%${search}%` } },
      { email: { [Op.iLike]: `%${search}%` } },
      { username: { [Op.iLike]: `%${search}%` } },
    ];
    if (role) where.role = role;
    if (isSuspended !== undefined) where.isSuspended = isSuspended === 'true';

    const { count, rows } = await User.findAndCountAll({
      where,
      limit: parseInt(limit),
      offset: (parseInt(page) - 1) * parseInt(limit),
      order: [['createdAt', 'DESC']],
      attributes: { exclude: ['password', 'mfaSecret', 'passwordResetToken'] },
    });

    res.json({ success: true, data: { users: rows, total: count, page: parseInt(page), pages: Math.ceil(count / limit) } });
  } catch (err) { next(err); }
};

exports.getUser = async (req, res, next) => {
  try {
    const user = await User.findByPk(req.params.id, {
      attributes: { exclude: ['password', 'mfaSecret', 'passwordResetToken'] },
    });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    const memberRows = await OrganizationMember.findAll({ where: { userId: user.id } });
    const orgIds = memberRows.map(m => m.organizationId);
    const orgs = await Organization.findAll({ where: { id: orgIds } });
    res.json({ success: true, data: { user, organizations: orgs } });
  } catch (err) { next(err); }
};

exports.updateUser = async (req, res, next) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    const { name, role, isActive, jobTitle, department } = req.body;
    await user.update({ name, role, isActive, jobTitle, department });
    await audit(req.user.id, 'admin.update_user', 'User', user.id, { changes: req.body }, req);
    res.json({ success: true, data: user, message: 'User updated' });
  } catch (err) { next(err); }
};

exports.suspendUser = async (req, res, next) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    if (user.id === req.user.id) return res.status(400).json({ success: false, message: 'Cannot suspend yourself' });
    const { reason } = req.body;
    await user.update({ isSuspended: true, isActive: false, suspendedReason: reason || null });
    await audit(req.user.id, 'admin.suspend_user', 'User', user.id, { reason }, req);
    res.json({ success: true, message: 'User suspended' });
  } catch (err) { next(err); }
};

exports.unsuspendUser = async (req, res, next) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    await user.update({ isSuspended: false, isActive: true, suspendedReason: null });
    await audit(req.user.id, 'admin.unsuspend_user', 'User', user.id, {}, req);
    res.json({ success: true, message: 'User unsuspended' });
  } catch (err) { next(err); }
};

exports.forcePasswordReset = async (req, res, next) => {
  try {
    const user = await User.scope('withPassword').findByPk(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    const { newPassword } = req.body;
    if (!newPassword || newPassword.length < 8) return res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });
    const hashed = await bcrypt.hash(newPassword, 12);
    await user.update({ password: hashed, passwordResetToken: null, passwordResetExpires: null });
    await audit(req.user.id, 'admin.force_password_reset', 'User', user.id, {}, req);
    res.json({ success: true, message: 'Password reset successfully' });
  } catch (err) { next(err); }
};

exports.deleteUser = async (req, res, next) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    if (user.id === req.user.id) return res.status(400).json({ success: false, message: 'Cannot delete yourself' });
    await audit(req.user.id, 'admin.delete_user', 'User', user.id, { email: user.email }, req);
    await user.destroy();
    res.json({ success: true, message: 'User deleted' });
  } catch (err) { next(err); }
};

// ─── ORGANIZATIONS ─────────────────────────────────────────────────────────────
exports.getOrganizations = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, search, plan, isSuspended } = req.query;
    const where = {};
    if (search) where.name = { [Op.iLike]: `%${search}%` };
    if (plan) where.plan = plan;
    if (isSuspended !== undefined) where.isSuspended = isSuspended === 'true';

    const { count, rows } = await Organization.findAndCountAll({
      where,
      limit: parseInt(limit),
      offset: (parseInt(page) - 1) * parseInt(limit),
      order: [['createdAt', 'DESC']],
      include: [{ model: User, as: 'owner', attributes: ['id', 'name', 'email'] }],
    });
    res.json({ success: true, data: { organizations: rows, total: count, page: parseInt(page), pages: Math.ceil(count / limit) } });
  } catch (err) { next(err); }
};

exports.getOrganization = async (req, res, next) => {
  try {
    const org = await Organization.findByPk(req.params.id, {
      include: [{ model: User, as: 'owner', attributes: ['id', 'name', 'email'] }],
    });
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });
    const memberCount = await OrganizationMember.count({ where: { organizationId: org.id } });
    const projectCount = await Project.count({ where: { organizationId: org.id } });
    res.json({ success: true, data: { org, memberCount, projectCount } });
  } catch (err) { next(err); }
};

exports.suspendOrganization = async (req, res, next) => {
  try {
    const org = await Organization.findByPk(req.params.id);
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });
    const { reason } = req.body;
    await org.update({ isSuspended: true, suspendedAt: new Date(), suspendedReason: reason || null });
    await audit(req.user.id, 'admin.suspend_org', 'Organization', org.id, { reason }, req);
    res.json({ success: true, message: 'Organization suspended' });
  } catch (err) { next(err); }
};

exports.unsuspendOrganization = async (req, res, next) => {
  try {
    const org = await Organization.findByPk(req.params.id);
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });
    await org.update({ isSuspended: false, suspendedAt: null, suspendedReason: null });
    await audit(req.user.id, 'admin.unsuspend_org', 'Organization', org.id, {}, req);
    res.json({ success: true, message: 'Organization unsuspended' });
  } catch (err) { next(err); }
};

exports.updateOrgPlan = async (req, res, next) => {
  try {
    const org = await Organization.findByPk(req.params.id);
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });
    const { plan, maxMembers, maxProjects, storageLimit } = req.body;
    await org.update({ plan, maxMembers, maxProjects, storageLimit });
    await audit(req.user.id, 'admin.update_org_plan', 'Organization', org.id, { plan }, req);
    res.json({ success: true, message: 'Organization plan updated', data: org });
  } catch (err) { next(err); }
};

// ─── AUDIT LOGS ────────────────────────────────────────────────────────────────
exports.getAuditLogs = async (req, res, next) => {
  try {
    const { page = 1, limit = 50, userId, action, entity, level, from, to } = req.query;
    const where = {};
    if (userId) where.userId = userId;
    if (action) where.action = { [Op.iLike]: `%${action}%` };
    if (entity) where.entity = entity;
    if (level) where.level = level;
    if (from || to) {
      where.createdAt = {};
      if (from) where.createdAt[Op.gte] = new Date(from);
      if (to) where.createdAt[Op.lte] = new Date(to);
    }

    const { count, rows } = await AuditLog.findAndCountAll({
      where,
      limit: parseInt(limit),
      offset: (parseInt(page) - 1) * parseInt(limit),
      order: [['createdAt', 'DESC']],
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email'], required: false }],
    });
    res.json({ success: true, data: { logs: rows, total: count, page: parseInt(page), pages: Math.ceil(count / limit) } });
  } catch (err) { next(err); }
};

// ─── SYSTEM SETTINGS ──────────────────────────────────────────────────────────
exports.getSettings = async (req, res, next) => {
  try {
    const settings = await SystemSetting.findAll({ order: [['category', 'ASC'], ['key', 'ASC']] });
    const grouped = settings.reduce((acc, s) => {
      if (!acc[s.category]) acc[s.category] = {};
      acc[s.category][s.key] = s.value;
      return acc;
    }, {});
    res.json({ success: true, data: grouped });
  } catch (err) { next(err); }
};

exports.updateSettings = async (req, res, next) => {
  try {
    const { category, settings } = req.body;
    for (const [key, value] of Object.entries(settings)) {
      await SystemSetting.upsert({ category, key, value });
    }
    await audit(req.user.id, 'admin.update_settings', 'SystemSetting', null, { category }, req);
    res.json({ success: true, message: 'Settings updated' });
  } catch (err) { next(err); }
};

// ─── BILLING MANAGEMENT ───────────────────────────────────────────────────────
exports.getSubscriptions = async (req, res, next) => {
  try {
    const { page = 1, limit = 25, status, plan, billingCycle } = req.query;
    const where = {};
    if (status) where.status = status;
    if (plan) where.plan = plan;
    if (billingCycle) where.billingCycle = billingCycle;

    const { count, rows } = await Subscription.findAndCountAll({
      where,
      include: [{ model: Organization, as: 'organization', attributes: ['id', 'name', 'slug', 'plan'] }],
      limit: Number(limit),
      offset: (Number(page) - 1) * Number(limit),
      order: [['updatedAt', 'DESC']],
    });

    res.json({
      success: true,
      data: { subscriptions: rows, total: count, page: Number(page), pages: Math.ceil(count / Number(limit)) },
    });
  } catch (err) { next(err); }
};

exports.getPayments = async (req, res, next) => {
  try {
    const { page = 1, limit = 50, status, provider, orgId } = req.query;
    const where = {};
    if (status) where.status = status;
    if (provider) where.provider = provider;
    if (orgId) where.organizationId = orgId;

    const { count, rows } = await PaymentTransaction.findAndCountAll({
      where,
      include: [
        { model: Organization, as: 'organization', attributes: ['id', 'name', 'slug'] },
        { model: User, as: 'user', attributes: ['id', 'name', 'email'] },
      ],
      limit: Number(limit),
      offset: (Number(page) - 1) * Number(limit),
      order: [['paidAt', 'DESC']],
    });

    res.json({
      success: true,
      data: { payments: rows, total: count, page: Number(page), pages: Math.ceil(count / Number(limit)) },
    });
  } catch (err) { next(err); }
};

exports.getPlanConfigs = async (req, res, next) => {
  try {
    const rows = await SystemSetting.findAll({ where: { category: 'plan-config' }, order: [['key', 'ASC']] });
    const plans = rows.map((r) => ({ key: r.key, value: r.value }));
    res.json({ success: true, data: { plans } });
  } catch (err) { next(err); }
};

exports.upsertPlanConfig = async (req, res, next) => {
  try {
    const { planKey, config } = req.body;
    if (!planKey || typeof config !== 'object' || config === null) {
      return res.status(400).json({ success: false, message: 'planKey and config are required' });
    }

    await SystemSetting.upsert({ category: 'plan-config', key: planKey, value: config });
    await audit(req.user.id, 'admin.upsert_plan_config', 'SystemSetting', planKey, { config }, req);

    return res.json({ success: true, message: 'Plan config saved' });
  } catch (err) { next(err); }
};

// ─── SYSTEM HEALTH ─────────────────────────────────────────────────────────────
exports.getSystemHealth = async (req, res, next) => {
  try {
    const dbStart = Date.now();
    await sequelize.authenticate();
    const dbLatency = Date.now() - dbStart;

    const mem = process.memoryUsage();
    const uptime = process.uptime();

    const errorLogs = await AuditLog.count({
      where: { level: { [Op.in]: ['error', 'critical'] }, createdAt: { [Op.gte]: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
    });

    const [totalUsers, totalOrgs, totalProjects, totalIssues] = await Promise.all([
      User.count(),
      Organization.count(),
      Project.count(),
      Issue.count(),
    ]);

    res.json({
      success: true,
      data: {
        status: 'healthy',
        timestamp: new Date(),
        uptime: Math.floor(uptime),
        database: { status: 'connected', latencyMs: dbLatency },
        memory: {
          heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
          heapTotal: Math.round(mem.heapTotal / 1024 / 1024),
          rss: Math.round(mem.rss / 1024 / 1024),
        },
        metrics: { totalUsers, totalOrgs, totalProjects, totalIssues },
        errors24h: errorLogs,
        nodeVersion: process.version,
        platform: process.platform,
      },
    });
  } catch (err) { next(err); }
};

// ─── USAGE ANALYTICS ──────────────────────────────────────────────────────────
exports.getUsageAnalytics = async (req, res, next) => {
  try {
    const { period = '30' } = req.query;
    const days = parseInt(period);
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const [newUsers, newOrgs, newProjects, newIssues] = await Promise.all([
      User.count({ where: { createdAt: { [Op.gte]: since } } }),
      Organization.count({ where: { createdAt: { [Op.gte]: since } } }),
      Project.count({ where: { createdAt: { [Op.gte]: since } } }),
      Issue.count({ where: { createdAt: { [Op.gte]: since } } }),
    ]);

    const issuesByStatus = await Issue.findAll({
      attributes: ['status', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
      group: ['status'],
      raw: true,
    });

    const orgsByPlan = await Organization.findAll({
      attributes: ['plan', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
      group: ['plan'],
      raw: true,
    });

    const dailyActivity = await Issue.findAll({
      attributes: [
        [sequelize.fn('DATE_TRUNC', 'day', sequelize.col('createdAt')), 'date'],
        [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
      ],
      where: { createdAt: { [Op.gte]: since } },
      group: [sequelize.fn('DATE_TRUNC', 'day', sequelize.col('createdAt'))],
      order: [[sequelize.fn('DATE_TRUNC', 'day', sequelize.col('createdAt')), 'ASC']],
      raw: true,
    });

    res.json({
      success: true,
      data: {
        period: days,
        newUsers, newOrgs, newProjects, newIssues,
        issuesByStatus,
        orgsByPlan,
        dailyActivity,
      },
    });
  } catch (err) { next(err); }
};
