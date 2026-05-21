const { ThirdPartyIntegration, Organization, OrganizationMember } = require('../models');

// ── Sensitive keys masked in all API responses ────────────────────────────────
const SENSITIVE_KEYS = ['secret', 'clientSecret', 'apiKey', 'secretKey', 'appSecret', 'webhookSecret', 'accessToken', 'privateKey'];

function maskConfig(config = {}) {
  const out = { ...config };
  for (const key of SENSITIVE_KEYS) {
    if (out[key]) out[key] = '••••••••';
  }
  return out;
}

const SUPPORTED_SERVICES = [
  'github', 'gitlab', 'bitbucket',
  'slack', 'microsoft_teams',
  'google_login', 'google_drive', 'google_meet', 'google_calendar',
  'stripe', 'paypal',
  'dropbox', 'onedrive',
];

const checkOrgAdmin = async (orgSlug, userId) => {
  const org = await Organization.findOne({ where: { slug: orgSlug } });
  if (!org) return null;
  const member = await OrganizationMember.findOne({ where: { organizationId: org.id, userId } });
  if (!member || (member.role !== 'admin' && member.role !== 'owner')) return null;
  return { org, member };
};

exports.getAll = async (req, res, next) => {
  try {
    const { orgSlug } = req.params;
    const access = await checkOrgAdmin(orgSlug, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Admin access required' });

    const rows = await ThirdPartyIntegration.findAll({
      where: { organizationId: access.org.id },
    });

    const enabledMap = {};
    for (const row of rows) enabledMap[row.service] = row;

    const result = SUPPORTED_SERVICES.map((service) => ({
      service,
      isEnabled: enabledMap[service]?.isEnabled || false,
      config: maskConfig(enabledMap[service]?.config || {}),
    }));

    res.json({ success: true, data: result });
  } catch (err) { next(err); }
};

exports.toggle = async (req, res, next) => {
  try {
    const { orgSlug, service } = req.params;
    const { isEnabled } = req.body;

    if (!SUPPORTED_SERVICES.includes(service)) {
      return res.status(400).json({ success: false, message: 'Unknown service' });
    }

    const access = await checkOrgAdmin(orgSlug, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Admin access required' });

    const [record] = await ThirdPartyIntegration.findOrCreate({
      where: { organizationId: access.org.id, service },
      defaults: { isEnabled: false, config: {}, enabledById: req.user.id },
    });

    record.isEnabled = typeof isEnabled === 'boolean' ? isEnabled : !record.isEnabled;
    record.enabledById = req.user.id;
    await record.save();

    res.json({ success: true, data: { service, isEnabled: record.isEnabled } });
  } catch (err) { next(err); }
};

// ── Save / load per-service config (credentials) ─────────────────────────────

exports.saveConfig = async (req, res, next) => {
  try {
    const { orgSlug, service } = req.params;
    const { config: incoming = {} } = req.body;

    if (!SUPPORTED_SERVICES.includes(service)) {
      return res.status(400).json({ success: false, message: 'Unknown service' });
    }

    const access = await checkOrgAdmin(orgSlug, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Admin access required' });

    const [record] = await ThirdPartyIntegration.findOrCreate({
      where: { organizationId: access.org.id, service },
      defaults: { isEnabled: false, config: {}, enabledById: req.user.id },
    });

    // Merge: keep existing value for keys where the new value looks masked (••••••••)
    const merged = { ...record.config };
    for (const [key, val] of Object.entries(incoming)) {
      if (typeof val === 'string' && val.includes('•')) continue; // skip masked placeholder
      merged[key] = val;
    }

    record.config = merged;
    record.enabledById = req.user.id;
    await record.save();

    res.json({ success: true, data: { service, config: maskConfig(record.config) } });
  } catch (err) { next(err); }
};

exports.getConfig = async (req, res, next) => {
  try {
    const { orgSlug, service } = req.params;

    if (!SUPPORTED_SERVICES.includes(service)) {
      return res.status(400).json({ success: false, message: 'Unknown service' });
    }

    const access = await checkOrgAdmin(orgSlug, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Admin access required' });

    const record = await ThirdPartyIntegration.findOne({
      where: { organizationId: access.org.id, service },
    });

    res.json({ success: true, data: { service, config: maskConfig(record?.config || {}) } });
  } catch (err) { next(err); }
};
