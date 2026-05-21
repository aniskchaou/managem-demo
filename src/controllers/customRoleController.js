const { CustomRole, Organization, OrganizationMember } = require('../models');

async function requireOrgAdmin(orgSlug, userId) {
  const org = await Organization.findOne({ where: { slug: orgSlug } });
  if (!org) return { error: 'Organization not found', status: 404 };
  const member = await OrganizationMember.findOne({ where: { organizationId: org.id, userId } });
  if (!member || !['owner', 'admin'].includes(member.role)) return { error: 'Insufficient permissions', status: 403 };
  return { org };
}

exports.getRoles = async (req, res, next) => {
  try {
    const { orgSlug } = req.params;
    const org = await Organization.findOne({ where: { slug: orgSlug } });
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });
    const isMember = await OrganizationMember.findOne({ where: { organizationId: org.id, userId: req.user.id } });
    if (!isMember) return res.status(403).json({ success: false, message: 'Access denied' });
    const roles = await CustomRole.findAll({ where: { organizationId: org.id }, order: [['createdAt', 'ASC']] });
    res.json({ success: true, data: roles });
  } catch (err) { next(err); }
};

exports.createRole = async (req, res, next) => {
  try {
    const { orgSlug } = req.params;
    const { error, org } = await requireOrgAdmin(orgSlug, req.user.id);
    if (error) return res.status(error === 'Organization not found' ? 404 : 403).json({ success: false, message: error });

    const { name, description, permissions = [], color } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'Name required' });

    const role = await CustomRole.create({ organizationId: org.id, name, description, permissions, color });
    res.status(201).json({ success: true, data: role });
  } catch (err) { next(err); }
};

exports.updateRole = async (req, res, next) => {
  try {
    const { orgSlug, roleId } = req.params;
    const { error } = await requireOrgAdmin(orgSlug, req.user.id);
    if (error) return res.status(error === 'Organization not found' ? 404 : 403).json({ success: false, message: error });

    const role = await CustomRole.findByPk(roleId);
    if (!role) return res.status(404).json({ success: false, message: 'Role not found' });

    const { name, description, permissions, color } = req.body;
    await role.update({ name, description, permissions, color });
    res.json({ success: true, data: role });
  } catch (err) { next(err); }
};

exports.deleteRole = async (req, res, next) => {
  try {
    const { orgSlug, roleId } = req.params;
    const { error } = await requireOrgAdmin(orgSlug, req.user.id);
    if (error) return res.status(error === 'Organization not found' ? 404 : 403).json({ success: false, message: error });

    const role = await CustomRole.findByPk(roleId);
    if (!role) return res.status(404).json({ success: false, message: 'Role not found' });
    await role.destroy();
    res.json({ success: true, message: 'Role deleted' });
  } catch (err) { next(err); }
};
