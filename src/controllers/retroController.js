const { Retrospective, RetroItem, Project, User, OrganizationMember, Organization } = require('../models');

const getProjectAccess = async (orgSlug, projectKey, userId) => {
  const org = await Organization.findOne({ where: { slug: orgSlug } });
  if (!org) return null;
  const member = await OrganizationMember.findOne({ where: { organizationId: org.id, userId, isSuspended: false } });
  if (!member) return null;
  const project = await Project.findOne({ where: { organizationId: org.id, key: projectKey.toUpperCase() } });
  if (!project) return null;
  return { org, project };
};

exports.getRetros = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await getProjectAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const retros = await Retrospective.findAll({
      where: { projectId: access.project.id },
      include: [
        { model: User, as: 'createdBy', attributes: ['id', 'name', 'avatar'] },
        {
          model: RetroItem, as: 'items',
          include: [{ model: User, as: 'author', attributes: ['id', 'name', 'avatar'] }],
        },
      ],
      order: [['createdAt', 'DESC']],
    });

    res.json({ success: true, data: retros });
  } catch (err) { next(err); }
};

exports.createRetro = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const { title, sprintId } = req.body;
    const access = await getProjectAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const retro = await Retrospective.create({
      projectId: access.project.id,
      sprintId: sprintId || null,
      title,
      createdById: req.user.id,
    });

    const full = await Retrospective.findByPk(retro.id, {
      include: [
        { model: User, as: 'createdBy', attributes: ['id', 'name', 'avatar'] },
        { model: RetroItem, as: 'items' },
      ],
    });

    res.status(201).json({ success: true, message: 'Retrospective created', data: full });
  } catch (err) { next(err); }
};

exports.updateRetro = async (req, res, next) => {
  try {
    const { retroId } = req.params;
    const retro = await Retrospective.findByPk(retroId);
    if (!retro) return res.status(404).json({ success: false, message: 'Not found' });
    await retro.update(req.body);
    res.json({ success: true, data: retro });
  } catch (err) { next(err); }
};

exports.deleteRetro = async (req, res, next) => {
  try {
    const { retroId } = req.params;
    const retro = await Retrospective.findByPk(retroId);
    if (!retro) return res.status(404).json({ success: false, message: 'Not found' });
    await retro.destroy();
    res.json({ success: true, message: 'Deleted' });
  } catch (err) { next(err); }
};

// Retro Items
exports.addRetroItem = async (req, res, next) => {
  try {
    const { retroId } = req.params;
    const { category, content } = req.body;
    const retro = await Retrospective.findByPk(retroId);
    if (!retro) return res.status(404).json({ success: false, message: 'Retro not found' });

    const item = await RetroItem.create({ retroId, category, content, authorId: req.user.id });
    const full = await RetroItem.findByPk(item.id, {
      include: [{ model: User, as: 'author', attributes: ['id', 'name', 'avatar'] }],
    });
    res.status(201).json({ success: true, data: full });
  } catch (err) { next(err); }
};

exports.updateRetroItem = async (req, res, next) => {
  try {
    const { itemId } = req.params;
    const item = await RetroItem.findByPk(itemId);
    if (!item) return res.status(404).json({ success: false, message: 'Not found' });
    if (item.authorId !== req.user.id) return res.status(403).json({ success: false, message: 'Access denied' });
    await item.update(req.body);
    res.json({ success: true, data: item });
  } catch (err) { next(err); }
};

exports.deleteRetroItem = async (req, res, next) => {
  try {
    const { itemId } = req.params;
    const item = await RetroItem.findByPk(itemId);
    if (!item) return res.status(404).json({ success: false, message: 'Not found' });
    if (item.authorId !== req.user.id) return res.status(403).json({ success: false, message: 'Access denied' });
    await item.destroy();
    res.json({ success: true, message: 'Deleted' });
  } catch (err) { next(err); }
};

exports.voteRetroItem = async (req, res, next) => {
  try {
    const { itemId } = req.params;
    const item = await RetroItem.findByPk(itemId);
    if (!item) return res.status(404).json({ success: false, message: 'Not found' });
    await item.update({ votes: item.votes + 1 });
    res.json({ success: true, data: item });
  } catch (err) { next(err); }
};
