const { Comment, Issue, User, Activity, Notification, Watcher, OrganizationMember, CommentReaction } = require('../models');

const parseMentions = (content) => {
  const matches = content.match(/@([a-zA-Z0-9_.-]+)/g);
  return matches ? matches.map(m => m.slice(1)) : [];
};

exports.createComment = async (req, res, next) => {
  try {
    const { issueId } = req.params;
    const { content, parentId } = req.body;

    const issue = await Issue.findByPk(issueId);
    if (!issue) return res.status(404).json({ success: false, message: 'Issue not found' });

    const comment = await Comment.create({ issueId, userId: req.user.id, content, parentId: parentId || null });

    await Activity.create({ issueId, userId: req.user.id, type: 'commented', field: null, oldValue: null, newValue: content.substring(0, 100) });

    // Notify watchers
    const watchers = await Watcher.findAll({ where: { issueId } });
    for (const w of watchers) {
      if (w.userId === req.user.id) continue;
      const notif = await Notification.create({
        userId: w.userId,
        actorId: req.user.id,
        issueId,
        type: 'issue_commented',
        title: 'New comment on issue',
        message: `${req.user.name} commented on "${issue.title}"`,
        link: `/issues/${issueId}`,
      });
      if (req.io) req.io.to(`user:${w.userId}`).emit('notification', notif);
    }

    // Handle @mentions
    const mentionedUsernames = parseMentions(content);
    if (mentionedUsernames.length > 0) {
      const mentionedUsers = await User.findAll({ where: { username: mentionedUsernames } });
      for (const u of mentionedUsers) {
        if (u.id === req.user.id) continue;
        const notif = await Notification.create({
          userId: u.id,
          actorId: req.user.id,
          issueId,
          type: 'mention',
          title: 'You were mentioned',
          message: `${req.user.name} mentioned you in "${issue.title}"`,
          link: `/issues/${issueId}`,
        });
        if (req.io) req.io.to(`user:${u.id}`).emit('notification', notif);
      }
    }

    const fullComment = await Comment.findByPk(comment.id, {
      include: [{ model: User, as: 'author', attributes: ['id', 'name', 'avatar'] }],
    });

    if (req.io) req.io.to(`issue:${issueId}`).emit('comment:created', fullComment);

    res.status(201).json({ success: true, message: 'Comment added', data: fullComment });
  } catch (err) {
    next(err);
  }
};

exports.updateComment = async (req, res, next) => {
  try {
    const { commentId } = req.params;
    const { content } = req.body;

    const comment = await Comment.findByPk(commentId);
    if (!comment) return res.status(404).json({ success: false, message: 'Comment not found' });
    if (comment.userId !== req.user.id) return res.status(403).json({ success: false, message: 'Can only edit your own comments' });

    await comment.update({ content, isEdited: true });

    const updated = await Comment.findByPk(comment.id, {
      include: [{ model: User, as: 'author', attributes: ['id', 'name', 'avatar'] }],
    });

    if (req.io) req.io.to(`issue:${comment.issueId}`).emit('comment:updated', updated);
    res.json({ success: true, message: 'Comment updated', data: updated });
  } catch (err) {
    next(err);
  }
};

exports.deleteComment = async (req, res, next) => {
  try {
    const { commentId } = req.params;
    const comment = await Comment.findByPk(commentId);
    if (!comment) return res.status(404).json({ success: false, message: 'Comment not found' });
    if (comment.userId !== req.user.id) return res.status(403).json({ success: false, message: 'Can only delete your own comments' });

    const issueId = comment.issueId;
    await comment.destroy();

    if (req.io) req.io.to(`issue:${issueId}`).emit('comment:deleted', { id: commentId });
    res.json({ success: true, message: 'Comment deleted' });
  } catch (err) {
    next(err);
  }
};

exports.addReaction = async (req, res, next) => {
  try {
    const { commentId } = req.params;
    const { emoji } = req.body;
    if (!emoji) return res.status(400).json({ success: false, message: 'emoji is required' });

    const comment = await Comment.findByPk(commentId);
    if (!comment) return res.status(404).json({ success: false, message: 'Comment not found' });

    const [reaction, created] = await CommentReaction.findOrCreate({
      where: { commentId, userId: req.user.id, emoji },
      defaults: { commentId, userId: req.user.id, emoji },
    });

    const reactions = await CommentReaction.findAll({
      where: { commentId },
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'avatar'] }],
    });
    if (req.io) req.io.to(`issue:${comment.issueId}`).emit('comment:reaction', { commentId, reactions });
    res.status(created ? 201 : 200).json({ success: true, data: reactions });
  } catch (err) { next(err); }
};

exports.removeReaction = async (req, res, next) => {
  try {
    const { commentId, emoji } = req.params;
    const comment = await Comment.findByPk(commentId);
    if (!comment) return res.status(404).json({ success: false, message: 'Comment not found' });

    await CommentReaction.destroy({ where: { commentId, userId: req.user.id, emoji: decodeURIComponent(emoji) } });

    const reactions = await CommentReaction.findAll({
      where: { commentId },
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'avatar'] }],
    });
    if (req.io) req.io.to(`issue:${comment.issueId}`).emit('comment:reaction', { commentId, reactions });
    res.json({ success: true, data: reactions });
  } catch (err) { next(err); }
};
