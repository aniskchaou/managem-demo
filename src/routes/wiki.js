const express = require('express');
const router = express.Router({ mergeParams: true });
const { authenticate } = require('../middleware/auth');
const wikiController = require('../controllers/wikiController');

router.use(authenticate);

router.get('/:orgSlug/projects/:projectKey/wiki', wikiController.getPages);
router.post('/:orgSlug/projects/:projectKey/wiki', wikiController.createPage);
router.get('/:orgSlug/projects/:projectKey/wiki/:pageId', wikiController.getPage);
router.put('/:orgSlug/projects/:projectKey/wiki/:pageId', wikiController.updatePage);
router.delete('/:orgSlug/projects/:projectKey/wiki/:pageId', wikiController.deletePage);
router.get('/:orgSlug/projects/:projectKey/wiki/:pageId/revisions', wikiController.getRevisions);
router.post('/:orgSlug/projects/:projectKey/wiki/:pageId/revisions/:revId/restore', wikiController.restoreRevision);

module.exports = router;
