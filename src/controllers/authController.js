const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { validationResult } = require('express-validator');
const {
  User,
  Organization,
  OrganizationMember,
  OrganizationInvite,
  TeamMember,
  ProjectMember,
  sequelize,
} = require('../models');
const { Op } = require('sequelize');
const { getPlanLimits } = require('../utils/planConfig');

const generateTokens = (userId) => {
  const accessToken = jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
  const refreshToken = jwt.sign({ id: userId }, process.env.JWT_REFRESH_SECRET, {
    expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
  });
  return { accessToken, refreshToken };
};

exports.register = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array(), message: errors.array()[0].msg });
    }

    const { name, email, password, organizationName, accountRole = 'admin' } = req.body;
    if (accountRole !== 'admin') {
      return res.status(400).json({
        success: false,
        message: 'Team roles (dev, designer, devops, product owner, member) must be invited by an admin',
      });
    }

    // Self-registration always creates an admin-owned workspace on free plan.
    const normalizedPlan = 'free';
    const planLimits = await getPlanLimits(normalizedPlan);

    const existing = await User.scope('withPassword').findOne({ where: { email } });
    if (existing) {
      return res.status(409).json({ success: false, message: 'Email already in use' });
    }

    const username = email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '') + Math.floor(Math.random() * 1000);
    const hashed = await bcrypt.hash(password, 12);

    const t = await sequelize.transaction();
    try {
      const user = await User.create({ name, email, password: hashed, username, role: 'admin' }, { transaction: t });

      // Create default organization
      const slug = (organizationName || `${name}'s Workspace`)
        .toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') +
        '-' + Math.floor(Math.random() * 10000);

      const org = await Organization.create({
        name: organizationName || `${name}'s Workspace`,
        slug,
        plan: normalizedPlan,
        maxMembers: planLimits.maxMembers,
        maxProjects: planLimits.maxProjects,
        storageLimit: planLimits.storageLimit,
        ownerId: user.id,
      }, { transaction: t });

      await OrganizationMember.create({
        organizationId: org.id,
        userId: user.id,
        role: 'owner',
      }, { transaction: t });

      await t.commit();

      const tokens = generateTokens(user.id);
      const userData = user.toJSON();

      return res.status(201).json({
        success: true,
        message: 'Admin account created successfully',
        data: { user: userData, organization: org, organizations: [org], ...tokens },
      });
    } catch (err) {
      await t.rollback();
      throw err;
    }
  } catch (err) {
    next(err);
  }
};

exports.login = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, message: errors.array()[0].msg });
    }

    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    const user = await User.scope('withPassword').findOne({ where: { email } });
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    if (!user.isActive) {
      return res.status(403).json({ success: false, message: 'Account is deactivated' });
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    await user.update({ lastLogin: new Date() });

    const tokens = generateTokens(user.id);
    const userData = user.toJSON();
    delete userData.password;

    // Get user's organizations
    const memberRows = await OrganizationMember.findAll({ where: { userId: user.id } });
    const orgIds = memberRows.map((m) => m.organizationId);
    const orgs = await Organization.findAll({ where: { id: orgIds } });

    return res.json({
      success: true,
      message: 'Login successful',
      data: { user: userData, organizations: orgs, ...tokens },
    });
  } catch (err) {
    next(err);
  }
};

exports.refreshToken = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) {
      return res.status(400).json({ success: false, message: 'Refresh token required' });
    }

    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    const user = await User.findByPk(decoded.id);
    if (!user || !user.isActive) {
      return res.status(401).json({ success: false, message: 'User not found' });
    }

    const tokens = generateTokens(user.id);
    res.json({ success: true, data: tokens });
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: 'Invalid refresh token' });
    }
    next(err);
  }
};

exports.getMe = async (req, res, next) => {
  try {
    const user = await User.findByPk(req.user.id);
    const memberRows = await OrganizationMember.findAll({ where: { userId: req.user.id } });
    const orgIds = memberRows.map((m) => m.organizationId);
    const orgs = await Organization.findAll({ where: { id: orgIds } });
    res.json({ success: true, data: { user, organizations: orgs } });
  } catch (err) {
    next(err);
  }
};

exports.updateProfile = async (req, res, next) => {
  try {
    const { name, bio, timezone, avatar, department, jobTitle } = req.body;
    const user = await User.findByPk(req.user.id);
    await user.update({ name, bio, timezone, avatar, department, jobTitle });
    res.json({ success: true, message: 'Profile updated', data: user });
  } catch (err) {
    next(err);
  }
};

exports.changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.scope('withPassword').findByPk(req.user.id);

    const valid = await bcrypt.compare(currentPassword, user.password);
    if (!valid) {
      return res.status(400).json({ success: false, message: 'Current password is incorrect' });
    }

    const hashed = await bcrypt.hash(newPassword, 12);
    await user.update({ password: hashed });

    res.json({ success: true, message: 'Password changed successfully' });
  } catch (err) {
    next(err);
  }
};

exports.forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ success: false, message: 'Email is required' });

    const user = await User.scope('withPassword').findOne({ where: { email: email.toLowerCase().trim() } });
    // Always respond the same way to avoid user enumeration
    if (!user) return res.json({ success: true, message: 'If that email exists, a reset link has been sent' });

    const token = crypto.randomBytes(32).toString('hex');
    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

    await user.update({
      passwordResetToken: hashedToken,
      passwordResetExpires: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
    });

    // In production, send an email here. In development, expose the token in response.
    console.log(`[DEV] Password reset token for ${email}: ${token}`);
    const devData = process.env.NODE_ENV !== 'production' ? { devToken: token } : {};

    res.json({ success: true, message: 'If that email exists, a reset link has been sent', ...devData });
  } catch (err) {
    next(err);
  }
};

exports.resetPassword = async (req, res, next) => {
  try {
    const { token, password } = req.body;
    if (!token || !password) return res.status(400).json({ success: false, message: 'Token and password are required' });
    if (password.length < 8) return res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });

    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
    const user = await User.scope('withPassword').findOne({
      where: {
        passwordResetToken: hashedToken,
        passwordResetExpires: { [Op.gt]: new Date() },
      },
    });

    if (!user) return res.status(400).json({ success: false, message: 'Invalid or expired reset token' });

    const newHash = await bcrypt.hash(password, 12);
    await user.update({ password: newHash, passwordResetToken: null, passwordResetExpires: null });

    res.json({ success: true, message: 'Password reset successfully. You can now log in.' });
  } catch (err) {
    next(err);
  }
};

exports.getInviteDetails = async (req, res, next) => {
  try {
    const { token } = req.params;
    const invite = await OrganizationInvite.findOne({
      where: { token },
      include: [
        { model: Organization, as: 'organization', attributes: ['id', 'name', 'slug'] },
        { model: User, as: 'invitedBy', attributes: ['id', 'name', 'email'] },
      ],
    });

    if (!invite) return res.status(404).json({ success: false, message: 'Invitation not found' });
    if (invite.status !== 'pending') return res.status(400).json({ success: false, message: 'Invitation is no longer active' });
    if (new Date(invite.expiresAt) <= new Date()) {
      await invite.update({ status: 'expired' });
      return res.status(400).json({ success: false, message: 'Invitation has expired' });
    }

    return res.json({
      success: true,
      data: {
        email: invite.email,
        role: invite.orgRole,
        jobTitle: invite.jobTitle,
        organization: invite.organization,
        invitedBy: invite.invitedBy,
        expiresAt: invite.expiresAt,
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.acceptInvite = async (req, res, next) => {
  try {
    const { token, name, password } = req.body;
    if (!token || !name || !password) {
      return res.status(400).json({ success: false, message: 'Token, name and password are required' });
    }
    if (password.length < 8) {
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });
    }

    const invite = await OrganizationInvite.findOne({ where: { token } });
    if (!invite) return res.status(404).json({ success: false, message: 'Invitation not found' });
    if (invite.status !== 'pending') return res.status(400).json({ success: false, message: 'Invitation is no longer active' });
    if (new Date(invite.expiresAt) <= new Date()) {
      await invite.update({ status: 'expired' });
      return res.status(400).json({ success: false, message: 'Invitation has expired' });
    }

    const org = await Organization.findByPk(invite.organizationId);
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });

    const t = await sequelize.transaction();
    try {
      let user = await User.scope('withPassword').findOne({ where: { email: invite.email }, transaction: t, lock: t.LOCK.UPDATE });
      if (!user) {
        const usernameBase = invite.email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '') || 'user';
        const username = `${usernameBase}${Math.floor(Math.random() * 1000)}`;
        const hashed = await bcrypt.hash(password, 12);
        user = await User.create({
          name,
          email: invite.email,
          password: hashed,
          username,
          role: 'user',
          jobTitle: invite.jobTitle || null,
        }, { transaction: t });
      } else {
        const hashed = await bcrypt.hash(password, 12);
        await user.update({ name, password: hashed, jobTitle: invite.jobTitle || user.jobTitle }, { transaction: t });
      }

      const existingMembership = await OrganizationMember.findOne({
        where: { organizationId: org.id, userId: user.id },
        transaction: t,
      });
      if (!existingMembership) {
        await OrganizationMember.create({
          organizationId: org.id,
          userId: user.id,
          role: invite.orgRole || 'member',
        }, { transaction: t });
      }

      if (Array.isArray(invite.teamIds) && invite.teamIds.length > 0) {
        for (const teamId of invite.teamIds) {
          const existingTeamMembership = await TeamMember.findOne({ where: { teamId, userId: user.id }, transaction: t });
          if (!existingTeamMembership) {
            await TeamMember.create({ teamId, userId: user.id, role: 'member' }, { transaction: t });
          }
        }
      }

      if (Array.isArray(invite.projectIds) && invite.projectIds.length > 0) {
        for (const projectId of invite.projectIds) {
          const existingProjectMembership = await ProjectMember.findOne({ where: { projectId, userId: user.id }, transaction: t });
          if (!existingProjectMembership) {
            await ProjectMember.create({ projectId, userId: user.id, role: 'member' }, { transaction: t });
          }
        }
      }

      await invite.update({
        status: 'accepted',
        acceptedById: user.id,
        acceptedAt: new Date(),
      }, { transaction: t });

      await t.commit();

      const tokens = generateTokens(user.id);
      const userData = user.toJSON();
      delete userData.password;

      const memberRows = await OrganizationMember.findAll({ where: { userId: user.id } });
      const orgIds = memberRows.map((m) => m.organizationId);
      const orgs = await Organization.findAll({ where: { id: orgIds } });

      return res.json({
        success: true,
        message: 'Invitation accepted successfully',
        data: { user: userData, organizations: orgs, ...tokens },
      });
    } catch (err) {
      await t.rollback();
      throw err;
    }
  } catch (err) {
    next(err);
  }
};
