const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const pc = require('../controllers/projectConfigController');

router.get('/:orgSlug/projects/:projectKey/statuses', authenticate, pc.getStatuses);
router.post('/:orgSlug/projects/:projectKey/statuses', authenticate, pc.createStatus);
router.put('/:orgSlug/projects/:projectKey/statuses/:statusId', authenticate, pc.updateStatus);
router.delete('/:orgSlug/projects/:projectKey/statuses/:statusId', authenticate, pc.deleteStatus);

router.get('/:orgSlug/projects/:projectKey/issue-types', authenticate, pc.getIssueTypes);
router.post('/:orgSlug/projects/:projectKey/issue-types', authenticate, pc.createIssueType);
router.put('/:orgSlug/projects/:projectKey/issue-types/:typeId', authenticate, pc.updateIssueType);
router.delete('/:orgSlug/projects/:projectKey/issue-types/:typeId', authenticate, pc.deleteIssueType);

module.exports = router;
