const { Organization, Project, Issue, User, Activity, TimeLog, Sprint, OrganizationMember } = require('../models');
const { Op, fn, col, literal, QueryTypes } = require('sequelize');
const sequelize = require('../config/database');

async function resolveOrg(orgSlug) {
  const org = await Organization.findOne({ where: { slug: orgSlug } });
  if (!org) throw { status: 404, message: 'Organization not found' };
  return org;
}

// GET /:orgSlug/analytics/cross-project
// Returns aggregated metrics across all projects in the org
exports.getCrossProjectAnalytics = async (req, res) => {
  try {
    const org = await resolveOrg(req.params.orgSlug);
    const projects = await Project.findAll({ where: { organizationId: org.id }, attributes: ['id', 'name', 'key', 'color'] });
    const projectIds = projects.map(p => p.id);
    if (projectIds.length === 0) return res.json({ success: true, data: [] });

    const stats = await Promise.all(projects.map(async (project) => {
      const [total, open, inProgress, done, overdue] = await Promise.all([
        Issue.count({ where: { projectId: project.id } }),
        Issue.count({ where: { projectId: project.id, status: { [Op.in]: ['todo', 'in_review'] } } }),
        Issue.count({ where: { projectId: project.id, status: 'in_progress' } }),
        Issue.count({ where: { projectId: project.id, status: 'done' } }),
        Issue.count({
          where: {
            projectId: project.id,
            dueDate: { [Op.lt]: new Date() },
            status: { [Op.notIn]: ['done', 'cancelled'] },
          },
        }),
      ]);

      const timeLogs = await TimeLog.findAll({
        where: { '$issue.projectId$': project.id },
        include: [{ model: Issue, as: 'issue', attributes: ['projectId'] }],
        attributes: ['minutes'],
      });
      const totalHours = timeLogs.reduce((sum, l) => sum + (l.minutes || 0), 0) / 60;

      return {
        projectId: project.id,
        name: project.name,
        key: project.key,
        color: project.color,
        total,
        open,
        inProgress,
        done,
        overdue,
        totalHours: Math.round(totalHours * 10) / 10,
        completionRate: total > 0 ? Math.round((done / total) * 100) : 0,
      };
    }));

    return res.json({ success: true, data: stats });
  } catch (e) {
    return res.status(e.status || 500).json({ success: false, message: e.message });
  }
};

// GET /:orgSlug/analytics/team-heatmap?weeks=12
// Returns activity count per user per day for heatmap visualization
exports.getTeamHeatmap = async (req, res) => {
  try {
    const org = await resolveOrg(req.params.orgSlug);
    const weeks = Math.min(parseInt(req.query.weeks) || 12, 52);
    const since = new Date(Date.now() - weeks * 7 * 24 * 3600000);

    const members = await OrganizationMember.findAll({
      where: { organizationId: org.id },
      attributes: ['userId'],
    });

    const userIds = members.map(m => m.userId);
    const users = await User.findAll({
      where: { id: { [Op.in]: userIds } },
      attributes: ['id', 'name', 'avatar'],
    });
    const usersById = Object.fromEntries(users.map(u => [u.id, u]));

    // Activity counts per user per day
    const activities = await Activity.findAll({
      where: {
        userId: { [Op.in]: userIds },
        createdAt: { [Op.gte]: since },
      },
      attributes: [
        'userId',
        [fn('DATE', col('Activity.createdAt')), 'day'],
        [fn('COUNT', col('Activity.id')), 'count'],
      ],
      group: ['userId', fn('DATE', col('Activity.createdAt'))],
      raw: true,
    });

    // Build map: userId → { day → count }
    const heatmapByUser = {};
    for (const a of activities) {
      if (!heatmapByUser[a.userId]) heatmapByUser[a.userId] = {};
      heatmapByUser[a.userId][a.day] = parseInt(a.count, 10);
    }

    const result = members.map(m => ({
      user: usersById[m.userId] || null,
      heatmap: heatmapByUser[m.userId] || {},
    }));

    return res.json({ success: true, data: result });
  } catch (e) {
    return res.status(e.status || 500).json({ success: false, message: e.message });
  }
};

// GET /:orgSlug/analytics/velocity-trend
// Returns velocity trend across all projects
exports.getOrgVelocityTrend = async (req, res) => {
  try {
    const org = await resolveOrg(req.params.orgSlug);
    const projects = await Project.findAll({ where: { organizationId: org.id }, attributes: ['id', 'name', 'key', 'color'] });

    const trend = await Promise.all(projects.map(async (project) => {
      const sprints = await Sprint.findAll({
        where: { projectId: project.id, status: 'completed' },
        order: [['endDate', 'ASC']],
        limit: 8,
        attributes: ['id', 'name', 'startDate', 'endDate'],
      });

      const sprintData = await Promise.all(sprints.map(async (sprint) => {
        const done = await Issue.count({
          where: { sprintId: sprint.id, status: 'done' },
        });
        const storyPoints = await Issue.sum('storyPoints', {
          where: { sprintId: sprint.id, status: 'done' },
        });
        return { sprintName: sprint.name, done, storyPoints: storyPoints || 0 };
      }));

      return { projectId: project.id, name: project.name, key: project.key, color: project.color, sprints: sprintData };
    }));

    return res.json({ success: true, data: trend });
  } catch (e) {
    return res.status(e.status || 500).json({ success: false, message: e.message });
  }
};
