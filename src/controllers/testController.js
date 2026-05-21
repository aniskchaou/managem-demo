const { TestCase, TestSuite, TestSuiteCase, TestRun, TestResult, Project, User, OrganizationMember, Organization, Issue } = require('../models');
const { Op } = require('sequelize');

const getProjectAccess = async (orgSlug, projectKey, userId) => {
  const org = await Organization.findOne({ where: { slug: orgSlug } });
  if (!org) return null;
  const member = await OrganizationMember.findOne({ where: { organizationId: org.id, userId, isSuspended: false } });
  if (!member) return null;
  const project = await Project.findOne({ where: { organizationId: org.id, key: projectKey.toUpperCase() } });
  if (!project) return null;
  return { org, project, member };
};

// ─── TEST CASES ───────────────────────────────────────────────────────────────

exports.getTestCases = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const { status, type, priority, q } = req.query;
    const access = await getProjectAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const where = { projectId: access.project.id };
    if (status) where.status = status;
    if (type) where.type = type;
    if (priority) where.priority = priority;
    if (q) where.title = { [Op.iLike]: `%${q}%` };

    const testCases = await TestCase.findAll({
      where,
      include: [{ model: User, as: 'createdBy', attributes: ['id', 'name', 'avatar'] }],
      order: [['createdAt', 'DESC']],
    });
    res.json({ success: true, data: testCases });
  } catch (err) { next(err); }
};

exports.createTestCase = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await getProjectAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const tc = await TestCase.create({ ...req.body, projectId: access.project.id, createdById: req.user.id });
    const full = await TestCase.findByPk(tc.id, { include: [{ model: User, as: 'createdBy', attributes: ['id', 'name', 'avatar'] }] });
    res.status(201).json({ success: true, data: full });
  } catch (err) { next(err); }
};

exports.updateTestCase = async (req, res, next) => {
  try {
    const { testCaseId } = req.params;
    const tc = await TestCase.findByPk(testCaseId);
    if (!tc) return res.status(404).json({ success: false, message: 'Not found' });
    await tc.update(req.body);
    res.json({ success: true, data: tc });
  } catch (err) { next(err); }
};

exports.deleteTestCase = async (req, res, next) => {
  try {
    const { testCaseId } = req.params;
    const tc = await TestCase.findByPk(testCaseId);
    if (!tc) return res.status(404).json({ success: false, message: 'Not found' });
    await tc.destroy();
    res.json({ success: true, message: 'Deleted' });
  } catch (err) { next(err); }
};

// ─── TEST SUITES ──────────────────────────────────────────────────────────────

exports.getTestSuites = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await getProjectAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const suites = await TestSuite.findAll({
      where: { projectId: access.project.id },
      include: [
        { model: User, as: 'createdBy', attributes: ['id', 'name', 'avatar'] },
        { model: TestCase, as: 'testCases', through: { attributes: [] }, attributes: ['id', 'title', 'status', 'priority'] },
      ],
      order: [['createdAt', 'DESC']],
    });
    res.json({ success: true, data: suites });
  } catch (err) { next(err); }
};

exports.createTestSuite = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await getProjectAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const suite = await TestSuite.create({ ...req.body, projectId: access.project.id, createdById: req.user.id });
    res.status(201).json({ success: true, data: suite });
  } catch (err) { next(err); }
};

exports.updateTestSuite = async (req, res, next) => {
  try {
    const { suiteId } = req.params;
    const suite = await TestSuite.findByPk(suiteId);
    if (!suite) return res.status(404).json({ success: false, message: 'Not found' });
    await suite.update(req.body);
    res.json({ success: true, data: suite });
  } catch (err) { next(err); }
};

exports.deleteTestSuite = async (req, res, next) => {
  try {
    const { suiteId } = req.params;
    const suite = await TestSuite.findByPk(suiteId);
    if (!suite) return res.status(404).json({ success: false, message: 'Not found' });
    await suite.destroy();
    res.json({ success: true, message: 'Deleted' });
  } catch (err) { next(err); }
};

exports.addCaseToSuite = async (req, res, next) => {
  try {
    const { suiteId } = req.params;
    const { testCaseId } = req.body;
    await TestSuiteCase.findOrCreate({ where: { testSuiteId: suiteId, testCaseId } });
    res.json({ success: true, message: 'Added' });
  } catch (err) { next(err); }
};

exports.removeCaseFromSuite = async (req, res, next) => {
  try {
    const { suiteId, testCaseId } = req.params;
    await TestSuiteCase.destroy({ where: { testSuiteId: suiteId, testCaseId } });
    res.json({ success: true, message: 'Removed' });
  } catch (err) { next(err); }
};

// ─── TEST RUNS ────────────────────────────────────────────────────────────────

exports.getTestRuns = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await getProjectAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const runs = await TestRun.findAll({
      where: { projectId: access.project.id },
      include: [
        { model: User, as: 'createdBy', attributes: ['id', 'name', 'avatar'] },
        { model: TestResult, as: 'results', attributes: ['id', 'status'] },
      ],
      order: [['createdAt', 'DESC']],
    });
    res.json({ success: true, data: runs });
  } catch (err) { next(err); }
};

exports.createTestRun = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await getProjectAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const { name, sprintId, environment, testCaseIds = [] } = req.body;
    const run = await TestRun.create({ name, sprintId: sprintId || null, environment, projectId: access.project.id, createdById: req.user.id });

    if (testCaseIds.length) {
      const results = testCaseIds.map(tcId => ({ testRunId: run.id, testCaseId: tcId }));
      await TestResult.bulkCreate(results);
    }

    const full = await TestRun.findByPk(run.id, {
      include: [
        { model: User, as: 'createdBy', attributes: ['id', 'name', 'avatar'] },
        { model: TestResult, as: 'results', include: [{ model: TestCase, as: 'testCase', attributes: ['id', 'title', 'priority'] }] },
      ],
    });
    res.status(201).json({ success: true, data: full });
  } catch (err) { next(err); }
};

exports.getTestRun = async (req, res, next) => {
  try {
    const { runId } = req.params;
    const run = await TestRun.findByPk(runId, {
      include: [
        { model: User, as: 'createdBy', attributes: ['id', 'name', 'avatar'] },
        {
          model: TestResult, as: 'results',
          include: [
            { model: TestCase, as: 'testCase', attributes: ['id', 'title', 'priority', 'steps', 'expectedResult'] },
            { model: User, as: 'executedBy', attributes: ['id', 'name', 'avatar'] },
          ],
        },
      ],
    });
    if (!run) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, data: run });
  } catch (err) { next(err); }
};

exports.updateTestRun = async (req, res, next) => {
  try {
    const { runId } = req.params;
    const run = await TestRun.findByPk(runId);
    if (!run) return res.status(404).json({ success: false, message: 'Not found' });
    const updates = { ...req.body };
    if (req.body.status === 'running' && !run.startedAt) updates.startedAt = new Date();
    if (req.body.status === 'completed' && !run.completedAt) updates.completedAt = new Date();
    await run.update(updates);
    res.json({ success: true, data: run });
  } catch (err) { next(err); }
};

exports.updateTestResult = async (req, res, next) => {
  try {
    const { resultId } = req.params;
    const result = await TestResult.findByPk(resultId);
    if (!result) return res.status(404).json({ success: false, message: 'Not found' });
    const updates = { ...req.body };
    if (req.body.status && req.body.status !== 'pending') {
      updates.executedById = req.user.id;
      updates.executedAt = new Date();
    }
    await result.update(updates);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
};

// ─── QA METRICS ───────────────────────────────────────────────────────────────

exports.getQaMetrics = async (req, res, next) => {
  try {
    const { orgSlug, projectKey } = req.params;
    const access = await getProjectAccess(orgSlug, projectKey, req.user.id);
    if (!access) return res.status(403).json({ success: false, message: 'Access denied' });

    const [totalCases, activeCases, totalRuns, completedRuns, allResults, totalIssues, bugIssues] = await Promise.all([
      TestCase.count({ where: { projectId: access.project.id } }),
      TestCase.count({ where: { projectId: access.project.id, status: 'active' } }),
      TestRun.count({ where: { projectId: access.project.id } }),
      TestRun.count({ where: { projectId: access.project.id, status: 'completed' } }),
      TestResult.findAll({
        include: [{ model: TestRun, as: 'testRun', where: { projectId: access.project.id }, attributes: [] }],
        attributes: ['status'],
      }),
      Issue.count({ where: { projectId: access.project.id } }),
      Issue.count({ where: { projectId: access.project.id, type: 'bug' } }),
    ]);

    const passed = allResults.filter(r => r.status === 'passed').length;
    const failed = allResults.filter(r => r.status === 'failed').length;
    const skipped = allResults.filter(r => r.status === 'skipped').length;
    const total = allResults.length;
    const defectDensity = totalIssues > 0 ? Math.round((bugIssues / totalIssues) * 100) : 0;
    const testCoverage = totalIssues > 0 ? Math.round((activeCases / totalIssues) * 100) : 0;

    res.json({
      success: true,
      data: {
        totalCases,
        activeCases,
        totalRuns,
        completedRuns,
        passRate: total > 0 ? Math.round((passed / total) * 100) : 0,
        failRate: total > 0 ? Math.round((failed / total) * 100) : 0,
        resultBreakdown: { passed, failed, skipped, pending: total - passed - failed - skipped },
        defectDensity,
        testCoverage,
        totalIssues,
        bugIssues,
      },
    });
  } catch (err) { next(err); }
};
