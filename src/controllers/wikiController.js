const { WikiPage, Project, User, WikiRevision, sequelize } = require('../models');
const { Op } = require('sequelize');
const slugify = require('../utils/slugify');

exports.getPages = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const project = await Project.findOne({ where: { key: projectKey.toUpperCase() } });
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });

    const pages = await WikiPage.findAll({
      where: { projectId: project.id },
      include: [
        { model: User, as: 'author', attributes: ['id', 'name', 'avatar'] },
        { model: User, as: 'lastEditor', attributes: ['id', 'name', 'avatar'], required: false },
      ],
      order: [['parentId', 'ASC NULLS FIRST'], ['position', 'ASC'], ['title', 'ASC']],
    });
    res.json({ success: true, data: pages });
  } catch (err) { next(err); }
};

exports.getPage = async (req, res, next) => {
  try {
    const page = await WikiPage.findByPk(req.params.pageId, {
      include: [
        { model: User, as: 'author', attributes: ['id', 'name', 'avatar'] },
        { model: User, as: 'lastEditor', attributes: ['id', 'name', 'avatar'], required: false },
        { model: WikiPage, as: 'children', include: [{ model: User, as: 'author', attributes: ['id', 'name'] }] },
      ],
    });
    if (!page) return res.status(404).json({ success: false, message: 'Page not found' });
    res.json({ success: true, data: page });
  } catch (err) { next(err); }
};

exports.createPage = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const project = await Project.findOne({ where: { key: projectKey.toUpperCase() } });
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });

    const { title, content, parentId } = req.body;
    const baseSlug = slugify(title);
    let slug = baseSlug;
    let count = 1;
    while (await WikiPage.findOne({ where: { projectId: project.id, slug } })) {
      slug = `${baseSlug}-${count++}`;
    }

    const page = await WikiPage.create({
      projectId: project.id, title, content: content || '', slug,
      parentId: parentId || null, authorId: req.user.id, lastEditorId: req.user.id,
    });
    const full = await WikiPage.findByPk(page.id, {
      include: [{ model: User, as: 'author', attributes: ['id', 'name', 'avatar'] }],
    });
    res.status(201).json({ success: true, data: full });
  } catch (err) { next(err); }
};

exports.updatePage = async (req, res, next) => {
  try {
    const page = await WikiPage.findByPk(req.params.pageId);
    if (!page) return res.status(404).json({ success: false, message: 'Page not found' });

    // Save revision before updating
    const lastRevision = await WikiRevision.findOne({ where: { pageId: page.id }, order: [['revisionNumber', 'DESC']] });
    const nextRevNum = lastRevision ? lastRevision.revisionNumber + 1 : 1;
    await WikiRevision.create({
      pageId: page.id,
      title: page.title,
      content: page.content,
      editorId: req.user.id,
      revisionNumber: nextRevNum,
    });

    const { title, content, parentId, isPublished } = req.body;
    const updates = { content, lastEditorId: req.user.id };
    if (title && title !== page.title) {
      updates.title = title;
      updates.slug = slugify(title);
    }
    if (parentId !== undefined) updates.parentId = parentId;
    if (isPublished !== undefined) updates.isPublished = isPublished;
    await page.update(updates);
    const full = await WikiPage.findByPk(page.id, {
      include: [
        { model: User, as: 'author', attributes: ['id', 'name', 'avatar'] },
        { model: User, as: 'lastEditor', attributes: ['id', 'name', 'avatar'], required: false },
      ],
    });
    res.json({ success: true, data: full });
  } catch (err) { next(err); }
};

exports.deletePage = async (req, res, next) => {
  try {
    const page = await WikiPage.findByPk(req.params.pageId);
    if (!page) return res.status(404).json({ success: false, message: 'Page not found' });
    // Reparent children
    await WikiPage.update({ parentId: page.parentId }, { where: { parentId: page.id } });
    await page.destroy();
    res.json({ success: true, message: 'Page deleted' });
  } catch (err) { next(err); }
};

exports.getRevisions = async (req, res, next) => {
  try {
    const page = await WikiPage.findByPk(req.params.pageId);
    if (!page) return res.status(404).json({ success: false, message: 'Page not found' });

    const revisions = await WikiRevision.findAll({
      where: { pageId: page.id },
      include: [{ model: User, as: 'editor', attributes: ['id', 'name', 'avatar'] }],
      order: [['revisionNumber', 'DESC']],
    });
    res.json({ success: true, data: revisions });
  } catch (err) { next(err); }
};

exports.restoreRevision = async (req, res, next) => {
  try {
    const page = await WikiPage.findByPk(req.params.pageId);
    if (!page) return res.status(404).json({ success: false, message: 'Page not found' });

    const revision = await WikiRevision.findByPk(req.params.revId);
    if (!revision || revision.pageId !== page.id) return res.status(404).json({ success: false, message: 'Revision not found' });

    // Save current as new revision before restoring
    const lastRevision = await WikiRevision.findOne({ where: { pageId: page.id }, order: [['revisionNumber', 'DESC']] });
    await WikiRevision.create({
      pageId: page.id,
      title: page.title,
      content: page.content,
      editorId: req.user.id,
      revisionNumber: (lastRevision ? lastRevision.revisionNumber : 0) + 1,
    });

    await page.update({ title: revision.title, content: revision.content, lastEditorId: req.user.id });
    res.json({ success: true, data: page });
  } catch (err) { next(err); }
};
