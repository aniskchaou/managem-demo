const { IssueVote, Issue, OrganizationMember, Project } = require('../models');
const { Op } = require('sequelize');

const checkIssueAccess = async (issueId, userId) => {
  const issue = await Issue.findByPk(issueId, { include: [{ model: Project, as: 'project' }] });
  if (!issue) return null;
  const member = await OrganizationMember.findOne({ where: { organizationId: issue.project.organizationId, userId, isSuspended: false } });
  if (!member) return null;
  return issue;
};

exports.toggleVote = async (req, res, next) => {
  try {
    const { issueId } = req.params;
    const issue = await checkIssueAccess(issueId, req.user.id);
    if (!issue) return res.status(403).json({ success: false, message: 'Access denied' });

    const existing = await IssueVote.findOne({ where: { issueId, userId: req.user.id } });
    if (existing) {
      await existing.destroy();
      const count = await IssueVote.count({ where: { issueId } });
      return res.json({ success: true, voted: false, voteCount: count });
    }

    await IssueVote.create({ issueId, userId: req.user.id });
    const count = await IssueVote.count({ where: { issueId } });
    res.json({ success: true, voted: true, voteCount: count });
  } catch (err) { next(err); }
};

exports.getVotes = async (req, res, next) => {
  try {
    const { issueId } = req.params;
    const issue = await checkIssueAccess(issueId, req.user.id);
    if (!issue) return res.status(403).json({ success: false, message: 'Access denied' });

    const [votes, myVote] = await Promise.all([
      IssueVote.count({ where: { issueId } }),
      IssueVote.findOne({ where: { issueId, userId: req.user.id } }),
    ]);

    res.json({ success: true, data: { voteCount: votes, voted: !!myVote } });
  } catch (err) { next(err); }
};
