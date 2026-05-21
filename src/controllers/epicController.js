const { Epic, Issue, Project, User, Organization, OrganizationMember } = require('../models');

const getProject = async (orgSlug, projectKey, userId) => {
  const org = await Organization.findOne({ where: { slug: orgSlug } });
  if (!org) return null;
  const member = await OrganizationMember.findOne({ where: { organizationId: org.id, userId } });
  if (!member) return null;
  return Project.findOne({ where: { organizationId: org.id, key: projectKey.toUpperCase() } });
};

exports.getEpics = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const project = await getProject(orgSlug, projectKey, req.user.id);
    if (!project) return res.status(403).json({ success: false, message: 'Access denied' });

    const epics = await Epic.findAll({
      where: { projectId: project.id },
      include: [
        { model: Issue, as: 'issues', attributes: ['id', 'status', 'storyPoints'] },
        { model: User, as: 'createdBy', attributes: ['id', 'name', 'avatar'] },
      ],
      order: [['createdAt', 'DESC']],
    });

    res.json({ success: true, data: epics });
  } catch (err) {
    next(err);
  }
};

exports.createEpic = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const project = await getProject(orgSlug, projectKey, req.user.id);
    if (!project) return res.status(403).json({ success: false, message: 'Access denied' });

    const { name, description, color, startDate, endDate } = req.body;
    const epic = await Epic.create({
      projectId: project.id,
      name, description,
      color: color || '#8777D9',
      startDate: startDate || null,
      endDate: endDate || null,
      createdById: req.user.id,
    });

    res.status(201).json({ success: true, message: 'Epic created', data: epic });
  } catch (err) {
    next(err);
  }
};

exports.updateEpic = async (req, res, next) => {
  try {
    const { epicId } = req.params;
    const epic = await Epic.findByPk(epicId);
    if (!epic) return res.status(404).json({ success: false, message: 'Epic not found' });

    const { name, description, color, startDate, endDate, status } = req.body;
    await epic.update({ name, description, color, startDate, endDate, status });
    res.json({ success: true, message: 'Epic updated', data: epic });
  } catch (err) {
    next(err);
  }
};

exports.deleteEpic = async (req, res, next) => {
  try {
    const { epicId } = req.params;
    const epic = await Epic.findByPk(epicId);
    if (!epic) return res.status(404).json({ success: false, message: 'Epic not found' });

    await Issue.update({ epicId: null }, { where: { epicId: epic.id } });
    await epic.destroy();
    res.json({ success: true, message: 'Epic deleted' });
  } catch (err) {
    next(err);
  }
};
