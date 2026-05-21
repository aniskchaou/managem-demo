const { User, Issue, Project, Activity, Label } = require('../models');
const { Op } = require('sequelize');

exports.getUsers = async (req, res, next) => {
  try {
    const { search, limit = 20 } = req.query;
    const where = {};
    if (search) {
      where[Op.or] = [
        { name: { [Op.iLike]: `%${search}%` } },
        { email: { [Op.iLike]: `%${search}%` } },
        { username: { [Op.iLike]: `%${search}%` } },
      ];
    }
    const users = await User.findAll({ where, limit: parseInt(limit), attributes: ['id', 'name', 'email', 'avatar', 'username'] });
    res.json({ success: true, data: users });
  } catch (err) {
    next(err);
  }
};

exports.getUserProfile = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const user = await User.findByPk(userId, { attributes: { exclude: ['password'] } });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    res.json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
};

exports.getMyIssues = async (req, res, next) => {
  try {
    const { status, limit = 20 } = req.query;
    const where = { assigneeId: req.user.id, isArchived: false };
    if (status) {
      const statuses = status.split(',').flatMap((value) => {
        const normalized = value.trim();
        return normalized === 'active' ? ['todo', 'in_progress', 'in_review'] : [normalized];
      });
      where.status = { [Op.in]: [...new Set(statuses)] };
    }

    const issues = await Issue.findAll({
      where,
      include: [{ model: Project, as: 'project', attributes: ['id', 'name', 'key', 'color'] }],
      order: [['updatedAt', 'DESC']],
      limit: parseInt(limit),
    });

    res.json({ success: true, data: issues });
  } catch (err) {
    next(err);
  }
};

exports.getDashboard = async (req, res, next) => {
  try {
    const completedSince = new Date();
    completedSince.setDate(completedSince.getDate() - 30);

    const [assigned, recent, activities, inProgress, completedThisMonth, overdue] = await Promise.all([
      Issue.count({ where: { assigneeId: req.user.id, status: { [Op.notIn]: ['done', 'cancelled'] } } }),
      Issue.findAll({
        where: { assigneeId: req.user.id, isArchived: false },
        include: [{ model: Project, as: 'project', attributes: ['id', 'name', 'key', 'color'] }],
        order: [['updatedAt', 'DESC']],
        limit: 10,
      }),
      Activity.findAll({
        where: { userId: req.user.id },
        include: [
          { model: User, as: 'user', attributes: ['id', 'name', 'avatar'] },
          { model: Issue, as: 'issue', attributes: ['id', 'title', 'issueKey'], include: [{ model: Project, as: 'project', attributes: ['key', 'color'] }] },
        ],
        order: [['createdAt', 'DESC']],
        limit: 10,
      }),
      Issue.count({ where: { assigneeId: req.user.id, status: 'in_progress', isArchived: false } }),
      Issue.count({ where: { assigneeId: req.user.id, status: 'done', isArchived: false, updatedAt: { [Op.gte]: completedSince } } }),
      Issue.count({ where: { assigneeId: req.user.id, isArchived: false, dueDate: { [Op.lt]: new Date() }, status: { [Op.notIn]: ['done', 'cancelled'] } } }),
    ]);

    res.json({
      success: true,
      data: {
        stats: {
          assignedToMe: assigned,
          inProgress,
          completedThisMonth,
          overdue,
        },
        recentIssues: recent,
        recentActivity: activities,
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.getLabels = async (req, res, next) => {
  try {
    const { projectId } = req.params;
    const labels = await Label.findAll({ where: { projectId }, order: [['name', 'ASC']] });
    res.json({ success: true, data: labels });
  } catch (err) {
    next(err);
  }
};

exports.createLabel = async (req, res, next) => {
  try {
    const { projectId } = req.params;
    const { name, color, description } = req.body;
    const label = await Label.create({ projectId, name, color: color || '#0052CC', description });
    res.status(201).json({ success: true, data: label });
  } catch (err) {
    next(err);
  }
};

exports.deleteLabel = async (req, res, next) => {
  try {
    const { labelId } = req.params;
    await Label.destroy({ where: { id: labelId } });
    res.json({ success: true, message: 'Label deleted' });
  } catch (err) {
    next(err);
  }
};
