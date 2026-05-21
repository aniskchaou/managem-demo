const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const ctrl = require('../controllers/notificationController');

router.get('/', auth, ctrl.getNotifications);
router.put('/:notificationId/read', auth, ctrl.markAsRead);
router.delete('/:notificationId', auth, ctrl.deleteNotification);

module.exports = router;
