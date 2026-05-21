const express = require('express');
const router = express.Router();
const { authenticate, isSuperAdmin } = require('../middleware/auth');
const adminController = require('../controllers/adminController');

router.use(authenticate, isSuperAdmin);

router.get('/dashboard', adminController.getDashboard);
router.get('/health', adminController.getSystemHealth);
router.get('/analytics', adminController.getUsageAnalytics);
router.get('/audit-logs', adminController.getAuditLogs);

// Users
router.get('/users', adminController.getUsers);
router.get('/users/:id', adminController.getUser);
router.put('/users/:id', adminController.updateUser);
router.post('/users/:id/suspend', adminController.suspendUser);
router.post('/users/:id/unsuspend', adminController.unsuspendUser);
router.post('/users/:id/force-password-reset', adminController.forcePasswordReset);
router.delete('/users/:id', adminController.deleteUser);

// Organizations
router.get('/organizations', adminController.getOrganizations);
router.get('/organizations/:id', adminController.getOrganization);
router.post('/organizations/:id/suspend', adminController.suspendOrganization);
router.post('/organizations/:id/unsuspend', adminController.unsuspendOrganization);
router.put('/organizations/:id/plan', adminController.updateOrgPlan);

// Settings
router.get('/settings', adminController.getSettings);
router.post('/settings', adminController.updateSettings);

// Billing and plans
router.get('/billing/subscriptions', adminController.getSubscriptions);
router.get('/billing/payments', adminController.getPayments);
router.get('/billing/plans', adminController.getPlanConfigs);
router.post('/billing/plans', adminController.upsertPlanConfig);

module.exports = router;
