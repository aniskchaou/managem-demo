const { Issue, Project, Sprint, Epic, User, Label, IssueLabel, Activity, Notification, Watcher, Comment, Attachment, ProjectMember, Organization, OrganizationMember, BoardConfig, sequelize } = require('../models');
const { Op } = require('sequelize');
const { executeRules } = require('../utils/automationEngine');
const { notifyOnIssueCreate, notifyOnIssueUpdate } = require('../utils/thirdPartyNotifier');

const getProjectAndCheckAccess = async (orgSlug, projectKey, userId) => {
  const org = await Organization.findOne({ where: { slug: orgSlug } });
  if (!org) return null;
  const orgMember = await OrganizationMember.findOne({ where: { organizationId: org.id, userId } });
  if (!orgMember) return null;
  const project = await Project.findOne({ where: { organizationId: org.id, key: projectKey.toUpperCase() } });
  if (!project) return null;
  return { org, project, orgMember };
};

const createActivity = async (issueId, userId, type, field, oldValue, newValue, t) => {
  return Activity.create({ issueId, userId, type, field, oldValue, newValue }, { transaction: t });
};

const notifyWatchers = async (issue, actorId, type, title, message, io) => {
  const watchers = await Watcher.findAll({ where: { issueId: issue.id } });
  for (const watcher of watchers) {
    if (watcher.userId === actorId) continue;
    const notif = await Notification.create({
      userId: watcher.userId,
      actorId,
      issueId: issue.id,
      type,
      title,
      message,
      link: `/issues/${issue.id}`,
    });
    if (io) {
      io.to(`user:${watcher.userId}`).emit('notification', notif);
    }
  }
};

const ISSUE_INCLUDE = [
  { model: User, as: 'reporter', attributes: ['id', 'name', 'avatar', 'email'] },
  { model: User, as: 'assignee', attributes: ['id', 'name', 'avatar', 'email'] },
  { model: Epic, as: 'epic', attributes: ['id', 'name', 'color'] },
  { model: Sprint, as: 'sprint', attributes: ['id', 'name', 'status'] },
  { model: Label, as: 'labels', attributes: ['id', 'name', 'color'], through: { attributes: [] } },
  { model: Issue, as: 'subtasks', attributes: ['id', 'title', 'status', 'type', 'assigneeId', 'priority'], include: [{ model: User, as: 'assignee', attributes: ['id', 'name', 'avatar'] }] },
  { model: User, as: 'watchers', attributes: ['id', 'name', 'avatar'], through: { attributes: [] } },
];

exports.getIssues = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await getProjectAndCheckAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const { sprintId, epicId, assigneeId, status, priority, type, search, page = 1, limit = 50, unassigned } = req.query;

    const where = { projectId: access.project.id, isArchived: false };
    if (sprintId === 'backlog') { where.sprintId = null; } else if (sprintId) { where.sprintId = sprintId; }
    if (epicId) where.epicId = epicId;
    if (assigneeId) where.assigneeId = assigneeId;
    if (unassigned === 'true') where.assigneeId = null;
    if (status) where.status = { [Op.in]: status.split(',') };
    if (priority) where.priority = { [Op.in]: priority.split(',') };
    if (type) where.type = { [Op.in]: type.split(',') };
    if (search) where.title = { [Op.iLike]: `%${search}%` };

    const { count, rows } = await Issue.findAndCountAll({
      where,
      include: [
        { model: User, as: 'reporter', attributes: ['id', 'name', 'avatar'] },
        { model: User, as: 'assignee', attributes: ['id', 'name', 'avatar'] },
        { model: Label, as: 'labels', attributes: ['id', 'name', 'color'], through: { attributes: [] } },
        { model: Sprint, as: 'sprint', attributes: ['id', 'name'] },
        { model: Epic, as: 'epic', attributes: ['id', 'name', 'color'] },
      ],
      order: [['position', 'ASC'], ['createdAt', 'DESC']],
      limit: parseInt(limit),
      offset: (parseInt(page) - 1) * parseInt(limit),
    });

    res.json({ success: true, data: rows, total: count, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) {
    next(err);
  }
};

exports.getIssue = async (req, res, next) => {
  try {
    const { issueId } = req.params;

    const issue = await Issue.findByPk(issueId, {
      include: [
        ...ISSUE_INCLUDE,
        {
          model: Comment,
          as: 'comments',
          where: { parentId: null },
          required: false,
          include: [
            { model: User, as: 'author', attributes: ['id', 'name', 'avatar'] },
            { model: Comment, as: 'replies', include: [{ model: User, as: 'author', attributes: ['id', 'name', 'avatar'] }] },
          ],
          order: [['createdAt', 'ASC']],
        },
        { model: Attachment, as: 'attachments', include: [{ model: User, as: 'uploader', attributes: ['id', 'name', 'avatar'] }] },
        {
          model: Activity,
          as: 'activities',
          include: [{ model: User, as: 'user', attributes: ['id', 'name', 'avatar'] }],
          order: [['createdAt', 'ASC']],
        },
        { model: Issue, as: 'parent', attributes: ['id', 'title', 'type', 'issueKey'] },
        { model: Project, as: 'project', attributes: ['id', 'name', 'key', 'color'] },
      ],
    });

    if (!issue) return res.status(404).json({ success: false, message: 'Issue not found' });

    res.json({ success: true, data: issue });
  } catch (err) {
    next(err);
  }
};

exports.createIssue = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await getProjectAndCheckAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const { title, description, type, status, priority, assigneeId, sprintId, epicId, parentId, storyPoints, dueDate, labelIds } = req.body;

    const issueCount = await Issue.count({ where: { projectId: access.project.id } });
    const issueKey = `${access.project.key}-${issueCount + 1}`;

    const maxPosition = await Issue.max('position', { where: { projectId: access.project.id } }) || 0;

    const t = await sequelize.transaction();
    try {
      const issue = await Issue.create({
        projectId: access.project.id,
        title,
        description,
        type: type || 'task',
        status: status || 'todo',
        priority: priority || 'medium',
        assigneeId: assigneeId || null,
        sprintId: sprintId || null,
        epicId: epicId || null,
        parentId: parentId || null,
        reporterId: req.user.id,
        storyPoints: storyPoints || null,
        dueDate: dueDate || null,
        position: maxPosition + 1000,
        issueKey,
      }, { transaction: t });

      if (labelIds && labelIds.length > 0) {
        await Promise.all(labelIds.map(lid => IssueLabel.create({ issueId: issue.id, labelId: lid }, { transaction: t })));
      }

      await createActivity(issue.id, req.user.id, 'created', null, null, null, t);

      // Auto-watch
      await Watcher.create({ issueId: issue.id, userId: req.user.id }, { transaction: t });

      await t.commit();

      // Notify assignee
      if (assigneeId && assigneeId !== req.user.id) {
        const notif = await Notification.create({
          userId: assigneeId,
          actorId: req.user.id,
          issueId: issue.id,
          type: 'issue_assigned',
          title: 'You have been assigned an issue',
          message: `${req.user.name} assigned you to "${title}"`,
          link: `/issues/${issue.id}`,
        });
        if (req.io) req.io.to(`user:${assigneeId}`).emit('notification', notif);
      }

      const fullIssue = await Issue.findByPk(issue.id, { include: ISSUE_INCLUDE });

      if (req.io) req.io.to(`project:${access.project.id}`).emit('issue:created', fullIssue);

      // Fire third-party notifications asynchronously (never block the response)
      notifyOnIssueCreate(access.org.id, fullIssue, req.user.name).catch(() => {});

      res.status(201).json({ success: true, message: 'Issue created', data: fullIssue });
    } catch (err) {
      await t.rollback();
      throw err;
    }
  } catch (err) {
    next(err);
  }
};

exports.updateIssue = async (req, res, next) => {
  try {
    const { issueId } = req.params;
    const issue = await Issue.findByPk(issueId);
    if (!issue) return res.status(404).json({ success: false, message: 'Issue not found' });

    const t = await sequelize.transaction();
    try {
      const updates = {};
      const activitiesToCreate = [];

      const trackableFields = [
        ['title', 'title_updated'],
        ['description', 'description_updated'],
        ['status', 'status_changed'],
        ['priority', 'priority_changed'],
        ['assigneeId', 'assigned'],
        ['sprintId', 'sprint_changed'],
        ['epicId', 'epic_changed'],
        ['storyPoints', 'story_points_updated'],
        ['dueDate', 'due_date_set'],
        ['milestoneId', 'updated'],
        ['releaseId', 'updated'],
        ['reviewStatus', 'updated'],
        ['reviewerId', 'updated'],
      ];

      for (const [field, actType] of trackableFields) {
        if (req.body[field] !== undefined && req.body[field] !== issue[field]) {
          activitiesToCreate.push({ type: actType, field, oldValue: String(issue[field] || ''), newValue: String(req.body[field] || '') });
          updates[field] = req.body[field];
        }
      }

      await issue.update(updates, { transaction: t });

      // --- WIP limit check: if status changed, enforce board WIP limit ---
      if (updates.status && updates.status !== issue.status) {
        const boardConfig = await BoardConfig.findOne({ where: { projectId: issue.projectId } });
        if (boardConfig?.wipLimits) {
          const limit = boardConfig.wipLimits[updates.status];
          if (limit && limit > 0) {
            const count = await Issue.count({
              where: { projectId: issue.projectId, status: updates.status, id: { [Op.ne]: issue.id } },
              transaction: t,
            });
            if (count >= limit) {
              await t.rollback();
              return res.status(422).json({
                success: false,
                message: `WIP limit reached: column "${updates.status}" already has ${count}/${limit} issues`,
              });
            }
          }
        }
      }

      for (const act of activitiesToCreate) {
        await createActivity(issue.id, req.user.id, act.type, act.field, act.oldValue, act.newValue, t);
      }

      // Handle labels
      if (req.body.labelIds !== undefined) {
        await IssueLabel.destroy({ where: { issueId: issue.id }, transaction: t });
        if (req.body.labelIds.length > 0) {
          await Promise.all(req.body.labelIds.map(lid => IssueLabel.create({ issueId: issue.id, labelId: lid }, { transaction: t })));
        }
      }

      await t.commit();

      const updatedIssue = await Issue.findByPk(issue.id, { include: ISSUE_INCLUDE });

      if (req.io) req.io.to(`project:${issue.projectId}`).emit('issue:updated', updatedIssue);

      // Notify watchers on status change
      if (updates.status) {
        await notifyWatchers(issue, req.user.id, 'issue_status_changed', 'Issue status changed', `"${issue.title}" moved to ${updates.status}`, req.io);
      }

      // Notify new assignee
      if (updates.assigneeId && updates.assigneeId !== req.user.id) {
        const notif = await Notification.create({
          userId: updates.assigneeId,
          actorId: req.user.id,
          issueId: issue.id,
          type: 'issue_assigned',
          title: 'You have been assigned an issue',
          message: `${req.user.name} assigned you to "${issue.title}"`,
          link: `/issues/${issue.id}`,
        });
        if (req.io) req.io.to(`user:${updates.assigneeId}`).emit('notification', notif);
      }

      // Run automation rules
      if (updates.status) {
        executeRules(issue.projectId, 'issue_status_changed', {
          issue: updatedIssue,
          oldStatus: issue.status,
          newStatus: updates.status,
          actorId: req.user.id,
        }, req.io).catch(() => {});
      }

      // Fire third-party notifications asynchronously
      if (activitiesToCreate.length > 0) {
        const project = await Project.findByPk(issue.projectId, { attributes: ['organizationId'] });
        if (project) {
          notifyOnIssueUpdate(
            project.organizationId,
            updatedIssue,
            req.user.name,
            activitiesToCreate.map((a) => a.field),
          ).catch(() => {});
        }
      }

      res.json({ success: true, message: 'Issue updated', data: updatedIssue });
    } catch (err) {
      await t.rollback();
      throw err;
    }
  } catch (err) {
    next(err);
  }
};

exports.deleteIssue = async (req, res, next) => {
  try {
    const { issueId } = req.params;
    const issue = await Issue.findByPk(issueId);
    if (!issue) return res.status(404).json({ success: false, message: 'Issue not found' });

    const pm = await ProjectMember.findOne({ where: { projectId: issue.projectId, userId: req.user.id } });
    if (!pm) return res.status(403).json({ success: false, message: 'Access denied' });

    await issue.destroy();
    if (req.io) req.io.to(`project:${issue.projectId}`).emit('issue:deleted', { id: issueId });
    res.json({ success: true, message: 'Issue deleted' });
  } catch (err) {
    next(err);
  }
};

exports.reorderIssues = async (req, res, next) => {
  try {
    const { issues } = req.body; // [{ id, position, sprintId?, status? }]
    if (!Array.isArray(issues)) return res.status(400).json({ success: false, message: 'issues array required' });

    await sequelize.transaction(async (t) => {
      for (const { id, position, sprintId, status } of issues) {
        const update = { position };
        if (sprintId !== undefined) update.sprintId = sprintId;
        if (status !== undefined) update.status = status;
        await Issue.update(update, { where: { id }, transaction: t });
      }
    });

    res.json({ success: true, message: 'Issues reordered' });
  } catch (err) {
    next(err);
  }
};

exports.watchIssue = async (req, res, next) => {
  try {
    const { issueId } = req.params;
    const existing = await Watcher.findOne({ where: { issueId, userId: req.user.id } });
    if (existing) {
      await existing.destroy();
      return res.json({ success: true, watching: false });
    }
    await Watcher.create({ issueId, userId: req.user.id });
    res.json({ success: true, watching: true });
  } catch (err) {
    next(err);
  }
};

exports.searchIssues = async (req, res, next) => {
  try {
    const { q, projectId, limit = 10 } = req.query;
    if (!q) return res.json({ success: true, data: [] });

    const where = { title: { [Op.iLike]: `%${q}%` }, isArchived: false };
    if (projectId) where.projectId = projectId;

    const issues = await Issue.findAll({
      where,
      include: [
        { model: User, as: 'assignee', attributes: ['id', 'name', 'avatar'] },
        { model: Project, as: 'project', attributes: ['id', 'name', 'key'] },
      ],
      limit: parseInt(limit),
      order: [['updatedAt', 'DESC']],
    });

    res.json({ success: true, data: issues });
  } catch (err) {
    next(err);
  }
};

exports.splitIssue = async (req, res, next) => {
  try {
    const { issueId } = req.params;
    const { titles } = req.body; // array of new issue titles to split into

    if (!titles || !Array.isArray(titles) || titles.length === 0) {
      return res.status(400).json({ success: false, message: 'titles array required' });
    }

    const parent = await Issue.findByPk(issueId);
    if (!parent) return res.status(404).json({ success: false, message: 'Issue not found' });

    const pm = await ProjectMember.findOne({ where: { projectId: parent.projectId, userId: req.user.id } });
    if (!pm) return res.status(403).json({ success: false, message: 'Access denied' });

    // Generate issue keys for new issues
    const project = await Project.findByPk(parent.projectId);
    const existingCount = await Issue.count({ where: { projectId: parent.projectId } });

    const newIssues = await Promise.all(titles.map(async (title, idx) => {
      const key = `${project.key}-${existingCount + idx + 1}`;
      return Issue.create({
        projectId: parent.projectId,
        sprintId: parent.sprintId,
        epicId: parent.epicId,
        milestoneId: parent.milestoneId,
        releaseId: parent.releaseId,
        parentId: parent.id,
        reporterId: req.user.id,
        assigneeId: parent.assigneeId,
        title: title.trim(),
        description: null,
        type: parent.type === 'epic' ? 'story' : parent.type,
        status: 'todo',
        priority: parent.priority,
        issueKey: key,
        position: parent.position + idx + 1,
      });
    }));

    res.status(201).json({ success: true, message: `Issue split into ${newIssues.length} issues`, data: newIssues });
  } catch (err) {
    next(err);
  }
};
