const { Goal, User } = require('../models');
const { getProjectAccess } = require('./projectController');

// GET /goals
exports.getGoals = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await getProjectAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const goals = await Goal.findAll({
      where: { projectId: access.project.id },
      include: [{ model: User, as: 'createdBy', attributes: ['id', 'name', 'avatar'] }],
      order: [['createdAt', 'DESC']],
    });
    res.json({ success: true, data: goals });
  } catch (err) { next(err); }
};

// POST /goals
exports.createGoal = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await getProjectAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const { title, description, status, dueDate, targetValue, unit } = req.body;
    if (!title) return res.status(400).json({ success: false, message: 'Title is required' });

    const goal = await Goal.create({
      projectId: access.project.id,
      createdById: req.user.id,
      title,
      description: description || null,
      status: status || 'active',
      dueDate: dueDate || null,
      targetValue: targetValue || null,
      currentValue: 0,
      unit: unit || null,
    });
    const full = await Goal.findByPk(goal.id, {
      include: [{ model: User, as: 'createdBy', attributes: ['id', 'name', 'avatar'] }],
    });
    res.status(201).json({ success: true, data: full });
  } catch (err) { next(err); }
};

// PUT /goals/:goalId
exports.updateGoal = async (req, res, next) => {
  try {
    const { orgSlug, projectKey, goalId } = req.params;
    const access = await getProjectAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const goal = await Goal.findOne({ where: { id: goalId, projectId: access.project.id } });
    if (!goal) return res.status(404).json({ success: false, message: 'Goal not found' });

    await goal.update(req.body);
    const full = await Goal.findByPk(goalId, {
      include: [{ model: User, as: 'createdBy', attributes: ['id', 'name', 'avatar'] }],
    });
    res.json({ success: true, data: full });
  } catch (err) { next(err); }
};

// DELETE /goals/:goalId
exports.deleteGoal = async (req, res, next) => {
  try {
    const { orgSlug, projectKey, goalId } = req.params;
    const access = await getProjectAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const goal = await Goal.findOne({ where: { id: goalId, projectId: access.project.id } });
    if (!goal) return res.status(404).json({ success: false, message: 'Goal not found' });

    await goal.destroy();
    res.json({ success: true, message: 'Goal deleted' });
  } catch (err) { next(err); }
};
