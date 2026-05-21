const { WorkflowRule, Project, User } = require('../models');

exports.getRules = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const project = await Project.findOne({ where: { key: projectKey.toUpperCase() } });
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });
    const rules = await WorkflowRule.findAll({
      where: { projectId: project.id },
      include: [{ model: User, as: 'createdBy', attributes: ['id', 'name', 'avatar'] }],
      order: [['createdAt', 'DESC']],
    });
    res.json({ success: true, data: rules });
  } catch (err) { next(err); }
};

exports.createRule = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const project = await Project.findOne({ where: { key: projectKey.toUpperCase() } });
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });
    const { name, trigger, triggerConfig, action, actionConfig } = req.body;
    const rule = await WorkflowRule.create({
      projectId: project.id, name, trigger, triggerConfig: triggerConfig || {},
      action, actionConfig: actionConfig || {}, createdById: req.user.id,
    });
    const full = await WorkflowRule.findByPk(rule.id, {
      include: [{ model: User, as: 'createdBy', attributes: ['id', 'name', 'avatar'] }],
    });
    res.status(201).json({ success: true, data: full });
  } catch (err) { next(err); }
};

exports.updateRule = async (req, res, next) => {
  try {
    const rule = await WorkflowRule.findByPk(req.params.ruleId);
    if (!rule) return res.status(404).json({ success: false, message: 'Rule not found' });
    const { name, trigger, triggerConfig, action, actionConfig, isActive } = req.body;
    await rule.update({ name, trigger, triggerConfig, action, actionConfig, isActive });
    res.json({ success: true, data: rule });
  } catch (err) { next(err); }
};

exports.deleteRule = async (req, res, next) => {
  try {
    const rule = await WorkflowRule.findByPk(req.params.ruleId);
    if (!rule) return res.status(404).json({ success: false, message: 'Rule not found' });
    await rule.destroy();
    res.json({ success: true, message: 'Rule deleted' });
  } catch (err) { next(err); }
};
