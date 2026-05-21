const { IssueLink, Issue, User, Organization, OrganizationMember } = require('../models');

const checkIssueAccess = async (issueId, userId) => {
  const issue = await Issue.findByPk(issueId, {
    include: [{ model: require('../models').Project, as: 'project', include: [{ model: Organization, as: 'organization' }] }],
  });
  if (!issue) return null;
  const member = await OrganizationMember.findOne({ where: { organizationId: issue.project.organizationId, userId } });
  if (!member) return null;
  return issue;
};

exports.getLinks = async (req, res, next) => {
  try {
    const { issueId } = req.params;
    const issue = await checkIssueAccess(issueId, req.user.id);
    if (!issue) return res.status(403).json({ success: false, message: 'Access denied' });

    const [outward, inward] = await Promise.all([
      IssueLink.findAll({
        where: { sourceIssueId: issueId },
        include: [{ model: Issue, as: 'targetIssue', attributes: ['id', 'issueKey', 'title', 'status', 'priority', 'type'], include: [{ model: User, as: 'assignee', attributes: ['id', 'name', 'avatar'] }] }],
      }),
      IssueLink.findAll({
        where: { targetIssueId: issueId },
        include: [{ model: Issue, as: 'sourceIssue', attributes: ['id', 'issueKey', 'title', 'status', 'priority', 'type'], include: [{ model: User, as: 'assignee', attributes: ['id', 'name', 'avatar'] }] }],
      }),
    ]);

    res.json({ success: true, data: { outward, inward } });
  } catch (err) { next(err); }
};

exports.createLink = async (req, res, next) => {
  try {
    const { issueId } = req.params;
    const { targetIssueId, linkType } = req.body;

    if (!targetIssueId || !linkType) return res.status(400).json({ success: false, message: 'targetIssueId and linkType required' });
    if (issueId === targetIssueId) return res.status(400).json({ success: false, message: 'Cannot link issue to itself' });

    const [source, target] = await Promise.all([
      checkIssueAccess(issueId, req.user.id),
      Issue.findByPk(targetIssueId),
    ]);
    if (!source) return res.status(403).json({ success: false, message: 'Access denied' });
    if (!target) return res.status(404).json({ success: false, message: 'Target issue not found' });

    // Prevent duplicate links of the same type
    const existing = await IssueLink.findOne({ where: { sourceIssueId: issueId, targetIssueId, linkType } });
    if (existing) return res.status(409).json({ success: false, message: 'Link already exists' });

    const link = await IssueLink.create({ sourceIssueId: issueId, targetIssueId, linkType, createdById: req.user.id });

    const full = await IssueLink.findByPk(link.id, {
      include: [
        { model: Issue, as: 'targetIssue', attributes: ['id', 'issueKey', 'title', 'status', 'priority', 'type'] },
        { model: Issue, as: 'sourceIssue', attributes: ['id', 'issueKey', 'title', 'status', 'priority', 'type'] },
      ],
    });

    res.status(201).json({ success: true, message: 'Link created', data: full });
  } catch (err) { next(err); }
};

exports.deleteLink = async (req, res, next) => {
  try {
    const { linkId } = req.params;
    const link = await IssueLink.findByPk(linkId);
    if (!link) return res.status(404).json({ success: false, message: 'Link not found' });

    const issue = await checkIssueAccess(link.sourceIssueId, req.user.id);
    if (!issue) return res.status(403).json({ success: false, message: 'Access denied' });

    await link.destroy();
    res.json({ success: true, message: 'Link removed' });
  } catch (err) { next(err); }
};
