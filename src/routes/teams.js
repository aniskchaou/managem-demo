const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const tc = require('../controllers/teamController');

router.get('/:orgSlug/teams', authenticate, tc.getTeams);
router.post('/:orgSlug/teams', authenticate, tc.createTeam);
router.put('/:orgSlug/teams/:teamId', authenticate, tc.updateTeam);
router.delete('/:orgSlug/teams/:teamId', authenticate, tc.deleteTeam);
router.post('/:orgSlug/teams/:teamId/members', authenticate, tc.addTeamMember);
router.put('/:orgSlug/teams/:teamId/members/:userId', authenticate, tc.updateTeamMemberRole);
router.delete('/:orgSlug/teams/:teamId/members/:userId', authenticate, tc.removeTeamMember);

module.exports = router;
