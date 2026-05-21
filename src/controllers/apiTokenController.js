const crypto = require('crypto');
const { ApiToken, Organization, OrganizationMember } = require('../models');

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

exports.getTokens = async (req, res, next) => {
  try {
    const tokens = await ApiToken.findAll({
      where: { userId: req.user.id, isActive: true },
      attributes: { exclude: ['tokenHash'] },
      order: [['createdAt', 'DESC']],
    });
    res.json({ success: true, data: tokens });
  } catch (err) { next(err); }
};

exports.createToken = async (req, res, next) => {
  try {
    const { name, scopes = ['read'], expiresAt, organizationId } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'Token name is required' });

    if (organizationId) {
      const member = await OrganizationMember.findOne({ where: { organizationId, userId: req.user.id } });
      if (!member) return res.status(403).json({ success: false, message: 'Not a member of this organization' });
    }

    const rawToken = generateToken();
    const tokenHash = hashToken(rawToken);
    const tokenPrefix = rawToken.substring(0, 8);

    const token = await ApiToken.create({
      userId: req.user.id,
      organizationId: organizationId || null,
      name,
      tokenHash,
      tokenPrefix,
      scopes,
      expiresAt: expiresAt || null,
    });

    // Return the raw token ONLY on creation — it won't be retrievable again
    res.status(201).json({
      success: true,
      message: 'Token created',
      data: {
        id: token.id,
        name: token.name,
        tokenPrefix,
        scopes: token.scopes,
        expiresAt: token.expiresAt,
        createdAt: token.createdAt,
        token: `mgm_${rawToken}`, // full token only shown once
      },
    });
  } catch (err) { next(err); }
};

exports.revokeToken = async (req, res, next) => {
  try {
    const { tokenId } = req.params;
    const token = await ApiToken.findOne({ where: { id: tokenId, userId: req.user.id } });
    if (!token) return res.status(404).json({ success: false, message: 'Token not found' });
    await token.update({ isActive: false });
    res.json({ success: true, message: 'Token revoked' });
  } catch (err) { next(err); }
};
