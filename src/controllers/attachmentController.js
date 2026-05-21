const { Attachment, Issue, User } = require('../models');
const path = require('path');
const fs = require('fs');

exports.uploadAttachment = async (req, res, next) => {
  try {
    const { issueId } = req.params;
    if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });

    const issue = await Issue.findByPk(issueId);
    if (!issue) return res.status(404).json({ success: false, message: 'Issue not found' });

    // Asset versioning: check if a file with same name already exists
    const existing = await Attachment.findAll({
      where: { issueId, originalName: req.file.originalname },
      order: [['version', 'DESC']],
    });

    let version = 1;
    let parentAttachmentId = null;
    if (existing.length > 0) {
      version = (existing[0].version || 1) + 1;
      parentAttachmentId = existing[0].parentAttachmentId || existing[0].id;
    }

    const attachment = await Attachment.create({
      issueId,
      userId: req.user.id,
      filename: req.file.filename,
      originalName: req.file.originalname,
      mimetype: req.file.mimetype,
      size: req.file.size,
      url: `/uploads/${req.file.filename}`,
      version,
      parentAttachmentId,
    });

    const full = await Attachment.findByPk(attachment.id, {
      include: [{ model: User, as: 'uploader', attributes: ['id', 'name', 'avatar'] }],
    });

    if (req.io) req.io.to(`issue:${issueId}`).emit('attachment:added', full);
    res.status(201).json({ success: true, message: 'File uploaded', data: full });
  } catch (err) {
    next(err);
  }
};

exports.deleteAttachment = async (req, res, next) => {
  try {
    const { attachmentId } = req.params;
    const attachment = await Attachment.findByPk(attachmentId);
    if (!attachment) return res.status(404).json({ success: false, message: 'Attachment not found' });
    if (attachment.userId !== req.user.id) return res.status(403).json({ success: false, message: 'Unauthorized' });

    // Remove file from disk
    const filePath = path.join(__dirname, '../../uploads', attachment.filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

    await attachment.destroy();
    res.json({ success: true, message: 'Attachment deleted' });
  } catch (err) {
    next(err);
  }
};
