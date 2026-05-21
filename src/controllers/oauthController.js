'use strict';

/**
 * OAuth controller – handles Google and GitHub OAuth 2.0 flows.
 * No external passport/OAuth libraries needed: uses Node's built-in `https`.
 */

const https = require('https');
const crypto = require('crypto');
const { User, Organization, OrganizationMember } = require('../models');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');

// ── HTTP helpers ──────────────────────────────────────────────────────────────

function httpsGet(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const req = https.request(
      {
        hostname: parsed.hostname,
        port: 443,
        path: parsed.pathname + parsed.search,
        method: 'GET',
        headers: { 'User-Agent': 'Managem/1.0', Accept: 'application/json', ...headers },
      },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => { try { resolve(JSON.parse(data)); } catch { resolve(data); } });
      },
    );
    req.on('error', reject);
    req.end();
  });
}

function httpsPost(url, body, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const data = new URLSearchParams(body).toString();
    const req = https.request(
      {
        hostname: parsed.hostname,
        port: 443,
        path: parsed.pathname + parsed.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
          'Content-Length': Buffer.byteLength(data),
          ...extraHeaders,
        },
      },
      (res) => {
        let d = '';
        res.on('data', (c) => (d += c));
        res.on('end', () => { try { resolve(JSON.parse(d)); } catch { resolve(d); } });
      },
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

// ── Token helpers ─────────────────────────────────────────────────────────────

function makeTokens(userId) {
  const accessToken = jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
  const refreshToken = jwt.sign({ id: userId }, process.env.JWT_REFRESH_SECRET, {
    expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
  });
  return { accessToken, refreshToken };
}

// ── Shared finish-login flow ──────────────────────────────────────────────────

async function finishLogin(res, { email, name, avatar, provider }) {
  let user = await User.findOne({ where: { email } });

  if (!user) {
    // Create a new user with a random unusable password
    const base = email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '');
    const username = base + Math.floor(Math.random() * 9000 + 1000);
    const randomPassword = crypto.randomBytes(32).toString('hex');

    user = await User.create({
      id: uuidv4(),
      name: name || email.split('@')[0],
      email,
      username,
      avatar: avatar || null,
      role: 'user',
      password: randomPassword, // not guessable; OAuth users sign in via provider
    });
  } else {
    // Update avatar if not set
    const updates = { lastLogin: new Date() };
    if (avatar && !user.avatar) updates.avatar = avatar;
    await user.update(updates);
  }

  const tokens = makeTokens(user.id);
  const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';
  const params = new URLSearchParams({
    access: tokens.accessToken,
    refresh: tokens.refreshToken,
    provider,
  });
  res.redirect(`${CLIENT_URL}/oauth/callback?${params}`);
}

// ── Google ────────────────────────────────────────────────────────────────────

exports.googleRedirect = (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return res.status(503).json({
      success: false,
      message: 'Google OAuth not configured. Set GOOGLE_CLIENT_ID in server .env.',
    });
  }

  const SERVER_URL = process.env.SERVER_URL || `http://localhost:${process.env.PORT || 5000}`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${SERVER_URL}/api/auth/google/callback`,
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'offline',
    prompt: 'select_account',
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
};

exports.googleCallback = async (req, res) => {
  const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';
  try {
    const { code } = req.query;
    if (!code) return res.redirect(`${CLIENT_URL}/login?error=oauth_denied`);

    const SERVER_URL = process.env.SERVER_URL || `http://localhost:${process.env.PORT || 5000}`;
    const tokenData = await httpsPost('https://oauth2.googleapis.com/token', {
      code,
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${SERVER_URL}/api/auth/google/callback`,
      grant_type: 'authorization_code',
    });

    if (!tokenData.access_token) {
      return res.redirect(`${CLIENT_URL}/login?error=oauth_failed`);
    }

    const profile = await httpsGet('https://www.googleapis.com/oauth2/v2/userinfo', {
      Authorization: `Bearer ${tokenData.access_token}`,
    });

    if (!profile.email) return res.redirect(`${CLIENT_URL}/login?error=no_email`);

    await finishLogin(res, {
      email: profile.email,
      name: profile.name,
      avatar: profile.picture,
      provider: 'google',
    });
  } catch (err) {
    console.error('[Google OAuth]', err.message);
    res.redirect(`${CLIENT_URL}/login?error=oauth_failed`);
  }
};

// ── GitHub ────────────────────────────────────────────────────────────────────

exports.githubRedirect = (req, res) => {
  const clientId = process.env.GITHUB_CLIENT_ID;
  if (!clientId) {
    return res.status(503).json({
      success: false,
      message: 'GitHub OAuth not configured. Set GITHUB_CLIENT_ID in server .env.',
    });
  }

  const SERVER_URL = process.env.SERVER_URL || `http://localhost:${process.env.PORT || 5000}`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${SERVER_URL}/api/auth/github/callback`,
    scope: 'user:email',
  });
  res.redirect(`https://github.com/login/oauth/authorize?${params}`);
};

exports.githubCallback = async (req, res) => {
  const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';
  try {
    const { code } = req.query;
    if (!code) return res.redirect(`${CLIENT_URL}/login?error=oauth_denied`);

    const tokenData = await httpsPost('https://github.com/login/oauth/access_token', {
      client_id: process.env.GITHUB_CLIENT_ID,
      client_secret: process.env.GITHUB_CLIENT_SECRET,
      code,
    });

    if (!tokenData.access_token) {
      return res.redirect(`${CLIENT_URL}/login?error=oauth_failed`);
    }

    const authHeader = { Authorization: `Bearer ${tokenData.access_token}` };

    // Fetch profile and emails in parallel
    const [profile, emailsData] = await Promise.all([
      httpsGet('https://api.github.com/user', authHeader),
      httpsGet('https://api.github.com/user/emails', authHeader),
    ]);

    // Pick primary verified email, fallback to profile.email or first in list
    let primaryEmail = profile.email;
    if (Array.isArray(emailsData)) {
      const primary = emailsData.find((e) => e.primary && e.verified);
      primaryEmail = primary?.email || emailsData[0]?.email || profile.email;
    }

    if (!primaryEmail) return res.redirect(`${CLIENT_URL}/login?error=no_email`);

    await finishLogin(res, {
      email: primaryEmail,
      name: profile.name || profile.login,
      avatar: profile.avatar_url,
      provider: 'github',
    });
  } catch (err) {
    console.error('[GitHub OAuth]', err.message);
    res.redirect(`${CLIENT_URL}/login?error=oauth_failed`);
  }
};
