const { VcsLink, Issue, OrganizationMember, ProjectMember, Project } = require('../models');

const checkIssueAccess = async (issueId, userId) => {
  const issue = await Issue.findByPk(issueId, { include: [{ model: Project, as: 'project' }] });
  if (!issue) return null;
  const member = await OrganizationMember.findOne({ where: { organizationId: issue.project.organizationId, userId, isSuspended: false } });
  if (!member) return null;
  return issue;
};

exports.getLinks = async (req, res, next) => {
  try {
    const { issueId } = req.params;
    const issue = await checkIssueAccess(issueId, req.user.id);
    if (!issue) return res.status(403).json({ success: false, message: 'Access denied' });

    const links = await VcsLink.findAll({ where: { issueId }, order: [['createdAt', 'DESC']] });
    res.json({ success: true, data: links });
  } catch (err) { next(err); }
};

exports.createLink = async (req, res, next) => {
  try {
    const { issueId } = req.params;
    const { type, title, url, sha, status, provider } = req.body;
    const issue = await checkIssueAccess(issueId, req.user.id);
    if (!issue) return res.status(403).json({ success: false, message: 'Access denied' });

    const link = await VcsLink.create({ issueId, type, title, url, sha, status: status || 'unknown', provider: provider || 'other', createdById: req.user.id });
    res.status(201).json({ success: true, data: link });
  } catch (err) { next(err); }
};

exports.updateLink = async (req, res, next) => {
  try {
    const { vcsLinkId } = req.params;
    const link = await VcsLink.findByPk(vcsLinkId);
    if (!link) return res.status(404).json({ success: false, message: 'Not found' });
    await link.update(req.body);
    res.json({ success: true, data: link });
  } catch (err) { next(err); }
};

exports.deleteLink = async (req, res, next) => {
  try {
    const { vcsLinkId } = req.params;
    const link = await VcsLink.findByPk(vcsLinkId);
    if (!link) return res.status(404).json({ success: false, message: 'Not found' });
    await link.destroy();
    res.json({ success: true, message: 'Deleted' });
  } catch (err) { next(err); }
};
