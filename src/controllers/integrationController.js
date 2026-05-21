const { OrgIntegration, Organization, OrganizationMember, User } = require('../models');
const https = require('https');
const http = require('http');

const checkOrgAdmin = async (orgSlug, userId) => {
  const org = await Organization.findOne({ where: { slug: orgSlug } });
  if (!org) return null;
  const member = await OrganizationMember.findOne({ where: { organizationId: org.id, userId } });
  if (!member || (member.role !== 'admin' && member.role !== 'owner')) return null;
  return { org, member };
};

// Dispatch an event to all active integrations for an org
exports.dispatch = async (orgId, eventType, payload) => {
  try {
    const integrations = await OrgIntegration.findAll({
      where: { organizationId: orgId, isActive: true },
    });
    for (const integration of integrations) {
      if (!integration.events.includes(eventType) && !integration.events.includes('*')) continue;

      const body = JSON.stringify({ event: eventType, payload, timestamp: new Date().toISOString() });
      const url = new URL(integration.url);
      const options = {
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: url.pathname + url.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          ...(integration.secret ? { 'X-Webhook-Secret': integration.secret } : {}),
        },
      };
      const client = url.protocol === 'https:' ? https : http;
      const req = client.request(options);
      req.on('error', () => {}); // silently ignore dispatch errors
      req.write(body);
      req.end();
    }
  } catch (e) {
    // dispatch errors are non-fatal
  }
};

exports.getIntegrations = async (req, res, next) => {
  try {
    const { orgSlug } = req.params;
    const access = await checkOrgAdmin(orgSlug, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Admin access required' });

    const integrations = await OrgIntegration.findAll({
      where: { organizationId: access.org.id },
      include: [{ model: User, as: 'createdBy', attributes: ['id', 'name', 'avatar'] }],
      order: [['createdAt', 'DESC']],
    });
    res.json({ success: true, data: integrations });
  } catch (err) { next(err); }
};

exports.createIntegration = async (req, res, next) => {
  try {
    const { orgSlug } = req.params;
    const access = await checkOrgAdmin(orgSlug, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Admin access required' });

    const { type, name, url, secret, events } = req.body;
    if (!type || !name || !url) return res.status(400).json({ success: false, message: 'type, name, url are required' });

    const integration = await OrgIntegration.create({
      organizationId: access.org.id,
      type, name, url,
      secret: secret || null,
      events: events || [],
      createdById: req.user.id,
    });
    res.status(201).json({ success: true, data: integration });
  } catch (err) { next(err); }
};

exports.updateIntegration = async (req, res, next) => {
  try {
    const { orgSlug, integrationId } = req.params;
    const access = await checkOrgAdmin(orgSlug, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Admin access required' });

    const integration = await OrgIntegration.findOne({ where: { id: integrationId, organizationId: access.org.id } });
    if (!integration) return res.status(404).json({ success: false, message: 'Integration not found' });

    const { name, url, secret, events, isActive } = req.body;
    await integration.update({ name, url, secret, events, isActive });
    res.json({ success: true, data: integration });
  } catch (err) { next(err); }
};

exports.deleteIntegration = async (req, res, next) => {
  try {
    const { orgSlug, integrationId } = req.params;
    const access = await checkOrgAdmin(orgSlug, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Admin access required' });

    const integration = await OrgIntegration.findOne({ where: { id: integrationId, organizationId: access.org.id } });
    if (!integration) return res.status(404).json({ success: false, message: 'Integration not found' });

    await integration.destroy();
    res.json({ success: true, message: 'Integration deleted' });
  } catch (err) { next(err); }
};
