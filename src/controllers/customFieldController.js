const { CustomField, CustomFieldValue, Project } = require('../models');

exports.getFields = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const project = await Project.findOne({ where: { key: projectKey.toUpperCase() } });
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });
    const fields = await CustomField.findAll({ where: { projectId: project.id }, order: [['position', 'ASC']] });
    res.json({ success: true, data: fields });
  } catch (err) { next(err); }
};

exports.createField = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const project = await Project.findOne({ where: { key: projectKey.toUpperCase() } });
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });
    const { name, fieldType, options, required, position } = req.body;
    const maxPos = await CustomField.max('position', { where: { projectId: project.id } }) || 0;
    const field = await CustomField.create({
      projectId: project.id, name, fieldType: fieldType || 'text',
      options: options || [], required: required || false, position: position ?? maxPos + 1,
    });
    res.status(201).json({ success: true, data: field });
  } catch (err) { next(err); }
};

exports.updateField = async (req, res, next) => {
  try {
    const field = await CustomField.findByPk(req.params.fieldId);
    if (!field) return res.status(404).json({ success: false, message: 'Field not found' });
    const { name, options, required, position } = req.body;
    await field.update({ name, options, required, position });
    res.json({ success: true, data: field });
  } catch (err) { next(err); }
};

exports.deleteField = async (req, res, next) => {
  try {
    const field = await CustomField.findByPk(req.params.fieldId);
    if (!field) return res.status(404).json({ success: false, message: 'Field not found' });
    await CustomFieldValue.destroy({ where: { fieldId: field.id } });
    await field.destroy();
    res.json({ success: true, message: 'Field deleted' });
  } catch (err) { next(err); }
};

exports.setFieldValue = async (req, res, next) => {
  try {
    const { issueId, fieldId } = req.params;
    const { value } = req.body;
    const [record] = await CustomFieldValue.upsert({ issueId, fieldId, value });
    res.json({ success: true, data: record });
  } catch (err) { next(err); }
};

exports.getFieldValues = async (req, res, next) => {
  try {
    const { issueId } = req.params;
    const values = await CustomFieldValue.findAll({
      where: { issueId },
      include: [{ model: CustomField, as: 'field' }],
    });
    res.json({ success: true, data: values });
  } catch (err) { next(err); }
};
