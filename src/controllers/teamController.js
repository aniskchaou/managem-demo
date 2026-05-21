const { Team, TeamMember, User, Organization, OrganizationMember } = require('../models');

// Helper: verify caller is org admin/owner
async function requireOrgAdmin(orgSlug, userId) {
  const org = await Organization.findOne({ where: { slug: orgSlug } });
  if (!org) return { error: 'Organization not found', status: 404 };
  const member = await OrganizationMember.findOne({ where: { organizationId: org.id, userId } });
  if (!member || !['owner', 'admin'].includes(member.role)) return { error: 'Insufficient permissions', status: 403 };
  return { org };
}

exports.getTeams = async (req, res, next) => {
  try {
    const { orgSlug } = req.params;
    const org = await Organization.findOne({ where: { slug: orgSlug } });
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found' });

    const isMember = await OrganizationMember.findOne({ where: { organizationId: org.id, userId: req.user.id } });
    if (!isMember) return res.status(403).json({ success: false, message: 'Access denied' });

    const teams = await Team.findAll({
      where: { organizationId: org.id },
      include: [
        { model: User, as: 'members', attributes: ['id', 'name', 'email', 'avatar'], through: { attributes: ['role'] } },
        { model: User, as: 'createdBy', attributes: ['id', 'name'] },
      ],
      order: [['createdAt', 'ASC']],
    });
    res.json({ success: true, data: teams });
  } catch (err) { next(err); }
};

exports.createTeam = async (req, res, next) => {
  try {
    const { orgSlug } = req.params;
    const { error, org } = await requireOrgAdmin(orgSlug, req.user.id);
    if (error) return res.status(error === 'Organization not found' ? 404 : 403).json({ success: false, message: error });

    const { name, description, color } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'Name is required' });

    const team = await Team.create({ organizationId: org.id, name, description, color, createdById: req.user.id });
    await TeamMember.create({ teamId: team.id, userId: req.user.id, role: 'lead' });

    const full = await Team.findByPk(team.id, {
      include: [{ model: User, as: 'members', attributes: ['id', 'name', 'email', 'avatar'], through: { attributes: ['role'] } }],
    });
    res.status(201).json({ success: true, message: 'Team created', data: full });
  } catch (err) { next(err); }
};

exports.updateTeam = async (req, res, next) => {
  try {
    const { orgSlug, teamId } = req.params;
    const { error } = await requireOrgAdmin(orgSlug, req.user.id);
    if (error) return res.status(error === 'Organization not found' ? 404 : 403).json({ success: false, message: error });

    const team = await Team.findByPk(teamId);
    if (!team) return res.status(404).json({ success: false, message: 'Team not found' });

    const { name, description, color } = req.body;
    await team.update({ name, description, color });
    res.json({ success: true, message: 'Team updated', data: team });
  } catch (err) { next(err); }
};

exports.deleteTeam = async (req, res, next) => {
  try {
    const { orgSlug, teamId } = req.params;
    const { error } = await requireOrgAdmin(orgSlug, req.user.id);
    if (error) return res.status(error === 'Organization not found' ? 404 : 403).json({ success: false, message: error });

    const team = await Team.findByPk(teamId);
    if (!team) return res.status(404).json({ success: false, message: 'Team not found' });
    await team.destroy();
    res.json({ success: true, message: 'Team deleted' });
  } catch (err) { next(err); }
};

exports.addTeamMember = async (req, res, next) => {
  try {
    const { orgSlug, teamId } = req.params;
    const { userId, role = 'member' } = req.body;
    const { error } = await requireOrgAdmin(orgSlug, req.user.id);
    if (error) return res.status(error === 'Organization not found' ? 404 : 403).json({ success: false, message: error });

    const team = await Team.findByPk(teamId);
    if (!team) return res.status(404).json({ success: false, message: 'Team not found' });

    const existing = await TeamMember.findOne({ where: { teamId, userId } });
    if (existing) return res.status(409).json({ success: false, message: 'User is already in this team' });

    await TeamMember.create({ teamId, userId, role });
    res.json({ success: true, message: 'Member added' });
  } catch (err) { next(err); }
};

exports.updateTeamMemberRole = async (req, res, next) => {
  try {
    const { orgSlug, teamId, userId } = req.params;
    const { role } = req.body;
    const { error } = await requireOrgAdmin(orgSlug, req.user.id);
    if (error) return res.status(error === 'Organization not found' ? 404 : 403).json({ success: false, message: error });

    const member = await TeamMember.findOne({ where: { teamId, userId } });
    if (!member) return res.status(404).json({ success: false, message: 'Member not found' });
    await member.update({ role });
    res.json({ success: true, message: 'Role updated' });
  } catch (err) { next(err); }
};

exports.removeTeamMember = async (req, res, next) => {
  try {
    const { orgSlug, teamId, userId } = req.params;
    const { error } = await requireOrgAdmin(orgSlug, req.user.id);
    if (error) return res.status(error === 'Organization not found' ? 404 : 403).json({ success: false, message: error });

    const member = await TeamMember.findOne({ where: { teamId, userId } });
    if (!member) return res.status(404).json({ success: false, message: 'Member not found' });
    await member.destroy();
    res.json({ success: true, message: 'Member removed' });
  } catch (err) { next(err); }
};
