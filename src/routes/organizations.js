const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const ctrl = require('../controllers/orgController');
const roleCtrl = require('../controllers/customRoleController');
const integrationCtrl = require('../controllers/integrationController');
const thirdPartyCtrl = require('../controllers/thirdPartyController');
const analyticsCtrl = require('../controllers/analyticsController');

router.get('/', auth, ctrl.getOrganizations);
router.post('/', auth, ctrl.createOrganization);
router.get('/:orgSlug', auth, ctrl.getOrganization);
router.put('/:orgSlug', auth, ctrl.updateOrganization);
router.put('/:orgSlug/plan', auth, ctrl.updatePlan);
router.post('/:orgSlug/subscribe', auth, ctrl.subscribe);
router.get('/:orgSlug/subscribe/confirm', auth, ctrl.confirmCheckoutSession);
router.get('/:orgSlug/subscription', auth, ctrl.getSubscription);
router.get('/:orgSlug/payments', auth, ctrl.getPaymentHistory);
router.get('/:orgSlug/members', auth, ctrl.getMembers);
router.post('/:orgSlug/members', auth, ctrl.inviteMember);
router.get('/:orgSlug/invitations', auth, ctrl.getInvitations);
router.post('/:orgSlug/invitations/:inviteId/revoke', auth, ctrl.revokeInvitation);
router.post('/:orgSlug/invitations/:inviteId/resend', auth, ctrl.resendInvitation);
router.put('/:orgSlug/members/:memberId', auth, ctrl.updateMemberRole);
router.delete('/:orgSlug/members/:userId', auth, ctrl.removeMember);
router.post('/:orgSlug/members/:userId/suspend', auth, ctrl.suspendMember);
router.post('/:orgSlug/members/:userId/unsuspend', auth, ctrl.unsuspendMember);
router.get('/:orgSlug/departments', auth, ctrl.getDepartments);

router.get('/:orgSlug/roles', auth, roleCtrl.getRoles);
router.post('/:orgSlug/roles', auth, roleCtrl.createRole);
router.put('/:orgSlug/roles/:roleId', auth, roleCtrl.updateRole);
router.delete('/:orgSlug/roles/:roleId', auth, roleCtrl.deleteRole);

// Integrations (webhooks / slack)
router.get('/:orgSlug/integrations', auth, integrationCtrl.getIntegrations);
router.post('/:orgSlug/integrations', auth, integrationCtrl.createIntegration);
router.put('/:orgSlug/integrations/:integrationId', auth, integrationCtrl.updateIntegration);
router.delete('/:orgSlug/integrations/:integrationId', auth, integrationCtrl.deleteIntegration);

// Third-party service integrations (enable/disable catalog)
router.get('/:orgSlug/third-party-integrations', auth, thirdPartyCtrl.getAll);
router.put('/:orgSlug/third-party-integrations/:service/toggle', auth, thirdPartyCtrl.toggle);
router.get('/:orgSlug/third-party-integrations/:service/config', auth, thirdPartyCtrl.getConfig);
router.put('/:orgSlug/third-party-integrations/:service/config', auth, thirdPartyCtrl.saveConfig);

// Cross-project analytics
router.get('/:orgSlug/analytics/cross-project', auth, analyticsCtrl.getCrossProjectAnalytics);
router.get('/:orgSlug/analytics/team-heatmap', auth, analyticsCtrl.getTeamHeatmap);
router.get('/:orgSlug/analytics/velocity-trend', auth, analyticsCtrl.getOrgVelocityTrend);

module.exports = router;
