const { Standup, Sprint, Project, User, OrganizationMember, Organization } = require('../models');
const { Op } = require('sequelize');

const getProjectAccess = async (orgSlug, projectKey, userId) => {
  const org = await Organization.findOne({ where: { slug: orgSlug } });
  if (!org) return null;
  const member = await OrganizationMember.findOne({ where: { organizationId: org.id, userId, isSuspended: false } });
  if (!member) return null;
  const project = await Project.findOne({ where: { organizationId: org.id, key: projectKey.toUpperCase() } });
  if (!project) return null;
  return { org, project };
};

exports.getStandups = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const { sprintId, userId, date, startDate, endDate } = req.query;
    const access = await getProjectAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const where = { projectId: access.project.id };
    if (sprintId) where.sprintId = sprintId;
    if (userId) where.userId = userId;
    if (date) where.date = date;
    if (startDate && endDate) where.date = { [Op.between]: [startDate, endDate] };

    const standups = await Standup.findAll({
      where,
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'username', 'avatar'] }],
      order: [['date', 'DESC'], ['createdAt', 'DESC']],
    });

    res.json({ success: true, data: standups });
  } catch (err) { next(err); }
};

exports.createOrUpdateStandup = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const { sprintId, date, yesterday, today, blockers, mood } = req.body;
    const access = await getProjectAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const standupDate = date || new Date().toISOString().slice(0, 10);

    const [standup, created] = await Standup.findOrCreate({
      where: { projectId: access.project.id, userId: req.user.id, date: standupDate },
      defaults: { sprintId: sprintId || null, yesterday, today, blockers, mood: mood || 'good' },
    });

    if (!created) {
      await standup.update({ yesterday, today, blockers, mood: mood || standup.mood, sprintId: sprintId || standup.sprintId });
    }

    const full = await Standup.findByPk(standup.id, {
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'username', 'avatar'] }],
    });

    res.status(created ? 201 : 200).json({ success: true, message: created ? 'Standup submitted' : 'Standup updated', data: full });
  } catch (err) { next(err); }
};

exports.deleteStandup = async (req, res, next) => {
  try {
    const { standupId } = req.params;
    const standup = await Standup.findByPk(standupId);
    if (!standup) return res.status(404).json({ success: false, message: 'Not found' });
    if (standup.userId !== req.user.id) return res.status(403).json({ success: false, message: 'Access denied' });
    await standup.destroy();
    res.json({ success: true, message: 'Deleted' });
  } catch (err) { next(err); }
};
