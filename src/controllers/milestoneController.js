const { Milestone, Project, Organization, OrganizationMember, Issue } = require('../models');

const getProjectAccess = async (orgSlug, projectKey, userId) => {
  const org = await Organization.findOne({ where: { slug: orgSlug } });
  if (!org) return null;
  const member = await OrganizationMember.findOne({ where: { organizationId: org.id, userId } });
  if (!member) return null;
  const project = await Project.findOne({ where: { organizationId: org.id, key: projectKey.toUpperCase() } });
  if (!project) return null;
  return { org, project, member };
};

exports.getMilestones = async (req, res, next) => {
  try {
    const access = await getProjectAccess(req.params.orgSlug, req.params.projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const milestones = await Milestone.findAll({
      where: { projectId: access.project.id },
      order: [['dueDate', 'ASC NULLS LAST'], ['createdAt', 'ASC']],
    });

    // Add issue counts
    const result = await Promise.all(milestones.map(async (m) => {
      const [total, done] = await Promise.all([
        Issue.count({ where: { milestoneId: m.id } }),
        Issue.count({ where: { milestoneId: m.id, status: 'done' } }),
      ]);
      return { ...m.toJSON(), issueCount: total, doneCount: done };
    }));

    res.json({ success: true, data: result });
  } catch (err) { next(err); }
};

exports.createMilestone = async (req, res, next) => {
  try {
    const access = await getProjectAccess(req.params.orgSlug, req.params.projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const { title, description, dueDate } = req.body;
    if (!title) return res.status(400).json({ success: false, message: 'Title required' });

    const milestone = await Milestone.create({
      projectId: access.project.id,
      title,
      description: description || null,
      dueDate: dueDate || null,
      createdById: req.user.id,
    });

    res.status(201).json({ success: true, message: 'Milestone created', data: milestone });
  } catch (err) { next(err); }
};

exports.updateMilestone = async (req, res, next) => {
  try {
    const access = await getProjectAccess(req.params.orgSlug, req.params.projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const milestone = await Milestone.findOne({ where: { id: req.params.milestoneId, projectId: access.project.id } });
    if (!milestone) return res.status(404).json({ success: false, message: 'Milestone not found' });

    const { title, description, dueDate, status } = req.body;
    await milestone.update({ title, description, dueDate, status });
    res.json({ success: true, message: 'Milestone updated', data: milestone });
  } catch (err) { next(err); }
};

exports.deleteMilestone = async (req, res, next) => {
  try {
    const access = await getProjectAccess(req.params.orgSlug, req.params.projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const milestone = await Milestone.findOne({ where: { id: req.params.milestoneId, projectId: access.project.id } });
    if (!milestone) return res.status(404).json({ success: false, message: 'Milestone not found' });

    await milestone.destroy();
    res.json({ success: true, message: 'Milestone deleted' });
  } catch (err) { next(err); }
};
