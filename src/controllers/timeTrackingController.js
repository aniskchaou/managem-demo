const { TimeLog, Issue, User } = require('../models');

exports.logTime = async (req, res, next) => {
  try {
    const { issueId } = req.params;
    const issue = await Issue.findByPk(issueId);
    if (!issue) return res.status(404).json({ success: false, message: 'Issue not found' });

    const { minutes, description, loggedDate, isBillable } = req.body;
    if (!minutes || minutes <= 0) return res.status(400).json({ success: false, message: 'Minutes must be positive' });

    const log = await TimeLog.create({
      issueId, userId: req.user.id, minutes: parseInt(minutes),
      description: description || null, loggedDate: loggedDate || new Date().toISOString().split('T')[0],
      isBillable: isBillable === true || isBillable === 'true',
    });
    // Update issue.timeSpent
    await issue.increment('timeSpent', { by: parseInt(minutes) });

    const full = await TimeLog.findByPk(log.id, {
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'avatar'] }],
    });
    res.status(201).json({ success: true, data: full });
  } catch (err) { next(err); }
};

exports.getTimeLogs = async (req, res, next) => {
  try {
    const { issueId } = req.params;
    const logs = await TimeLog.findAll({
      where: { issueId },
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'avatar'] }],
      order: [['loggedDate', 'DESC'], ['createdAt', 'DESC']],
    });
    const total = logs.reduce((sum, l) => sum + l.minutes, 0);
    res.json({ success: true, data: { logs, totalMinutes: total } });
  } catch (err) { next(err); }
};

exports.updateTimeLog = async (req, res, next) => {
  try {
    const log = await TimeLog.findByPk(req.params.logId);
    if (!log) return res.status(404).json({ success: false, message: 'Time log not found' });
    if (log.userId !== req.user.id && req.user.role !== 'super_admin') {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }
    const { minutes, description, loggedDate, isBillable } = req.body;
    const diff = (parseInt(minutes) || log.minutes) - log.minutes;
    const updates = { minutes: parseInt(minutes) || log.minutes, description, loggedDate };
    if (isBillable !== undefined) updates.isBillable = isBillable === true || isBillable === 'true';
    await log.update(updates);
    if (diff !== 0) {
      const issue = await Issue.findByPk(log.issueId);
      if (issue) await issue.increment('timeSpent', { by: diff });
    }
    res.json({ success: true, data: log });
  } catch (err) { next(err); }
};

exports.deleteTimeLog = async (req, res, next) => {
  try {
    const log = await TimeLog.findByPk(req.params.logId);
    if (!log) return res.status(404).json({ success: false, message: 'Time log not found' });
    if (log.userId !== req.user.id && req.user.role !== 'super_admin') {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }
    const issue = await Issue.findByPk(log.issueId);
    if (issue) await issue.increment('timeSpent', { by: -log.minutes });
    await log.destroy();
    res.json({ success: true, message: 'Time log deleted' });
  } catch (err) { next(err); }
};
