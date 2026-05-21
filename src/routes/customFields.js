const express = require('express');
const router = express.Router({ mergeParams: true });
const { authenticate } = require('../middleware/auth');
const customFieldController = require('../controllers/customFieldController');

router.use(authenticate);

// Project-level field management
router.get('/:orgSlug/projects/:projectKey/custom-fields', customFieldController.getFields);
router.post('/:orgSlug/projects/:projectKey/custom-fields', customFieldController.createField);
router.put('/:orgSlug/projects/:projectKey/custom-fields/:fieldId', customFieldController.updateField);
router.delete('/:orgSlug/projects/:projectKey/custom-fields/:fieldId', customFieldController.deleteField);

// Issue-level values
router.get('/issues/:issueId/custom-field-values', customFieldController.getFieldValues);
router.put('/issues/:issueId/custom-field-values/:fieldId', customFieldController.setFieldValue);

module.exports = router;
