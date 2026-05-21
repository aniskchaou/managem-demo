const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const issueCtrl = require('../controllers/issueController');
const commentCtrl = require('../controllers/commentController');
const attachCtrl = require('../controllers/attachmentController');
const issueLinkCtrl = require('../controllers/issueLinkController');
const vcsLinkCtrl = require('../controllers/vcsLinkController');
const voteCtrl = require('../controllers/voteController');
const approvalCtrl = require('../controllers/approvalController');
const slaCtrl = require('../controllers/slaController');
const upload = require('../middleware/upload');

// Global issue search
router.get('/search', auth, issueCtrl.searchIssues);

// Issue CRUD
router.get('/:issueId', auth, issueCtrl.getIssue);
router.put('/:issueId', auth, issueCtrl.updateIssue);
router.delete('/:issueId', auth, issueCtrl.deleteIssue);
router.put('/reorder', auth, issueCtrl.reorderIssues);
router.post('/:issueId/watch', auth, issueCtrl.watchIssue);
router.post('/:issueId/split', auth, issueCtrl.splitIssue);

// Issue links
router.get('/:issueId/links', auth, issueLinkCtrl.getLinks);
router.post('/:issueId/links', auth, issueLinkCtrl.createLink);
router.delete('/links/:linkId', auth, issueLinkCtrl.deleteLink);

// Comments
router.post('/:issueId/comments', auth, commentCtrl.createComment);
router.put('/comments/:commentId', auth, commentCtrl.updateComment);
router.delete('/comments/:commentId', auth, commentCtrl.deleteComment);
router.post('/comments/:commentId/reactions', auth, commentCtrl.addReaction);
router.delete('/comments/:commentId/reactions/:emoji', auth, commentCtrl.removeReaction);

// Attachments
router.post('/:issueId/attachments', auth, upload.single('file'), attachCtrl.uploadAttachment);
router.delete('/attachments/:attachmentId', auth, attachCtrl.deleteAttachment);

// Votes
router.post('/:issueId/vote', auth, voteCtrl.toggleVote);
router.get('/:issueId/votes', auth, voteCtrl.getVotes);

// VCS Links
router.get('/:issueId/vcs-links', auth, vcsLinkCtrl.getLinks);
router.post('/:issueId/vcs-links', auth, vcsLinkCtrl.createLink);
router.put('/vcs-links/:vcsLinkId', auth, vcsLinkCtrl.updateLink);
router.delete('/vcs-links/:vcsLinkId', auth, vcsLinkCtrl.deleteLink);

// Approval chains
router.get('/:issueId/approvals', auth, approvalCtrl.getApprovals);
router.post('/:issueId/approvals', auth, approvalCtrl.submitForApproval);
router.post('/:issueId/approvals/:stepId/approve', auth, approvalCtrl.approve);
router.post('/:issueId/approvals/:stepId/reject', auth, approvalCtrl.reject);
router.delete('/:issueId/approvals', auth, approvalCtrl.cancelApprovals);

// SLA timers per issue
router.post('/:issueId/sla-timers', auth, slaCtrl.startSlaTimer);

module.exports = router;
