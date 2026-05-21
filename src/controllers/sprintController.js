const { Sprint, Issue, Project, User, Activity, Notification, Watcher, Organization, OrganizationMember, sequelize } = require('../models');
const { Op } = require('sequelize');

const getProject = async (orgSlug, projectKey, userId) => {
  const org = await Organization.findOne({ where: { slug: orgSlug } });
  if (!org) return null;
  const member = await OrganizationMember.findOne({ where: { organizationId: org.id, userId } });
  if (!member) return null;
  const project = await Project.findOne({ where: { organizationId: org.id, key: projectKey.toUpperCase() } });
  return project;
};

exports.getSprints = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const project = await getProject(orgSlug, projectKey, req.user.id);
    if (!project) return res.status(403).json({ success: false, message: 'Access denied' });

    const sprints = await Sprint.findAll({
      where: { projectId: project.id },
      include: [
        {
          model: Issue,
          as: 'issues',
          where: { isArchived: false },
          required: false,
          include: [
            { model: User, as: 'assignee', attributes: ['id', 'name', 'avatar'] },
            { model: User, as: 'reporter', attributes: ['id', 'name', 'avatar'] },
          ],
        },
      ],
      order: [['createdAt', 'ASC']],
    });

    res.json({ success: true, data: sprints });
  } catch (err) {
    next(err);
  }
};

exports.createSprint = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const project = await getProject(orgSlug, projectKey, req.user.id);
    if (!project) return res.status(403).json({ success: false, message: 'Access denied' });

    const sprintCount = await Sprint.count({ where: { projectId: project.id } });
    const { name, goal, startDate, endDate } = req.body;

    const sprint = await Sprint.create({
      projectId: project.id,
      name: name || `Sprint ${sprintCount + 1}`,
      goal: goal || null,
      startDate: startDate || null,
      endDate: endDate || null,
      createdById: req.user.id,
    });

    res.status(201).json({ success: true, message: 'Sprint created', data: sprint });
  } catch (err) {
    next(err);
  }
};

exports.updateSprint = async (req, res, next) => {
  try {
    const { sprintId } = req.params;
    const sprint = await Sprint.findByPk(sprintId);
    if (!sprint) return res.status(404).json({ success: false, message: 'Sprint not found' });

    const { name, goal, startDate, endDate } = req.body;
    await sprint.update({ name, goal, startDate, endDate });

    res.json({ success: true, message: 'Sprint updated', data: sprint });
  } catch (err) {
    next(err);
  }
};

exports.startSprint = async (req, res, next) => {
  try {
    const { orgSlug, projectKey, sprintId } = req.params;
    const project = await getProject(orgSlug, projectKey, req.user.id);
    if (!project) return res.status(403).json({ success: false, message: 'Access denied' });

    // Check no active sprint
    const activeSprint = await Sprint.findOne({ where: { projectId: project.id, status: 'active' } });
    if (activeSprint) return res.status(400).json({ success: false, message: 'There is already an active sprint. Complete it before starting a new one.' });

    const sprint = await Sprint.findOne({ where: { id: sprintId, projectId: project.id } });
    if (!sprint) return res.status(404).json({ success: false, message: 'Sprint not found' });

    const { startDate, endDate, goal } = req.body;
    await sprint.update({
      status: 'active',
      startDate: startDate || sprint.startDate || new Date(),
      endDate: endDate || sprint.endDate,
      goal: goal || sprint.goal,
    });

    // Notify project members
    if (req.io) req.io.to(`project:${project.id}`).emit('sprint:started', sprint);

    res.json({ success: true, message: 'Sprint started', data: sprint });
  } catch (err) {
    next(err);
  }
};

exports.completeSprint = async (req, res, next) => {
  try {
    const { orgSlug, projectKey, sprintId } = req.params;
    const project = await getProject(orgSlug, projectKey, req.user.id);
    if (!project) return res.status(403).json({ success: false, message: 'Access denied' });

    const sprint = await Sprint.findOne({ where: { id: sprintId, projectId: project.id, status: 'active' } });
    if (!sprint) return res.status(404).json({ success: false, message: 'Active sprint not found' });

    const { moveIncompleteTo } = req.body; // sprintId or 'backlog'

    await sequelize.transaction(async (t) => {
      // Move incomplete issues
      const incomplete = await Issue.findAll({ where: { sprintId: sprint.id, status: { [Op.notIn]: ['done', 'cancelled'] } } });

      for (const issue of incomplete) {
        const newSprintId = moveIncompleteTo === 'backlog' ? null : moveIncompleteTo || null;
        await issue.update({ sprintId: newSprintId }, { transaction: t });
      }

      await sprint.update({ status: 'completed' }, { transaction: t });
    });

    if (req.io) req.io.to(`project:${project.id}`).emit('sprint:completed', sprint);

    res.json({ success: true, message: 'Sprint completed' });
  } catch (err) {
    next(err);
  }
};

exports.deleteSprint = async (req, res, next) => {
  try {
    const { sprintId } = req.params;
    const sprint = await Sprint.findByPk(sprintId);
    if (!sprint) return res.status(404).json({ success: false, message: 'Sprint not found' });
    if (sprint.status === 'active') return res.status(400).json({ success: false, message: 'Cannot delete an active sprint' });

    // Move issues to backlog
    await Issue.update({ sprintId: null }, { where: { sprintId: sprint.id } });
    await sprint.destroy();

    res.json({ success: true, message: 'Sprint deleted' });
  } catch (err) {
    next(err);
  }
};

exports.getVelocity = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const project = await getProject(orgSlug, projectKey, req.user.id);
    if (!project) return res.status(403).json({ success: false, message: 'Access denied' });

    const limit = parseInt(req.query.limit, 10) || 10;

    const completedSprints = await Sprint.findAll({
      where: { projectId: project.id, status: 'completed' },
      order: [['endDate', 'DESC']],
      limit,
    });

    const velocityData = await Promise.all(
      completedSprints.reverse().map(async (sprint) => {
        const issues = await Issue.findAll({ where: { sprintId: sprint.id } });
        const planned = issues.reduce((s, i) => s + (i.storyPoints || 0), 0);
        const completed = issues
          .filter((i) => i.status === 'done')
          .reduce((s, i) => s + (i.storyPoints || 0), 0);
        return {
          sprintId: sprint.id,
          sprintName: sprint.name,
          startDate: sprint.startDate,
          endDate: sprint.endDate,
          planned,
          completed,
        };
      })
    );

    res.json({ success: true, data: velocityData });
  } catch (err) {
    next(err);
  }
};
