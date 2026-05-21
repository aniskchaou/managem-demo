const express = require('express');
const router = express.Router({ mergeParams: true });
const auth = require('../middleware/auth');
const projectCtrl = require('../controllers/projectController');
const issueCtrl = require('../controllers/issueController');
const sprintCtrl = require('../controllers/sprintController');
const epicCtrl = require('../controllers/epicController');
const standupCtrl = require('../controllers/standupController');
const retroCtrl = require('../controllers/retroController');
const boardConfigCtrl = require('../controllers/boardConfigController');
const slaCtrl = require('../controllers/slaController');
const testCtrl = require('../controllers/testController');
const milestoneCtrl = require('../controllers/milestoneController');
const releaseCtrl = require('../controllers/releaseController');
const issueLinkCtrl = require('../controllers/issueLinkController');
const userCtrl = require('../controllers/userController');
const attachCtrl = require('../controllers/attachmentController');
const commentCtrl = require('../controllers/commentController');
const goalCtrl = require('../controllers/goalController');
const templateCtrl = require('../controllers/issueTemplateController');

// Projects
router.get('/:orgSlug/projects', auth, projectCtrl.getProjects);
router.post('/:orgSlug/projects', auth, projectCtrl.createProject);
router.get('/:orgSlug/projects/:projectKey', auth, projectCtrl.getProject);
router.put('/:orgSlug/projects/:projectKey', auth, projectCtrl.updateProject);
router.delete('/:orgSlug/projects/:projectKey', auth, projectCtrl.deleteProject);
router.post('/:orgSlug/projects/:projectKey/clone', auth, projectCtrl.cloneProject);
router.get('/:orgSlug/projects/:projectKey/stats', auth, projectCtrl.getStats);
router.get('/:orgSlug/projects/:projectKey/burndown', auth, projectCtrl.getBurndown);
router.get('/:orgSlug/projects/:projectKey/burnup', auth, projectCtrl.getBurnup);
router.get('/:orgSlug/projects/:projectKey/cfd', auth, projectCtrl.getCumulativeFlow);
router.get('/:orgSlug/projects/:projectKey/members', auth, projectCtrl.getProjectMembers);
router.post('/:orgSlug/projects/:projectKey/members', auth, projectCtrl.addProjectMember);

// Issues within project
router.get('/:orgSlug/projects/:projectKey/issues', auth, issueCtrl.getIssues);
router.post('/:orgSlug/projects/:projectKey/issues', auth, issueCtrl.createIssue);

// Sprints within project
router.get('/:orgSlug/projects/:projectKey/sprints', auth, sprintCtrl.getSprints);
router.post('/:orgSlug/projects/:projectKey/sprints', auth, sprintCtrl.createSprint);
router.put('/:orgSlug/projects/:projectKey/sprints/:sprintId', auth, sprintCtrl.updateSprint);
router.post('/:orgSlug/projects/:projectKey/sprints/:sprintId/start', auth, sprintCtrl.startSprint);
router.post('/:orgSlug/projects/:projectKey/sprints/:sprintId/complete', auth, sprintCtrl.completeSprint);
router.delete('/:orgSlug/projects/:projectKey/sprints/:sprintId', auth, sprintCtrl.deleteSprint);
router.get('/:orgSlug/projects/:projectKey/velocity', auth, sprintCtrl.getVelocity);

// Epics within project
router.get('/:orgSlug/projects/:projectKey/epics', auth, epicCtrl.getEpics);
router.post('/:orgSlug/projects/:projectKey/epics', auth, epicCtrl.createEpic);
router.put('/:orgSlug/projects/:projectKey/epics/:epicId', auth, epicCtrl.updateEpic);
router.delete('/:orgSlug/projects/:projectKey/epics/:epicId', auth, epicCtrl.deleteEpic);

// Milestones within project
router.get('/:orgSlug/projects/:projectKey/milestones', auth, milestoneCtrl.getMilestones);
router.post('/:orgSlug/projects/:projectKey/milestones', auth, milestoneCtrl.createMilestone);
router.put('/:orgSlug/projects/:projectKey/milestones/:milestoneId', auth, milestoneCtrl.updateMilestone);
router.delete('/:orgSlug/projects/:projectKey/milestones/:milestoneId', auth, milestoneCtrl.deleteMilestone);

// Releases within project
router.get('/:orgSlug/projects/:projectKey/releases', auth, releaseCtrl.getReleases);
router.post('/:orgSlug/projects/:projectKey/releases', auth, releaseCtrl.createRelease);
router.put('/:orgSlug/projects/:projectKey/releases/:releaseId', auth, releaseCtrl.updateRelease);
router.delete('/:orgSlug/projects/:projectKey/releases/:releaseId', auth, releaseCtrl.deleteRelease);

// Labels within project
router.get('/:orgSlug/projects/:projectKey/labels', auth, (req, res, next) => {
  req.params.projectId = req.params.projectKey; // will be resolved in controller after lookup
  next();
}, async (req, res, next) => {
  const { Organization, Project } = require('../models');
  const org = await Organization.findOne({ where: { slug: req.params.orgSlug } });
  if (!org) return res.status(404).json({ success: false, message: 'Org not found' });
  const project = await Project.findOne({ where: { organizationId: org.id, key: req.params.projectKey.toUpperCase() } });
  if (!project) return res.status(404).json({ success: false, message: 'Project not found' });
  req.params.projectId = project.id;
  next();
}, userCtrl.getLabels);

router.post('/:orgSlug/projects/:projectKey/labels', auth, async (req, res, next) => {
  const { Organization, Project } = require('../models');
  const org = await Organization.findOne({ where: { slug: req.params.orgSlug } });
  if (!org) return res.status(404).json({ success: false, message: 'Org not found' });
  const project = await Project.findOne({ where: { organizationId: org.id, key: req.params.projectKey.toUpperCase() } });
  if (!project) return res.status(404).json({ success: false, message: 'Project not found' });
  req.params.projectId = project.id;
  next();
}, userCtrl.createLabel);

router.delete('/labels/:labelId', auth, userCtrl.deleteLabel);

// Standups
router.get('/:orgSlug/projects/:projectKey/standups', auth, standupCtrl.getStandups);
router.post('/:orgSlug/projects/:projectKey/standups', auth, standupCtrl.createOrUpdateStandup);
router.delete('/:orgSlug/projects/:projectKey/standups/:standupId', auth, standupCtrl.deleteStandup);

// Retrospectives
router.get('/:orgSlug/projects/:projectKey/retros', auth, retroCtrl.getRetros);
router.post('/:orgSlug/projects/:projectKey/retros', auth, retroCtrl.createRetro);
router.put('/:orgSlug/projects/:projectKey/retros/:retroId', auth, retroCtrl.updateRetro);
router.delete('/:orgSlug/projects/:projectKey/retros/:retroId', auth, retroCtrl.deleteRetro);
router.post('/:orgSlug/projects/:projectKey/retros/:retroId/items', auth, retroCtrl.addRetroItem);
router.put('/:orgSlug/projects/:projectKey/retros/:retroId/items/:itemId', auth, retroCtrl.updateRetroItem);
router.delete('/:orgSlug/projects/:projectKey/retros/:retroId/items/:itemId', auth, retroCtrl.deleteRetroItem);
router.post('/:orgSlug/projects/:projectKey/retros/:retroId/items/:itemId/vote', auth, retroCtrl.voteRetroItem);

// Board config
router.get('/:orgSlug/projects/:projectKey/board-config', auth, boardConfigCtrl.getConfig);
router.put('/:orgSlug/projects/:projectKey/board-config', auth, boardConfigCtrl.updateConfig);

// Advanced analytics
router.get('/:orgSlug/projects/:projectKey/cycle-lead-time', auth, projectCtrl.getCycleLeadTime);
router.get('/:orgSlug/projects/:projectKey/sprint-completion', auth, projectCtrl.getSprintCompletionRate);
router.get('/:orgSlug/projects/:projectKey/wip-analysis', auth, projectCtrl.getWipAnalysis);
router.get('/:orgSlug/projects/:projectKey/bottlenecks', auth, projectCtrl.getBottlenecks);

// QA — Test Cases
router.get('/:orgSlug/projects/:projectKey/test-cases', auth, testCtrl.getTestCases);
router.post('/:orgSlug/projects/:projectKey/test-cases', auth, testCtrl.createTestCase);
router.put('/:orgSlug/projects/:projectKey/test-cases/:testCaseId', auth, testCtrl.updateTestCase);
router.delete('/:orgSlug/projects/:projectKey/test-cases/:testCaseId', auth, testCtrl.deleteTestCase);

// QA — Test Suites
router.get('/:orgSlug/projects/:projectKey/test-suites', auth, testCtrl.getTestSuites);
router.post('/:orgSlug/projects/:projectKey/test-suites', auth, testCtrl.createTestSuite);
router.put('/:orgSlug/projects/:projectKey/test-suites/:suiteId', auth, testCtrl.updateTestSuite);
router.delete('/:orgSlug/projects/:projectKey/test-suites/:suiteId', auth, testCtrl.deleteTestSuite);
router.post('/:orgSlug/projects/:projectKey/test-suites/:suiteId/cases', auth, testCtrl.addCaseToSuite);
router.delete('/:orgSlug/projects/:projectKey/test-suites/:suiteId/cases/:testCaseId', auth, testCtrl.removeCaseFromSuite);

// QA — Test Runs
router.get('/:orgSlug/projects/:projectKey/test-runs', auth, testCtrl.getTestRuns);
router.post('/:orgSlug/projects/:projectKey/test-runs', auth, testCtrl.createTestRun);
router.get('/:orgSlug/projects/:projectKey/test-runs/:runId', auth, testCtrl.getTestRun);
router.put('/:orgSlug/projects/:projectKey/test-runs/:runId', auth, testCtrl.updateTestRun);
router.put('/:orgSlug/projects/:projectKey/test-results/:resultId', auth, testCtrl.updateTestResult);
router.get('/:orgSlug/projects/:projectKey/qa-metrics', auth, testCtrl.getQaMetrics);

// Goals
router.get('/:orgSlug/projects/:projectKey/goals', auth, goalCtrl.getGoals);
router.post('/:orgSlug/projects/:projectKey/goals', auth, goalCtrl.createGoal);
router.put('/:orgSlug/projects/:projectKey/goals/:goalId', auth, goalCtrl.updateGoal);
router.delete('/:orgSlug/projects/:projectKey/goals/:goalId', auth, goalCtrl.deleteGoal);

// Share token
router.post('/:orgSlug/projects/:projectKey/share-token', auth, projectCtrl.generateShareToken);
router.delete('/:orgSlug/projects/:projectKey/share-token', auth, projectCtrl.revokeShareToken);

// Issue templates
router.get('/:orgSlug/projects/:projectKey/issue-templates', auth, templateCtrl.getTemplates);
router.post('/:orgSlug/projects/:projectKey/issue-templates', auth, templateCtrl.createTemplate);
router.put('/:orgSlug/projects/:projectKey/issue-templates/:templateId', auth, templateCtrl.updateTemplate);
router.delete('/:orgSlug/projects/:projectKey/issue-templates/:templateId', auth, templateCtrl.deleteTemplate);

// Analytics
router.get('/:orgSlug/projects/:projectKey/team-performance', auth, projectCtrl.getTeamPerformance);
router.get('/:orgSlug/projects/:projectKey/sla-report', auth, projectCtrl.getSlaReport);
router.get('/:orgSlug/projects/:projectKey/calendar', auth, projectCtrl.getCalendar);

// SLA Rules
router.get('/:orgSlug/projects/:projectKey/sla-rules', auth, slaCtrl.getSlaRules);
router.post('/:orgSlug/projects/:projectKey/sla-rules', auth, slaCtrl.createSlaRule);
router.put('/:orgSlug/projects/:projectKey/sla-rules/:ruleId', auth, slaCtrl.updateSlaRule);
router.delete('/:orgSlug/projects/:projectKey/sla-rules/:ruleId', auth, slaCtrl.deleteSlaRule);
router.get('/:orgSlug/projects/:projectKey/sla-status', auth, slaCtrl.getSlaStatus);

module.exports = router;
