const { Notification } = require('../models');

exports.getNotifications = async (req, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const { count, rows } = await Notification.findAndCountAll({
      where: { userId: req.user.id },
      order: [['createdAt', 'DESC']],
      limit: parseInt(limit),
      offset: (parseInt(page) - 1) * parseInt(limit),
    });
    const unreadCount = await Notification.count({ where: { userId: req.user.id, isRead: false } });
    res.json({ success: true, data: rows, total: count, unreadCount });
  } catch (err) {
    next(err);
  }
};

exports.markAsRead = async (req, res, next) => {
  try {
    const { notificationId } = req.params;
    if (notificationId === 'all') {
      await Notification.update({ isRead: true }, { where: { userId: req.user.id } });
    } else {
      const notif = await Notification.findOne({ where: { id: notificationId, userId: req.user.id } });
      if (!notif) return res.status(404).json({ success: false, message: 'Notification not found' });
      await notif.update({ isRead: true });
    }
    res.json({ success: true, message: 'Marked as read' });
  } catch (err) {
    next(err);
  }
};

exports.deleteNotification = async (req, res, next) => {
  try {
    const { notificationId } = req.params;
    const notif = await Notification.findOne({ where: { id: notificationId, userId: req.user.id } });
    if (!notif) return res.status(404).json({ success: false, message: 'Notification not found' });
    await notif.destroy();
    res.json({ success: true, message: 'Notification deleted' });
  } catch (err) {
    next(err);
  }
};
