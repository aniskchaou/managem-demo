const express = require('express');
const router = express.Router({ mergeParams: true });
const { authenticate } = require('../middleware/auth');
const workflowController = require('../controllers/workflowController');

router.use(authenticate);

router.get('/:orgSlug/projects/:projectKey/workflows', workflowController.getRules);
router.post('/:orgSlug/projects/:projectKey/workflows', workflowController.createRule);
router.put('/:orgSlug/projects/:projectKey/workflows/:ruleId', workflowController.updateRule);
router.delete('/:orgSlug/projects/:projectKey/workflows/:ruleId', workflowController.deleteRule);

module.exports = router;
