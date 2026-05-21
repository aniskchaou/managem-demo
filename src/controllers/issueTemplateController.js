const { IssueTemplate, Project, Organization, OrganizationMember, User } = require('../models');

const getProjectAndCheckAccess = async (orgSlug, projectKey, userId) => {
  const org = await Organization.findOne({ where: { slug: orgSlug } });
  if (!org) return null;
  const orgMember = await OrganizationMember.findOne({ where: { organizationId: org.id, userId } });
  if (!orgMember) return null;
  const project = await Project.findOne({ where: { organizationId: org.id, key: projectKey.toUpperCase() } });
  if (!project) return null;
  return { org, project, orgMember };
};

exports.getTemplates = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await getProjectAndCheckAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const templates = await IssueTemplate.findAll({
      where: { projectId: access.project.id },
      include: [{ model: User, as: 'createdBy', attributes: ['id', 'name', 'avatar'] }],
      order: [['createdAt', 'ASC']],
    });

    res.json({ success: true, data: templates });
  } catch (err) {
    next(err);
  }
};

exports.createTemplate = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await getProjectAndCheckAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const { name, description, type, priority, storyPoints, acceptanceCriteria, labelIds } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'Template name is required' });

    const template = await IssueTemplate.create({
      projectId: access.project.id,
      name,
      description: description || null,
      type: type || 'task',
      priority: priority || 'medium',
      storyPoints: storyPoints || null,
      acceptanceCriteria: acceptanceCriteria || null,
      labelIds: labelIds || [],
      createdById: req.user.id,
    });

    res.status(201).json({ success: true, message: 'Template created', data: template });
  } catch (err) {
    next(err);
  }
};

exports.updateTemplate = async (req, res, next) => {
  try {
    const { orgSlug, projectKey, templateId } = req.params;
    const access = await getProjectAndCheckAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const template = await IssueTemplate.findOne({ where: { id: templateId, projectId: access.project.id } });
    if (!template) return res.status(404).json({ success: false, message: 'Template not found' });

    const { name, description, type, priority, storyPoints, acceptanceCriteria, labelIds } = req.body;
    await template.update({ name, description, type, priority, storyPoints, acceptanceCriteria, labelIds });

    res.json({ success: true, message: 'Template updated', data: template });
  } catch (err) {
    next(err);
  }
};

exports.deleteTemplate = async (req, res, next) => {
  try {
    const { orgSlug, projectKey, templateId } = req.params;
    const access = await getProjectAndCheckAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const template = await IssueTemplate.findOne({ where: { id: templateId, projectId: access.project.id } });
    if (!template) return res.status(404).json({ success: false, message: 'Template not found' });

    await template.destroy();
    res.json({ success: true, message: 'Template deleted' });
  } catch (err) {
    next(err);
  }
};
