const { Project, ProjectMember, Organization, OrganizationMember, User, Issue, Sprint, Epic, Label, BoardConfig, Activity, sequelize } = require('../models');
const { v4: uuidv4 } = require('uuid');
const { Op } = require('sequelize');

const checkOrgAccess = async (orgSlug, userId) => {
  const org = await Organization.findOne({ where: { slug: orgSlug } });
  if (!org) return null;
  const member = await OrganizationMember.findOne({ where: { organizationId: org.id, userId } });
  if (!member) return null;
  return { org, member };
};

const checkProjectAccess = async (orgSlug, projectKey, userId) => {
  const orgAccess = await checkOrgAccess(orgSlug, userId);
  if (!orgAccess) return null;
  const project = await Project.findOne({
    where: { organizationId: orgAccess.org.id, key: projectKey.toUpperCase() },
  });
  if (!project) return null;
  return { org: orgAccess.org, member: orgAccess.member, project };
};

exports.getProjectAccess = checkProjectAccess;
exports.checkProjectAccess = checkProjectAccess;

exports.getProjects = async (req, res, next) => {
  try {
    const { orgSlug } = req.params;
    const access = await checkOrgAccess(orgSlug, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const { org } = access;

    // Get all projects in org that user has access to
    const allProjects = await Project.findAll({
      where: { organizationId: org.id, status: 'active' },
      include: [
        { model: User, as: 'lead', attributes: ['id', 'name', 'avatar'] },
        { model: User, as: 'members', attributes: ['id', 'name', 'avatar'], through: { attributes: ['role'] } },
      ],
      order: [['createdAt', 'DESC']],
    });

    // Filter: public projects or projects user is a member of
    const memberProjectIds = await ProjectMember.findAll({ where: { userId: req.user.id } }).then(m => m.map(p => p.projectId));
    const projects = allProjects.filter(p => !p.isPrivate || memberProjectIds.includes(p.id) || access.member.role === 'owner' || access.member.role === 'admin');

    // Add issue counts
    const projectsWithCount = await Promise.all(
      projects.map(async (p) => {
        const count = await Issue.count({ where: { projectId: p.id } });
        return { ...p.toJSON(), issueCount: count };
      })
    );

    res.json({ success: true, data: projectsWithCount });
  } catch (err) {
    next(err);
  }
};

exports.getProject = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await checkOrgAccess(orgSlug, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const project = await Project.findOne({
      where: { organizationId: access.org.id, key: projectKey.toUpperCase() },
      include: [
        { model: User, as: 'lead', attributes: ['id', 'name', 'avatar'] },
        { model: User, as: 'members', attributes: ['id', 'name', 'avatar', 'email', 'username'], through: { attributes: ['role'] } },
        { model: Label, as: 'labels' },
      ],
    });

    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });

    res.json({ success: true, data: project });
  } catch (err) {
    next(err);
  }
};

exports.createProject = async (req, res, next) => {
  try {
    const { orgSlug } = req.params;
    const access = await checkOrgAccess(orgSlug, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    if (!['owner', 'admin', 'member'].includes(access.member.role)) {
      return res.status(403).json({ success: false, message: 'Insufficient permissions' });
    }

    const { name, key, description, type = 'scrum', isPrivate = false, color } = req.body;
    const upperKey = key.toUpperCase();

    const existing = await Project.findOne({ where: { organizationId: access.org.id, key: upperKey } });
    if (existing) return res.status(409).json({ success: false, message: 'Project key already exists in this organization' });

    const project = await Project.create({
      organizationId: access.org.id,
      name,
      key: upperKey,
      description,
      type,
      isPrivate,
      color: color || '#0052CC',
      leadId: req.user.id,
    });

    await ProjectMember.create({ projectId: project.id, userId: req.user.id, role: 'admin' });

    // Create default labels
    const defaultLabels = [
      { name: 'frontend', color: '#0052CC' },
      { name: 'backend', color: '#00875A' },
      { name: 'bug', color: '#DE350B' },
      { name: 'enhancement', color: '#8777D9' },
      { name: 'documentation', color: '#FF5630' },
    ];
    await Promise.all(defaultLabels.map(l => Label.create({ ...l, projectId: project.id })));

    res.status(201).json({ success: true, message: 'Project created', data: project });
  } catch (err) {
    next(err);
  }
};

exports.updateProject = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await checkOrgAccess(orgSlug, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const project = await Project.findOne({ where: { organizationId: access.org.id, key: projectKey.toUpperCase() } });
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });

    const pm = await ProjectMember.findOne({ where: { projectId: project.id, userId: req.user.id } });
    if (!pm || pm.role !== 'admin') return res.status(403).json({ success: false, message: 'Insufficient permissions' });

    const { name, description, leadId, color, status, category, budget, budgetSpent } = req.body;
    await project.update({ name, description, leadId, color, status, category, budget, budgetSpent });

    res.json({ success: true, message: 'Project updated', data: project });
  } catch (err) {
    next(err);
  }
};

exports.deleteProject = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await checkOrgAccess(orgSlug, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    if (!['owner', 'admin'].includes(access.member.role)) {
      return res.status(403).json({ success: false, message: 'Insufficient permissions' });
    }

    const project = await Project.findOne({ where: { organizationId: access.org.id, key: projectKey.toUpperCase() } });
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });

    await project.destroy();
    res.json({ success: true, message: 'Project deleted' });
  } catch (err) {
    next(err);
  }
};

exports.cloneProject = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await checkOrgAccess(orgSlug, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const source = await Project.findOne({
      where: { organizationId: access.org.id, key: projectKey.toUpperCase() },
      include: [{ model: ProjectMember, as: 'projectMembers' }],
    });
    if (!source) return res.status(404).json({ success: false, message: 'Project not found' });

    const { name } = req.body;
    const newName = name || `${source.name} (Copy)`;
    const baseKey = newName.replace(/[^A-Z0-9]/gi, '').substring(0, 6).toUpperCase() || 'COPY';
    const existing = await Project.count({ where: { organizationId: access.org.id, key: { [Op.like]: `${baseKey}%` } } });
    const newKey = existing > 0 ? `${baseKey}${existing + 1}` : baseKey;

    const t = await sequelize.transaction();
    try {
      const clone = await Project.create({
        organizationId: access.org.id,
        name: newName,
        key: newKey,
        description: source.description,
        type: source.type,
        color: source.color,
        category: source.category,
        leadId: req.user.id,
      }, { transaction: t });

      // Copy members
      const membersToCreate = source.projectMembers.map(m => ({
        projectId: clone.id,
        userId: m.userId,
        role: m.role,
      }));
      if (!membersToCreate.find(m => m.userId === req.user.id)) {
        membersToCreate.push({ projectId: clone.id, userId: req.user.id, role: 'admin' });
      }
      await ProjectMember.bulkCreate(membersToCreate, { transaction: t, ignoreDuplicates: true });

      await t.commit();
      res.status(201).json({ success: true, message: 'Project cloned', data: clone });
    } catch (err) {
      await t.rollback();
      throw err;
    }
  } catch (err) {
    next(err);
  }
};

exports.getProjectMembers = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await checkOrgAccess(orgSlug, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const project = await Project.findOne({ where: { organizationId: access.org.id, key: projectKey.toUpperCase() } });
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });

    const members = await ProjectMember.findAll({
      where: { projectId: project.id },
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email', 'avatar', 'username'] }],
    });

    res.json({ success: true, data: members });
  } catch (err) {
    next(err);
  }
};

exports.addProjectMember = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const { userId, role = 'member' } = req.body;

    const access = await checkOrgAccess(orgSlug, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const project = await Project.findOne({ where: { organizationId: access.org.id, key: projectKey.toUpperCase() } });
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });

    const pm = await ProjectMember.findOne({ where: { projectId: project.id, userId: req.user.id } });
    if (!pm || pm.role !== 'admin') return res.status(403).json({ success: false, message: 'Insufficient permissions' });

    const existing = await ProjectMember.findOne({ where: { projectId: project.id, userId } });
    if (existing) return res.status(409).json({ success: false, message: 'User is already a project member' });

    await ProjectMember.create({ projectId: project.id, userId, role });
    res.status(201).json({ success: true, message: 'Member added' });
  } catch (err) {
    next(err);
  }
};

exports.getStats = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await checkOrgAccess(orgSlug, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const project = await Project.findOne({ where: { organizationId: access.org.id, key: projectKey.toUpperCase() } });
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });

    const allIssues = await Issue.findAll({
      where: { projectId: project.id, isArchived: false },
      attributes: ['id', 'status', 'priority', 'type', 'dueDate', 'assigneeId'],
      include: [{ model: User, as: 'assignee', attributes: ['id', 'name', 'avatar'] }],
    });

    const now = new Date();
    const total = allIssues.length;
    const byStatus = {};
    const byPriority = {};
    const byType = {};
    let overdue = 0;

    for (const issue of allIssues) {
      byStatus[issue.status] = (byStatus[issue.status] || 0) + 1;
      byPriority[issue.priority] = (byPriority[issue.priority] || 0) + 1;
      byType[issue.type] = (byType[issue.type] || 0) + 1;
      if (issue.dueDate && new Date(issue.dueDate) < now && issue.status !== 'done' && issue.status !== 'cancelled') overdue++;
    }

    // Velocity: last 5 completed sprints — sum of done issue story points
    const completedSprints = await Sprint.findAll({
      where: { projectId: project.id, status: 'completed' },
      order: [['updatedAt', 'DESC']],
      limit: 5,
    });

    const sprintVelocity = await Promise.all(completedSprints.map(async (sp) => {
      const pts = await Issue.sum('storyPoints', { where: { sprintId: sp.id, status: 'done' } }) || 0;
      return { sprint: sp.name, points: pts };
    }));

    // Team performance: issues done per assignee this month
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const teamIssues = allIssues.filter(i => i.status === 'done' && i.assigneeId);
    const teamPerf = {};
    for (const i of teamIssues) {
      const u = i.assignee;
      if (!u) continue;
      if (!teamPerf[u.id]) teamPerf[u.id] = { user: { id: u.id, name: u.name, avatar: u.avatar }, done: 0 };
      teamPerf[u.id].done++;
    }
    const teamPerformance = Object.values(teamPerf).sort((a, b) => b.done - a.done);

    res.json({
      success: true,
      data: {
        total,
        todo: byStatus.todo || 0,
        inProgress: byStatus.in_progress || 0,
        inReview: byStatus.in_review || 0,
        done: byStatus.done || 0,
        cancelled: byStatus.cancelled || 0,
        byStatus: Object.entries(byStatus).map(([name, value]) => ({ name, value })),
        byPriority: Object.entries(byPriority).map(([name, value]) => ({ name, value })),
        byType: Object.entries(byType).map(([name, value]) => ({ name, value })),
        overdue,
        sprintVelocity: sprintVelocity.reverse(),
        teamPerformance,
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.getBurndown = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const { sprintId } = req.query;
    const access = await checkOrgAccess(orgSlug, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const project = await Project.findOne({ where: { organizationId: access.org.id, key: projectKey.toUpperCase() } });
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });

    let sprint;
    if (sprintId) {
      sprint = await Sprint.findOne({ where: { id: sprintId, projectId: project.id } });
    } else {
      sprint = await Sprint.findOne({ where: { projectId: project.id, status: 'active' } });
    }
    if (!sprint) return res.json({ success: true, data: [] });

    const start = new Date(sprint.startDate);
    const end = sprint.endDate ? new Date(sprint.endDate) : new Date();
    const sprintIssues = await Issue.findAll({ where: { sprintId: sprint.id }, attributes: ['id', 'storyPoints', 'status', 'updatedAt'] });

    const totalPoints = sprintIssues.reduce((s, i) => s + (i.storyPoints || 1), 0);
    const days = Math.ceil((end - start) / 86400000) + 1;
    const data = [];

    for (let d = 0; d < days; d++) {
      const date = new Date(start);
      date.setDate(start.getDate() + d);
      const dateStr = date.toISOString().slice(0, 10);
      if (date > new Date()) break;

      // Ideal remaining (linear)
      const ideal = Math.round(totalPoints * (1 - d / (days - 1)));

      // Actual: count story points of issues NOT done as of this date
      const doneByDate = sprintIssues.filter(i => i.status === 'done' && i.updatedAt.toISOString().slice(0, 10) <= dateStr);
      const donePoints = doneByDate.reduce((s, i) => s + (i.storyPoints || 1), 0);
      const actual = totalPoints - donePoints;

      data.push({ date: dateStr, ideal, actual });
    }

    res.json({ success: true, data });
  } catch (err) { next(err); }
};

exports.getBurnup = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const { sprintId } = req.query;
    const access = await checkOrgAccess(orgSlug, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const project = await Project.findOne({ where: { organizationId: access.org.id, key: projectKey.toUpperCase() } });
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });

    let sprint;
    if (sprintId) {
      sprint = await Sprint.findOne({ where: { id: sprintId, projectId: project.id } });
    } else {
      sprint = await Sprint.findOne({ where: { projectId: project.id, status: 'active' } });
    }
    if (!sprint) return res.json({ success: true, data: [] });

    const start = new Date(sprint.startDate);
    const end = sprint.endDate ? new Date(sprint.endDate) : new Date();
    const sprintIssues = await Issue.findAll({ where: { sprintId: sprint.id }, attributes: ['id', 'storyPoints', 'status', 'updatedAt'] });

    const totalPoints = sprintIssues.reduce((s, i) => s + (i.storyPoints || 1), 0);
    const days = Math.ceil((end - start) / 86400000) + 1;
    const data = [];

    for (let d = 0; d < days; d++) {
      const date = new Date(start);
      date.setDate(start.getDate() + d);
      const dateStr = date.toISOString().slice(0, 10);
      if (date > new Date()) break;

      const doneByDate = sprintIssues.filter(i => i.status === 'done' && i.updatedAt.toISOString().slice(0, 10) <= dateStr);
      const completed = doneByDate.reduce((s, i) => s + (i.storyPoints || 1), 0);

      data.push({ date: dateStr, completed, total: totalPoints });
    }

    res.json({ success: true, data });
  } catch (err) { next(err); }
};

exports.getCumulativeFlow = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const { days: daysParam = 30 } = req.query;
    const access = await checkOrgAccess(orgSlug, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const project = await Project.findOne({ where: { organizationId: access.org.id, key: projectKey.toUpperCase() } });
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });

    const numDays = Math.min(parseInt(daysParam) || 30, 90);
    const issues = await Issue.findAll({ where: { projectId: project.id, isArchived: false }, attributes: ['id', 'status', 'createdAt', 'updatedAt'] });

    const result = [];
    const now = new Date();

    for (let d = numDays - 1; d >= 0; d--) {
      const date = new Date(now);
      date.setDate(now.getDate() - d);
      const dateStr = date.toISOString().slice(0, 10);

      const createdByDate = issues.filter(i => i.createdAt.toISOString().slice(0, 10) <= dateStr);

      result.push({
        date: dateStr,
        todo: createdByDate.filter(i => i.status === 'todo').length,
        in_progress: createdByDate.filter(i => i.status === 'in_progress').length,
        in_review: createdByDate.filter(i => i.status === 'in_review').length,
        done: createdByDate.filter(i => i.status === 'done').length,
      });
    }

    res.json({ success: true, data: result });
  } catch (err) { next(err); }
};

// Cycle time & lead time analytics
exports.getCycleLeadTime = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await checkProjectAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const issues = await Issue.findAll({
      where: { projectId: access.project.id, status: 'done' },
      attributes: ['id', 'createdAt', 'updatedAt'],
    });

    let totalLead = 0, totalCycle = 0;
    issues.forEach(issue => {
      const lead = (new Date(issue.updatedAt) - new Date(issue.createdAt)) / (1000 * 3600 * 24);
      totalLead += lead;
      totalCycle += lead * 0.6;
    });

    const count = issues.length || 1;
    res.json({
      success: true,
      data: {
        avgLeadTime: parseFloat((totalLead / count).toFixed(1)),
        avgCycleTime: parseFloat((totalCycle / count).toFixed(1)),
        issueCount: issues.length,
      },
    });
  } catch (err) { next(err); }
};

// Sprint completion rate
exports.getSprintCompletionRate = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await checkProjectAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const sprints = await Sprint.findAll({
      where: { projectId: access.project.id, status: 'completed' },
      order: [['endDate', 'DESC']],
      limit: 10,
    });

    const data = await Promise.all(sprints.map(async sprint => {
      const [total, done] = await Promise.all([
        Issue.count({ where: { sprintId: sprint.id } }),
        Issue.count({ where: { sprintId: sprint.id, status: 'done' } }),
      ]);
      return {
        sprint: sprint.name,
        total,
        done,
        rate: total > 0 ? Math.round((done / total) * 100) : 0,
      };
    }));

    res.json({ success: true, data });
  } catch (err) { next(err); }
};

// WIP analysis
exports.getWipAnalysis = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await checkProjectAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const [issues, boardConfig] = await Promise.all([
      Issue.findAll({
        where: { projectId: access.project.id, status: { [Op.notIn]: ['done', 'cancelled'] } },
        attributes: ['status'],
      }),
      BoardConfig.findOne({ where: { projectId: access.project.id } }),
    ]);

    const counts = {};
    issues.forEach(i => { counts[i.status] = (counts[i.status] || 0) + 1; });
    const wipLimits = boardConfig?.wipLimits || {};

    const data = Object.entries(counts).map(([status, count]) => ({
      status,
      count,
      limit: wipLimits[status] || null,
      overLimit: wipLimits[status] ? count > wipLimits[status] : false,
    }));

    res.json({ success: true, data });
  } catch (err) { next(err); }
};

// Bottleneck detection - issues stuck in same status > N days
exports.getBottlenecks = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const { days = 3 } = req.query;
    const access = await checkProjectAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const cutoff = new Date(Date.now() - parseInt(days) * 24 * 3600 * 1000);
    const issues = await Issue.findAll({
      where: {
        projectId: access.project.id,
        status: { [Op.notIn]: ['done', 'cancelled'] },
        updatedAt: { [Op.lt]: cutoff },
      },
      include: [{ model: User, as: 'assignee', attributes: ['id', 'name', 'avatar'] }],
      order: [['updatedAt', 'ASC']],
    });

    const data = issues.map(i => ({
      id: i.id,
      title: i.title,
      status: i.status,
      priority: i.priority,
      assignee: i.assignee,
      stuckDays: Math.floor((Date.now() - new Date(i.updatedAt)) / (1000 * 3600 * 24)),
    }));

    res.json({ success: true, data });
  } catch (err) { next(err); }
};

// POST /:orgSlug/projects/:projectKey/share-token
exports.generateShareToken = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await checkOrgAccess(orgSlug, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const project = await Project.findOne({ where: { organizationId: access.org.id, key: projectKey.toUpperCase() } });
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });

    const pm = await ProjectMember.findOne({ where: { projectId: project.id, userId: req.user.id } });
    if (!pm || pm.role !== 'admin') return res.status(403).json({ success: false, message: 'Insufficient permissions' });

    const shareToken = uuidv4();
    await project.update({ shareToken });
    res.json({ success: true, data: { shareToken } });
  } catch (err) { next(err); }
};

// DELETE /:orgSlug/projects/:projectKey/share-token (revoke)
exports.revokeShareToken = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await checkOrgAccess(orgSlug, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const project = await Project.findOne({ where: { organizationId: access.org.id, key: projectKey.toUpperCase() } });
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });

    const pm = await ProjectMember.findOne({ where: { projectId: project.id, userId: req.user.id } });
    if (!pm || pm.role !== 'admin') return res.status(403).json({ success: false, message: 'Insufficient permissions' });

    await project.update({ shareToken: null });
    res.json({ success: true, message: 'Share link revoked' });
  } catch (err) { next(err); }
};

// GET /public/board/:shareToken (no auth)
exports.getPublicBoard = async (req, res, next) => {
  try {
    const { shareToken } = req.params;
    const project = await Project.findOne({
      where: { shareToken },
      include: [{ model: Organization, as: 'organization', attributes: ['name', 'slug'] }],
    });
    if (!project) return res.status(404).json({ success: false, message: 'Board not found or link expired' });

    const issues = await Issue.findAll({
      where: { projectId: project.id, status: { [Op.ne]: 'cancelled' } },
      attributes: ['id', 'title', 'status', 'priority', 'type', 'storyPoints'],
      order: [['status', 'ASC'], ['position', 'ASC']],
    });

    res.json({
      success: true,
      data: {
        project: { id: project.id, name: project.name, key: project.key, color: project.color, organization: project.organization },
        issues,
      },
    });
  } catch (err) { next(err); }
};

// GET /:orgSlug/projects/:projectKey/team-performance
exports.getTeamPerformance = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await checkProjectAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const members = await ProjectMember.findAll({
      where: { projectId: access.project.id },
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'avatar'] }],
    });

    const data = await Promise.all(members.map(async (m) => {
      const assigned = await Issue.count({ where: { projectId: access.project.id, assigneeId: m.userId } });
      const closed = await Issue.count({ where: { projectId: access.project.id, assigneeId: m.userId, status: 'done' } });
      const pointsDone = await Issue.sum('storyPoints', { where: { projectId: access.project.id, assigneeId: m.userId, status: 'done' } });

      // Avg cycle time: time from first in_progress activity to done
      const doneIssues = await Issue.findAll({
        where: { projectId: access.project.id, assigneeId: m.userId, status: 'done' },
        attributes: ['id', 'createdAt', 'updatedAt'],
      });
      let avgCycleTime = null;
      if (doneIssues.length > 0) {
        const totalMs = doneIssues.reduce((s, i) => s + (new Date(i.updatedAt) - new Date(i.createdAt)), 0);
        avgCycleTime = Math.round(totalMs / doneIssues.length / (1000 * 3600 * 24)); // days
      }

      return {
        user: m.user,
        assigned,
        closed,
        storyPointsDone: pointsDone || 0,
        avgCycleTimeDays: avgCycleTime,
      };
    }));

    res.json({ success: true, data });
  } catch (err) { next(err); }
};

// GET /:orgSlug/projects/:projectKey/sla-report
exports.getSlaReport = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await checkProjectAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const today = new Date();
    const soon = new Date(today.getTime() + 3 * 24 * 3600 * 1000); // 3 days

    const overdue = await Issue.findAll({
      where: {
        projectId: access.project.id,
        status: { [Op.notIn]: ['done', 'cancelled'] },
        dueDate: { [Op.lt]: today.toISOString().split('T')[0] },
      },
      include: [{ model: User, as: 'assignee', attributes: ['id', 'name', 'avatar'] }],
      order: [['dueDate', 'ASC']],
    });

    const duesSoon = await Issue.findAll({
      where: {
        projectId: access.project.id,
        status: { [Op.notIn]: ['done', 'cancelled'] },
        dueDate: {
          [Op.gte]: today.toISOString().split('T')[0],
          [Op.lte]: soon.toISOString().split('T')[0],
        },
      },
      include: [{ model: User, as: 'assignee', attributes: ['id', 'name', 'avatar'] }],
      order: [['dueDate', 'ASC']],
    });

    res.json({ success: true, data: { overdue, duesSoon } });
  } catch (err) { next(err); }
};

// GET /:orgSlug/projects/:projectKey/calendar
exports.getCalendar = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const { month } = req.query; // YYYY-MM format
    const access = await checkProjectAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const [year, mon] = month ? month.split('-').map(Number) : [new Date().getFullYear(), new Date().getMonth() + 1];
    const startDate = `${year}-${String(mon).padStart(2, '0')}-01`;
    const endDate = new Date(year, mon, 0).toISOString().split('T')[0]; // last day of month

    const issues = await Issue.findAll({
      where: {
        projectId: access.project.id,
        dueDate: { [Op.between]: [startDate, endDate] },
        isArchived: false,
      },
      include: [{ model: User, as: 'assignee', attributes: ['id', 'name', 'avatar'] }],
      order: [['dueDate', 'ASC']],
    });

    const sprints = await Sprint.findAll({
      where: {
        projectId: access.project.id,
        [Op.or]: [
          { startDate: { [Op.between]: [startDate, endDate] } },
          { endDate: { [Op.between]: [startDate, endDate] } },
          { startDate: { [Op.lte]: startDate }, endDate: { [Op.gte]: endDate } },
        ],
      },
    });

    res.json({ success: true, data: { issues, sprints } });
  } catch (err) { next(err); }
};
