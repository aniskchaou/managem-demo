const { SavedFilter, Project, Organization, OrganizationMember } = require('../models');

exports.getFilters = async (req, res, next) => {
  try {
    const { projectId } = req.query;
    const where = {
      [require('sequelize').Op.or]: [
        { userId: req.user.id },
        { isShared: true },
      ],
    };
    if (projectId) where.projectId = projectId;

    const filters = await SavedFilter.findAll({ where, order: [['createdAt', 'DESC']] });
    res.json({ success: true, data: filters });
  } catch (err) { next(err); }
};

exports.createFilter = async (req, res, next) => {
  try {
    const { name, filters, projectId, isShared } = req.body;
    const filter = await SavedFilter.create({
      userId: req.user.id,
      projectId: projectId || null,
      name,
      filters: filters || {},
      isShared: !!isShared,
    });
    res.status(201).json({ success: true, data: filter });
  } catch (err) { next(err); }
};

exports.updateFilter = async (req, res, next) => {
  try {
    const { filterId } = req.params;
    const filter = await SavedFilter.findByPk(filterId);
    if (!filter) return res.status(404).json({ success: false, message: 'Not found' });
    if (filter.userId !== req.user.id) return res.status(403).json({ success: false, message: 'Access denied' });
    await filter.update(req.body);
    res.json({ success: true, data: filter });
  } catch (err) { next(err); }
};

exports.deleteFilter = async (req, res, next) => {
  try {
    const { filterId } = req.params;
    const filter = await SavedFilter.findByPk(filterId);
    if (!filter) return res.status(404).json({ success: false, message: 'Not found' });
    if (filter.userId !== req.user.id) return res.status(403).json({ success: false, message: 'Access denied' });
    await filter.destroy();
    res.json({ success: true, message: 'Deleted' });
  } catch (err) { next(err); }
};
