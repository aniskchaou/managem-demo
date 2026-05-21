const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const auth = require('../middleware/auth');
const ctrl = require('../controllers/authController');
const oauthCtrl = require('../controllers/oauthController');

router.post('/register', [
  body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Name must be 2-100 characters'),
  body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
  body('accountRole').optional().isIn(['admin']).withMessage('Self-registration supports admin only'),
], ctrl.register);

router.post('/login', [
  body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
  body('password').notEmpty().withMessage('Password required'),
], ctrl.login);

router.post('/refresh', ctrl.refreshToken);
router.get('/me', auth, ctrl.getMe);
router.put('/profile', auth, ctrl.updateProfile);
router.put('/password', auth, ctrl.changePassword);
router.post('/forgot-password', ctrl.forgotPassword);
router.post('/reset-password', ctrl.resetPassword);
router.get('/invites/:token', ctrl.getInviteDetails);
router.post('/invites/accept', ctrl.acceptInvite);

// ── OAuth ─────────────────────────────────────────────────────────────────────
router.get('/google', oauthCtrl.googleRedirect);
router.get('/google/callback', oauthCtrl.googleCallback);
router.get('/github', oauthCtrl.githubRedirect);
router.get('/github/callback', oauthCtrl.githubCallback);

module.exports = router;
