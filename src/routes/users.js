const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const ctrl = require('../controllers/userController');
const savedFilterCtrl = require('../controllers/savedFilterController');

router.get('/', auth, ctrl.getUsers);
router.get('/me/dashboard', auth, ctrl.getDashboard);
router.get('/me/issues', auth, ctrl.getMyIssues);

// Saved Filters
router.get('/me/saved-filters', auth, savedFilterCtrl.getFilters);
router.post('/me/saved-filters', auth, savedFilterCtrl.createFilter);
router.put('/me/saved-filters/:filterId', auth, savedFilterCtrl.updateFilter);
router.delete('/me/saved-filters/:filterId', auth, savedFilterCtrl.deleteFilter);

router.get('/:userId', auth, ctrl.getUserProfile);

module.exports = router;
