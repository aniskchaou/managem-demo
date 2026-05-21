const { SlaRule, SlaTimer, Issue, Project, Organization, User, Notification } = require('../models');
const { Op } = require('sequelize');

async function resolveProject(orgSlug, projectKey) {
  const org = await Organization.findOne({ where: { slug: orgSlug } });
  if (!org) throw { status: 404, message: 'Organization not found' };
  const project = await Project.findOne({ where: { organizationId: org.id, key: projectKey.toUpperCase() } });
  if (!project) throw { status: 404, message: 'Project not found' };
  return { org, project };
}

// GET /:orgSlug/projects/:projectKey/sla-rules
exports.getSlaRules = async (req, res) => {
  try {
    const { project } = await resolveProject(req.params.orgSlug, req.params.projectKey);
    const rules = await SlaRule.findAll({
      where: { projectId: project.id },
      include: [{ model: User, as: 'escalateTo', attributes: ['id', 'name', 'avatar'] }],
      order: [['createdAt', 'ASC']],
    });
    return res.json({ success: true, data: rules });
  } catch (e) {
    return res.status(e.status || 500).json({ success: false, message: e.message });
  }
};

// POST /:orgSlug/projects/:projectKey/sla-rules
exports.createSlaRule = async (req, res) => {
  try {
    const { project } = await resolveProject(req.params.orgSlug, req.params.projectKey);
    const { name, priority, responseTimeHours, resolutionTimeHours, escalateToId, isActive } = req.body;
    const rule = await SlaRule.create({ projectId: project.id, name, priority, responseTimeHours, resolutionTimeHours, escalateToId: escalateToId || null, isActive: isActive !== false });
    return res.status(201).json({ success: true, data: rule });
  } catch (e) {
    return res.status(e.status || 500).json({ success: false, message: e.message });
  }
};

// PUT /:orgSlug/projects/:projectKey/sla-rules/:ruleId
exports.updateSlaRule = async (req, res) => {
  try {
    const { project } = await resolveProject(req.params.orgSlug, req.params.projectKey);
    const rule = await SlaRule.findOne({ where: { id: req.params.ruleId, projectId: project.id } });
    if (!rule) return res.status(404).json({ success: false, message: 'SLA rule not found' });
    const { name, priority, responseTimeHours, resolutionTimeHours, escalateToId, isActive } = req.body;
    await rule.update({ name, priority, responseTimeHours, resolutionTimeHours, escalateToId: escalateToId || null, isActive });
    return res.json({ success: true, data: rule });
  } catch (e) {
    return res.status(e.status || 500).json({ success: false, message: e.message });
  }
};

// DELETE /:orgSlug/projects/:projectKey/sla-rules/:ruleId
exports.deleteSlaRule = async (req, res) => {
  try {
    const { project } = await resolveProject(req.params.orgSlug, req.params.projectKey);
    const rule = await SlaRule.findOne({ where: { id: req.params.ruleId, projectId: project.id } });
    if (!rule) return res.status(404).json({ success: false, message: 'SLA rule not found' });
    await rule.destroy();
    return res.json({ success: true, message: 'Deleted' });
  } catch (e) {
    return res.status(500).json({ success: false, message: e.message });
  }
};

// GET /:orgSlug/projects/:projectKey/sla-status  — active timers with breach status
exports.getSlaStatus = async (req, res) => {
  try {
    const { project } = await resolveProject(req.params.orgSlug, req.params.projectKey);
    const now = new Date();

    const timers = await SlaTimer.findAll({
      where: { status: ['active', 'breached'] },
      include: [
        {
          model: Issue,
          as: 'issue',
          where: { projectId: project.id },
          attributes: ['id', 'title', 'issueKey', 'priority', 'status', 'assigneeId'],
          include: [{ model: User, as: 'assignee', attributes: ['id', 'name', 'avatar'] }],
        },
        {
          model: SlaRule,
          as: 'slaRule',
          attributes: ['id', 'name', 'responseTimeHours', 'resolutionTimeHours'],
        },
      ],
      order: [['dueAt', 'ASC']],
    });

    const result = timers.map(t => ({
      ...t.toJSON(),
      isBreached: t.dueAt < now,
      minutesRemaining: Math.round((t.dueAt - now) / 60000),
    }));

    return res.json({ success: true, data: result });
  } catch (e) {
    return res.status(e.status || 500).json({ success: false, message: e.message });
  }
};

// POST /issues/:issueId/sla-timers  — start SLA timer for an issue
exports.startSlaTimer = async (req, res) => {
  try {
    const { slaRuleId, type } = req.body;
    const rule = await SlaRule.findByPk(slaRuleId);
    if (!rule) return res.status(404).json({ success: false, message: 'SLA rule not found' });

    const hours = type === 'response' ? rule.responseTimeHours : rule.resolutionTimeHours;
    const dueAt = new Date(Date.now() + hours * 3600000);

    const timer = await SlaTimer.create({ issueId: req.params.issueId, slaRuleId, type: type || 'resolution', dueAt });
    return res.status(201).json({ success: true, data: timer });
  } catch (e) {
    return res.status(500).json({ success: false, message: e.message });
  }
};

// POST /run-sla-escalations  — called by a cron job or manually
exports.runEscalations = async (req, res) => {
  try {
    const now = new Date();
    const breached = await SlaTimer.findAll({
      where: { status: 'active', dueAt: { [Op.lt]: now } },
      include: [
        { model: Issue, as: 'issue', include: [{ model: User, as: 'assignee' }] },
        { model: SlaRule, as: 'slaRule', include: [{ model: User, as: 'escalateTo' }] },
      ],
    });

    let escalated = 0;
    for (const timer of breached) {
      await timer.update({ status: 'breached', breachedAt: now });

      const escalateToId = timer.slaRule?.escalateToId;
      if (escalateToId && !timer.escalatedAt) {
        await Notification.create({
          userId: escalateToId,
          actorId: null,
          type: 'sla_breached',
          message: `SLA breached: "${timer.issue?.title}" (${timer.type} SLA exceeded ${timer.slaRule?.name})`,
          issueId: timer.issueId,
        }).catch(() => {});
        await timer.update({ escalatedAt: now });
        escalated++;
      }
    }

    return res.json({ success: true, data: { processed: breached.length, escalated } });
  } catch (e) {
    return res.status(500).json({ success: false, message: e.message });
  }
};
