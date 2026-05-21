const { ProjectStatus, ProjectIssueType, Project, ProjectMember, Organization, OrganizationMember } = require('../models');

async function requireProjectAdmin(orgSlug, projectKey, userId) {
  const org = await Organization.findOne({ where: { slug: orgSlug } });
  if (!org) return { error: 'Organization not found', status: 404 };
  const project = await Project.findOne({ where: { organizationId: org.id, key: projectKey } });
  if (!project) return { error: 'Project not found', status: 404 };
  const pm = await ProjectMember.findOne({ where: { projectId: project.id, userId } });
  const om = await OrganizationMember.findOne({ where: { organizationId: org.id, userId } });
  const isAdmin = (pm && pm.role === 'admin') || (om && ['owner', 'admin'].includes(om.role));
  if (!isAdmin) return { error: 'Insufficient permissions', status: 403 };
  return { project };
}

// ── Statuses ──────────────────────────────────────────────────────────────────

exports.getStatuses = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const org = await Organization.findOne({ where: { slug: orgSlug } });
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });
    const project = await Project.findOne({ where: { organizationId: org.id, key: projectKey } });
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });

    const statuses = await ProjectStatus.findAll({
      where: { projectId: project.id },
      order: [['position', 'ASC']],
    });
    res.json({ success: true, data: statuses });
  } catch (err) { next(err); }
};

exports.createStatus = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const { error, project } = await requireProjectAdmin(orgSlug, projectKey, req.user.id);
    if (error) return res.status(error === 'Insufficient permissions' ? 403 : 404).json({ success: false, message: error });

    const { name, color, category } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'Name required' });

    const count = await ProjectStatus.count({ where: { projectId: project.id } });
    const status = await ProjectStatus.create({ projectId: project.id, name, color, category, position: count });
    res.status(201).json({ success: true, data: status });
  } catch (err) { next(err); }
};

exports.updateStatus = async (req, res, next) => {
  try {
    const { orgSlug, projectKey, statusId } = req.params;
    const { error } = await requireProjectAdmin(orgSlug, projectKey, req.user.id);
    if (error) return res.status(error === 'Insufficient permissions' ? 403 : 404).json({ success: false, message: error });

    const status = await ProjectStatus.findByPk(statusId);
    if (!status) return res.status(404).json({ success: false, message: 'Status not found' });

    const { name, color, category, position, isDefault } = req.body;
    await status.update({ name, color, category, position, isDefault });
    res.json({ success: true, data: status });
  } catch (err) { next(err); }
};

exports.deleteStatus = async (req, res, next) => {
  try {
    const { orgSlug, projectKey, statusId } = req.params;
    const { error } = await requireProjectAdmin(orgSlug, projectKey, req.user.id);
    if (error) return res.status(error === 'Insufficient permissions' ? 403 : 404).json({ success: false, message: error });

    const status = await ProjectStatus.findByPk(statusId);
    if (!status) return res.status(404).json({ success: false, message: 'Status not found' });
    await status.destroy();
    res.json({ success: true, message: 'Status deleted' });
  } catch (err) { next(err); }
};

// ── Issue Types ───────────────────────────────────────────────────────────────

exports.getIssueTypes = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const org = await Organization.findOne({ where: { slug: orgSlug } });
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });
    const project = await Project.findOne({ where: { organizationId: org.id, key: projectKey } });
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });

    const types = await ProjectIssueType.findAll({
      where: { projectId: project.id },
      order: [['createdAt', 'ASC']],
    });
    res.json({ success: true, data: types });
  } catch (err) { next(err); }
};

exports.createIssueType = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const { error, project } = await requireProjectAdmin(orgSlug, projectKey, req.user.id);
    if (error) return res.status(error === 'Insufficient permissions' ? 403 : 404).json({ success: false, message: error });

    const { name, icon, color, description } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'Name required' });

    const type = await ProjectIssueType.create({ projectId: project.id, name, icon, color, description });
    res.status(201).json({ success: true, data: type });
  } catch (err) { next(err); }
};

exports.updateIssueType = async (req, res, next) => {
  try {
    const { orgSlug, projectKey, typeId } = req.params;
    const { error } = await requireProjectAdmin(orgSlug, projectKey, req.user.id);
    if (error) return res.status(error === 'Insufficient permissions' ? 403 : 404).json({ success: false, message: error });

    const type = await ProjectIssueType.findByPk(typeId);
    if (!type) return res.status(404).json({ success: false, message: 'Issue type not found' });

    const { name, icon, color, description, isDefault } = req.body;
    await type.update({ name, icon, color, description, isDefault });
    res.json({ success: true, data: type });
  } catch (err) { next(err); }
};

exports.deleteIssueType = async (req, res, next) => {
  try {
    const { orgSlug, projectKey, typeId } = req.params;
    const { error } = await requireProjectAdmin(orgSlug, projectKey, req.user.id);
    if (error) return res.status(error === 'Insufficient permissions' ? 403 : 404).json({ success: false, message: error });

    const type = await ProjectIssueType.findByPk(typeId);
    if (!type) return res.status(404).json({ success: false, message: 'Issue type not found' });
    if (type.isDefault) return res.status(400).json({ success: false, message: 'Cannot delete default issue type' });
    await type.destroy();
    res.json({ success: true, message: 'Issue type deleted' });
  } catch (err) { next(err); }
};
