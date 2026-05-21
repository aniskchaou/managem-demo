const { Release, Project, Organization, OrganizationMember, Issue } = require('../models');

const getProjectAccess = async (orgSlug, projectKey, userId) => {
  const org = await Organization.findOne({ where: { slug: orgSlug } });
  if (!org) return null;
  const member = await OrganizationMember.findOne({ where: { organizationId: org.id, userId } });
  if (!member) return null;
  const project = await Project.findOne({ where: { organizationId: org.id, key: projectKey.toUpperCase() } });
  if (!project) return null;
  return { org, project, member };
};

exports.getReleases = async (req, res, next) => {
  try {
    const access = await getProjectAccess(req.params.orgSlug, req.params.projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const releases = await Release.findAll({
      where: { projectId: access.project.id },
      order: [['releaseDate', 'DESC NULLS LAST'], ['createdAt', 'DESC']],
    });

    const result = await Promise.all(releases.map(async (r) => {
      const issueCount = await Issue.count({ where: { releaseId: r.id } });
      return { ...r.toJSON(), issueCount };
    }));

    res.json({ success: true, data: result });
  } catch (err) { next(err); }
};

exports.createRelease = async (req, res, next) => {
  try {
    const access = await getProjectAccess(req.params.orgSlug, req.params.projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const { name, description, version, releaseDate } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'Name required' });

    const release = await Release.create({
      projectId: access.project.id,
      name,
      description: description || null,
      version: version || null,
      releaseDate: releaseDate || null,
      createdById: req.user.id,
    });

    res.status(201).json({ success: true, message: 'Release created', data: release });
  } catch (err) { next(err); }
};

exports.updateRelease = async (req, res, next) => {
  try {
    const access = await getProjectAccess(req.params.orgSlug, req.params.projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const release = await Release.findOne({ where: { id: req.params.releaseId, projectId: access.project.id } });
    if (!release) return res.status(404).json({ success: false, message: 'Release not found' });

    const { name, description, version, releaseDate, status } = req.body;
    await release.update({ name, description, version, releaseDate, status });
    res.json({ success: true, message: 'Release updated', data: release });
  } catch (err) { next(err); }
};

exports.deleteRelease = async (req, res, next) => {
  try {
    const access = await getProjectAccess(req.params.orgSlug, req.params.projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const release = await Release.findOne({ where: { id: req.params.releaseId, projectId: access.project.id } });
    if (!release) return res.status(404).json({ success: false, message: 'Release not found' });

    await release.destroy();
    res.json({ success: true, message: 'Release deleted' });
  } catch (err) { next(err); }
};
