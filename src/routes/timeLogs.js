const express = require('express');
const router = express.Router({ mergeParams: true });
const { authenticate } = require('../middleware/auth');
const timeController = require('../controllers/timeTrackingController');

router.use(authenticate);

router.get('/issues/:issueId/timelogs', timeController.getTimeLogs);
router.post('/issues/:issueId/timelogs', timeController.logTime);
router.put('/timelogs/:logId', timeController.updateTimeLog);
router.delete('/timelogs/:logId', timeController.deleteTimeLog);

module.exports = router;
