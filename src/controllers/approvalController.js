const { ApprovalStep, Issue, User, Organization, Project, Notification } = require('../models');
const { Op } = require('sequelize');

async function getOrgAndProject(orgSlug, projectKey) {
  const org = await Organization.findOne({ where: { slug: orgSlug } });
  if (!org) throw { status: 404, message: 'Organization not found' };
  const project = await Project.findOne({ where: { organizationId: org.id, key: projectKey.toUpperCase() } });
  if (!project) throw { status: 404, message: 'Project not found' };
  return { org, project };
}

// GET /issues/:issueId/approvals
exports.getApprovals = async (req, res) => {
  try {
    const steps = await ApprovalStep.findAll({
      where: { issueId: req.params.issueId },
      include: [{ model: User, as: 'approver', attributes: ['id', 'name', 'avatar', 'email'] }],
      order: [['stepNumber', 'ASC']],
    });
    return res.json({ success: true, data: steps });
  } catch (e) {
    return res.status(e.status || 500).json({ success: false, message: e.message });
  }
};

// POST /issues/:issueId/approvals  — submit for approval (create approval steps)
exports.submitForApproval = async (req, res) => {
  try {
    const { approverIds } = req.body; // array of user IDs in order
    if (!Array.isArray(approverIds) || approverIds.length === 0) {
      return res.status(400).json({ success: false, message: 'approverIds array required' });
    }
    const issue = await Issue.findByPk(req.params.issueId);
    if (!issue) return res.status(404).json({ success: false, message: 'Issue not found' });

    // Clear existing pending steps
    await ApprovalStep.destroy({ where: { issueId: issue.id, status: 'pending' } });

    const steps = await ApprovalStep.bulkCreate(
      approverIds.map((approverId, idx) => ({
        issueId: issue.id,
        stepNumber: idx + 1,
        approverId,
        status: 'pending',
      }))
    );

    // Notify first approver
    await Notification.create({
      userId: approverIds[0],
      actorId: req.user.id,
      type: 'approval_requested',
      message: `You have been asked to approve issue: ${issue.title}`,
      issueId: issue.id,
    }).catch(() => {});

    return res.status(201).json({ success: true, data: steps });
  } catch (e) {
    return res.status(e.status || 500).json({ success: false, message: e.message });
  }
};

// POST /issues/:issueId/approvals/:stepId/approve
exports.approve = async (req, res) => {
  try {
    const step = await ApprovalStep.findByPk(req.params.stepId);
    if (!step || step.issueId !== req.params.issueId) {
      return res.status(404).json({ success: false, message: 'Approval step not found' });
    }
    if (step.approverId !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not your approval step' });
    }
    if (step.status !== 'pending') {
      return res.status(400).json({ success: false, message: 'Step already decided' });
    }

    await step.update({ status: 'approved', comment: req.body.comment || null, decidedAt: new Date() });

    // Check if all steps approved → auto-advance issue status or notify reporter
    const allSteps = await ApprovalStep.findAll({ where: { issueId: step.issueId }, order: [['stepNumber', 'ASC']] });
    const allApproved = allSteps.every(s => s.status === 'approved');
    const issue = await Issue.findByPk(step.issueId);

    if (allApproved && issue) {
      await issue.update({ status: 'approved' }).catch(() => {}); // only updates if 'approved' status exists
      await Notification.create({
        userId: issue.reporterId,
        actorId: req.user.id,
        type: 'approval_completed',
        message: `All approvers approved issue: ${issue.title}`,
        issueId: issue.id,
      }).catch(() => {});
    } else {
      // Notify next pending approver
      const nextStep = allSteps.find(s => s.status === 'pending');
      if (nextStep) {
        await Notification.create({
          userId: nextStep.approverId,
          actorId: req.user.id,
          type: 'approval_requested',
          message: `Step ${nextStep.stepNumber}: You have been asked to approve: ${issue?.title}`,
          issueId: issue?.id,
        }).catch(() => {});
      }
    }

    return res.json({ success: true, data: step });
  } catch (e) {
    return res.status(e.status || 500).json({ success: false, message: e.message });
  }
};

// POST /issues/:issueId/approvals/:stepId/reject
exports.reject = async (req, res) => {
  try {
    const step = await ApprovalStep.findByPk(req.params.stepId);
    if (!step || step.issueId !== req.params.issueId) {
      return res.status(404).json({ success: false, message: 'Approval step not found' });
    }
    if (step.approverId !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not your approval step' });
    }
    if (step.status !== 'pending') {
      return res.status(400).json({ success: false, message: 'Step already decided' });
    }

    await step.update({ status: 'rejected', comment: req.body.comment || null, decidedAt: new Date() });

    const issue = await Issue.findByPk(step.issueId);
    if (issue) {
      await Notification.create({
        userId: issue.reporterId,
        actorId: req.user.id,
        type: 'approval_rejected',
        message: `Approval rejected for issue: ${issue.title}`,
        issueId: issue.id,
      }).catch(() => {});
    }

    return res.json({ success: true, data: step });
  } catch (e) {
    return res.status(e.status || 500).json({ success: false, message: e.message });
  }
};

// DELETE /issues/:issueId/approvals — cancel all pending
exports.cancelApprovals = async (req, res) => {
  try {
    await ApprovalStep.destroy({ where: { issueId: req.params.issueId, status: 'pending' } });
    return res.json({ success: true, message: 'Approval chain cancelled' });
  } catch (e) {
    return res.status(500).json({ success: false, message: e.message });
  }
};
