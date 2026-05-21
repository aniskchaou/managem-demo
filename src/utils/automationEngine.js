const { WorkflowRule, Issue, User, Notification, Comment } = require('../models');

/**
 * Execute workflow automation rules for a project.
 * @param {string} projectId
 * @param {string} trigger - e.g. 'issue_status_changed', 'issue_created', 'issue_assigned'
 * @param {object} context - { issue, oldStatus, newStatus, actorId }
 * @param {object} io - socket.io instance (optional)
 */
exports.executeRules = async (projectId, trigger, context, io) => {
  try {
    const rules = await WorkflowRule.findAll({
      where: { projectId, trigger, isActive: true },
    });

    for (const rule of rules) {
      try {
        // Check trigger conditions
        if (trigger === 'issue_status_changed') {
          const { fromStatus, toStatus } = rule.triggerConfig || {};
          if (fromStatus && fromStatus !== context.oldStatus) continue;
          if (toStatus && toStatus !== context.newStatus) continue;
        }

        // Execute action
        await executeAction(rule.action, rule.actionConfig, context, io);
      } catch (e) {
        // Individual rule errors are non-fatal
      }
    }
  } catch (e) {
    // automation errors are non-fatal
  }
};

async function executeAction(action, config, context, io) {
  const { issue, actorId } = context;

  switch (action) {
    case 'assign_to_user': {
      if (config.userId && issue) {
        await issue.update({ assigneeId: config.userId });
      }
      break;
    }
    case 'change_status': {
      if (config.status && issue) {
        await issue.update({ status: config.status });
      }
      break;
    }
    case 'change_priority': {
      if (config.priority && issue) {
        await issue.update({ priority: config.priority });
      }
      break;
    }
    case 'create_comment': {
      if (config.content && issue) {
        const comment = await Comment.create({
          issueId: issue.id,
          userId: actorId || issue.reporterId,
          content: config.content,
        });
        if (io) io.to(`issue:${issue.id}`).emit('comment:created', comment);
      }
      break;
    }
    case 'send_notification': {
      if (config.message && issue) {
        const targets = [];
        if (config.notifyAssignee && issue.assigneeId) targets.push(issue.assigneeId);
        if (config.notifyReporter && issue.reporterId) targets.push(issue.reporterId);
        for (const userId of [...new Set(targets)]) {
          const notif = await Notification.create({
            userId,
            actorId: actorId || null,
            issueId: issue.id,
            type: 'issue_status_changed',
            title: 'Automation triggered',
            message: config.message,
            link: `/issues/${issue.id}`,
          });
          if (io) io.to(`user:${userId}`).emit('notification', notif);
        }
      }
      break;
    }
  }
}
