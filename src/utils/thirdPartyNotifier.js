/**
 * Third-party notification utilities.
 * Fires Slack / Microsoft Teams webhooks when issues are created or updated.
 * Uses only Node's built-in `https` module — no extra dependencies.
 */

'use strict';

const https = require('https');
const http = require('http');
const { ThirdPartyIntegration } = require('../models');

// ── Low-level POST helper ─────────────────────────────────────────────────────

function postJSON(url, payload) {
  return new Promise((resolve, reject) => {
    let parsed;
    try { parsed = new URL(url); } catch { return reject(new Error(`Invalid webhook URL: ${url}`)); }

    const data = JSON.stringify(payload);
    const lib = parsed.protocol === 'https:' ? https : http;

    const req = lib.request(
      {
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
        path: parsed.pathname + parsed.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
        },
      },
      (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => resolve({ status: res.statusCode, body }));
      },
    );

    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

// ── Per-service senders ───────────────────────────────────────────────────────

async function sendSlack(webhookUrl, text) {
  await postJSON(webhookUrl, { text });
}

async function sendTeams(webhookUrl, title, text) {
  await postJSON(webhookUrl, {
    '@type': 'MessageCard',
    '@context': 'https://schema.org/extensions',
    summary: title,
    themeColor: '0076D7',
    sections: [{ activityTitle: title, activityText: text }],
  });
}

// ── Internal helper ───────────────────────────────────────────────────────────

async function getEnabled(organizationId, service) {
  return ThirdPartyIntegration.findOne({
    where: { organizationId, service, isEnabled: true },
  });
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Fire Slack/Teams notifications after an issue is created.
 * @param {string}  organizationId
 * @param {{ id: string, issueKey: string, title: string }} issue
 * @param {string}  actorName  display name of the creator
 */
async function notifyOnIssueCreate(organizationId, issue, actorName) {
  const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';
  const link = `${CLIENT_URL}/issues/${issue.id}`;
  const issueRef = `${issue.issueKey}: ${issue.title}`;

  // Slack
  const slackRow = await getEnabled(organizationId, 'slack');
  if (slackRow?.config?.webhookUrl) {
    const text = `*New issue created* by ${actorName}\n*<${link}|${issueRef}>*`;
    await sendSlack(slackRow.config.webhookUrl, text).catch((e) =>
      console.error('[Slack] send error:', e.message),
    );
  }

  // Microsoft Teams
  const teamsRow = await getEnabled(organizationId, 'microsoft_teams');
  if (teamsRow?.config?.webhookUrl) {
    await sendTeams(
      teamsRow.config.webhookUrl,
      `New Issue: ${issueRef}`,
      `Created by ${actorName}`,
    ).catch((e) => console.error('[Teams] send error:', e.message));
  }
}

/**
 * Fire Slack/Teams notifications after an issue is updated.
 * @param {string}  organizationId
 * @param {{ id: string, issueKey: string, title: string }} issue
 * @param {string}  actorName
 * @param {string[]} changedFields  e.g. ['status', 'assigneeId']
 */
async function notifyOnIssueUpdate(organizationId, issue, actorName, changedFields) {
  if (!changedFields?.length) return;

  const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';
  const link = `${CLIENT_URL}/issues/${issue.id}`;
  const issueRef = `${issue.issueKey}: ${issue.title}`;
  const summary = changedFields.join(', ');

  // Slack
  const slackRow = await getEnabled(organizationId, 'slack');
  if (slackRow?.config?.webhookUrl) {
    const text = `*Issue updated* by ${actorName} — changed: ${summary}\n*<${link}|${issueRef}>*`;
    await sendSlack(slackRow.config.webhookUrl, text).catch((e) =>
      console.error('[Slack] send error:', e.message),
    );
  }

  // Microsoft Teams
  const teamsRow = await getEnabled(organizationId, 'microsoft_teams');
  if (teamsRow?.config?.webhookUrl) {
    await sendTeams(
      teamsRow.config.webhookUrl,
      `Issue Updated: ${issueRef}`,
      `Changed: ${summary} by ${actorName}`,
    ).catch((e) => console.error('[Teams] send error:', e.message));
  }
}

module.exports = { notifyOnIssueCreate, notifyOnIssueUpdate };
