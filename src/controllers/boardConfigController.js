const { BoardConfig, Project, OrganizationMember, Organization } = require('../models');

const getProjectAccess = async (orgSlug, projectKey, userId) => {
  const org = await Organization.findOne({ where: { slug: orgSlug } });
  if (!org) return null;
  const member = await OrganizationMember.findOne({ where: { organizationId: org.id, userId, isSuspended: false } });
  if (!member) return null;
  const project = await Project.findOne({ where: { organizationId: org.id, key: projectKey.toUpperCase() } });
  if (!project) return null;
  return { org, project, member };
};

exports.getConfig = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await getProjectAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const [config] = await BoardConfig.findOrCreate({
      where: { projectId: access.project.id },
      defaults: { projectId: access.project.id },
    });

    res.json({ success: true, data: config });
  } catch (err) { next(err); }
};

exports.updateConfig = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await getProjectAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const [config] = await BoardConfig.findOrCreate({
      where: { projectId: access.project.id },
      defaults: { projectId: access.project.id },
    });

    const { wipLimits, swimlaneField, quickFilters, columnOrder, hiddenColumns } = req.body;
    await config.update({
      ...(wipLimits !== undefined && { wipLimits }),
      ...(swimlaneField !== undefined && { swimlaneField }),
      ...(quickFilters !== undefined && { quickFilters }),
      ...(columnOrder !== undefined && { columnOrder }),
      ...(hiddenColumns !== undefined && { hiddenColumns }),
    });

    res.json({ success: true, data: config });
  } catch (err) { next(err); }
};
