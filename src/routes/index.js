const express = require('express');
const router = express.Router();

router.use('/auth', require('./auth'));
router.use('/users', require('./users'));
router.use('/organizations', require('./organizations'));
router.use('/projects', require('./projects'));
router.use('/issues', require('./issues'));
router.use('/notifications', require('./notifications'));
router.use('/admin', require('./admin'));
router.use('/projects', require('./wiki'));
router.use('/', require('./timeLogs'));
router.use('/projects', require('./customFields'));
router.use('/projects', require('./workflows'));
router.use('/organizations', require('./teams'));
router.use('/', require('./apiTokens'));
router.use('/projects', require('./projectConfig'));

module.exports = router;
