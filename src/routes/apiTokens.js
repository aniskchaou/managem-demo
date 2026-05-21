const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const tc = require('../controllers/apiTokenController');

router.get('/api-tokens', authenticate, tc.getTokens);
router.post('/api-tokens', authenticate, tc.createToken);
router.delete('/api-tokens/:tokenId', authenticate, tc.revokeToken);

module.exports = router;
