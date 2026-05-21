/**
 * Managem – Full Database Seed Script
 * Run: node seed.js
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { Op } = require('sequelize');
const sequelize = require('./src/config/database');
const models = require('./src/models');

const {
  User, Organization, OrganizationMember, Project, ProjectMember,
  Epic, Sprint, Issue, Comment, Attachment, Label, IssueLabel, Activity, Notification,
  Watcher, WikiPage, WikiRevision, TimeLog, CustomField, CustomFieldValue,
  WorkflowRule, Team, TeamMember, Standup, Retrospective, RetroItem,
  VcsLink, IssueVote, SavedFilter, BoardConfig, Goal, IssueTemplate,
  TestCase, TestSuite, TestSuiteCase, TestRun, TestResult, ApiToken,
  CustomRole, Milestone, Release, IssueLink, ProjectStatus, ProjectIssueType,
  CommentReaction, AuditLog, SystemSetting, OrgIntegration,
  ApprovalStep, SlaRule, SlaTimer,
} = models;

const hash = (pw) => bcrypt.hashSync(pw, 10);

function ensureUploadFixture(filename, content) {
  const uploadDir = path.join(__dirname, 'uploads');
  fs.mkdirSync(uploadDir, { recursive: true });
  const filePath = path.join(uploadDir, filename);
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, content, 'utf8');
  }
}

// Find user by email or username, create if neither exists
async function findOrCreateUser(defaults) {
  let user = await User.findOne({ where: { [Op.or]: [{ email: defaults.email }, { username: defaults.username }] } });
  if (!user) {
    user = await User.create(defaults);
  }
  return user;
}

async function seed() {
  await sequelize.sync({ force: false });
  console.log('✅ DB connected');

  // ─── SCHEMA MIGRATIONS (add missing columns) ─────────────────────────────────
  const migrations = [
    `ALTER TABLE sprints ADD COLUMN IF NOT EXISTS capacity INTEGER DEFAULT 0`,
    `ALTER TABLE sprints ADD COLUMN IF NOT EXISTS "completedPoints" INTEGER DEFAULT 0`,
    `ALTER TABLE issues ADD COLUMN IF NOT EXISTS "milestoneId" UUID REFERENCES milestones(id) ON DELETE SET NULL`,
    `ALTER TABLE issues ADD COLUMN IF NOT EXISTS "releaseId" UUID REFERENCES releases(id) ON DELETE SET NULL`,
    `ALTER TABLE issues ADD COLUMN IF NOT EXISTS "reviewStatus" VARCHAR(50) DEFAULT 'none'`,
    `ALTER TABLE issues ADD COLUMN IF NOT EXISTS "reviewerId" UUID REFERENCES users(id) ON DELETE SET NULL`,
    `ALTER TABLE issues ADD COLUMN IF NOT EXISTS "acceptanceCriteria" TEXT`,
    `ALTER TABLE issues ADD COLUMN IF NOT EXISTS "businessValue" INTEGER`,
    `ALTER TABLE issues ADD COLUMN IF NOT EXISTS severity VARCHAR(50)`,
    `ALTER TABLE issues ADD COLUMN IF NOT EXISTS environment VARCHAR(100)`,
    `ALTER TABLE comments ADD COLUMN IF NOT EXISTS "isInternal" BOOLEAN DEFAULT false`,
    `ALTER TABLE time_logs ADD COLUMN IF NOT EXISTS "isBillable" BOOLEAN DEFAULT true`,
    `ALTER TABLE attachments ADD COLUMN IF NOT EXISTS version INTEGER DEFAULT 1`,
    `ALTER TABLE attachments ADD COLUMN IF NOT EXISTS "parentAttachmentId" UUID DEFAULT NULL`,
    // Enum value additions (safe – ADD VALUE is idempotent via DO block)
    `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel='improvement' AND enumtypid=(SELECT oid FROM pg_type WHERE typname='enum_issues_type')) THEN ALTER TYPE enum_issues_type ADD VALUE 'improvement'; END IF; END $$`,
    `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel='feature' AND enumtypid=(SELECT oid FROM pg_type WHERE typname='enum_issues_type')) THEN ALTER TYPE enum_issues_type ADD VALUE 'feature'; END IF; END $$`,
    `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel='change_request' AND enumtypid=(SELECT oid FROM pg_type WHERE typname='enum_issues_type')) THEN ALTER TYPE enum_issues_type ADD VALUE 'change_request'; END IF; END $$`,
    `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel='spike' AND enumtypid=(SELECT oid FROM pg_type WHERE typname='enum_issues_type')) THEN ALTER TYPE enum_issues_type ADD VALUE 'spike'; END IF; END $$`,
    `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel='incident' AND enumtypid=(SELECT oid FROM pg_type WHERE typname='enum_issues_type')) THEN ALTER TYPE enum_issues_type ADD VALUE 'incident'; END IF; END $$`,
    `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel='service_request' AND enumtypid=(SELECT oid FROM pg_type WHERE typname='enum_issues_type')) THEN ALTER TYPE enum_issues_type ADD VALUE 'service_request'; END IF; END $$`,
  ];
  for (const sql of migrations) {
    try { await sequelize.query(sql); } catch (e) { /* column already exists */ }
  }
  console.log('✅ Schema up to date');

  // ─── USERS ──────────────────────────────────────────────────────────────────
  console.log('Seeding users...');
  const superAdmin = await findOrCreateUser({
      id: uuidv4(), name: 'Super Admin', username: 'superadmin',
      email: 'superadmin@managem.dev',
      password: hash('SuperAdmin123!'), role: 'super_admin',
      jobTitle: 'Platform Administrator', department: 'Engineering',
  });

  const alice = await findOrCreateUser({
      id: uuidv4(), name: 'Alice Johnson', username: 'alice.johnson',
      email: 'alice@managem.dev',
      password: hash('Alice123!'), role: 'admin',
      jobTitle: 'Engineering Manager', department: 'Engineering',
      bio: 'Passionate about building great products.',
  });

  const bob = await findOrCreateUser({
      id: uuidv4(), name: 'Bob Smith', username: 'bob.smith',
      email: 'bob@managem.dev',
      password: hash('Bob123!'), role: 'user',
      jobTitle: 'Senior Developer', department: 'Engineering',
  });

  const carol = await findOrCreateUser({
      id: uuidv4(), name: 'Carol Williams', username: 'carol.williams',
      email: 'carol@managem.dev',
      password: hash('Carol123!'), role: 'user',
      jobTitle: 'Frontend Developer', department: 'Engineering',
  });

  const dave = await findOrCreateUser({
      id: uuidv4(), name: 'Dave Brown', username: 'dave.brown',
      email: 'dave@managem.dev',
      password: hash('Dave123!'), role: 'user',
      jobTitle: 'QA Engineer', department: 'Quality Assurance',
  });

  const eve = await findOrCreateUser({
      id: uuidv4(), name: 'Eve Davis', username: 'eve.davis',
      email: 'eve@managem.dev',
      password: hash('Eve123!'), role: 'user',
      jobTitle: 'Product Manager', department: 'Product',
  });

  const frank = await findOrCreateUser({
      id: uuidv4(), name: 'Frank Miller', username: 'frank.miller',
      email: 'frank@managem.dev',
      password: hash('Frank123!'), role: 'user',
      jobTitle: 'DevOps Engineer', department: 'Infrastructure',
  });

  const viewer = await findOrCreateUser({
      id: uuidv4(), name: 'Grace Lee', username: 'grace.lee',
      email: 'viewer@managem.dev',
      password: hash('Viewer123!'), role: 'user',
      jobTitle: 'Stakeholder', department: 'Business',
  });

  const users = [superAdmin, alice, bob, carol, dave, eve, frank, viewer];
  console.log(`  ✓ ${users.length} users`);

  // ─── ORGANIZATIONS ────────────────────────────────────────────────────────────
  console.log('Seeding organization...');
  const [org] = await Organization.findOrCreate({
    where: { slug: 'acme-corp' },
    defaults: {
      id: uuidv4(), name: 'Acme Corp', slug: 'acme-corp',
      description: 'Building the future, one sprint at a time.',
      website: 'https://acme-corp.example.com',
      plan: 'enterprise', ownerId: alice.id,
      maxMembers: 50, maxProjects: 20,
      timezone: 'America/New_York',
    },
  });

  // Org members
  const orgRoles = [
    { user: alice, role: 'owner' },
    { user: bob, role: 'admin' },
    { user: carol, role: 'member' },
    { user: dave, role: 'member' },
    { user: eve, role: 'member' },
    { user: frank, role: 'member' },
    { user: viewer, role: 'viewer' },
  ];
  for (const { user, role } of orgRoles) {
    await OrganizationMember.findOrCreate({
      where: { organizationId: org.id, userId: user.id },
      defaults: { id: uuidv4(), role },
    });
  }
  console.log('  ✓ Organization + members');

  // ─── PROJECTS ─────────────────────────────────────────────────────────────────
  console.log('Seeding projects...');
  const [webapp] = await Project.findOrCreate({
    where: { organizationId: org.id, key: 'WEB' },
    defaults: {
      id: uuidv4(), name: 'Web Application', key: 'WEB',
      description: 'Customer-facing web application rebuild.',
      type: 'scrum', status: 'active', leadId: alice.id,
      color: '#3b82f6', category: 'Engineering',
      budget: 150000.00,
    },
  });

  const [mobile] = await Project.findOrCreate({
    where: { organizationId: org.id, key: 'MOB' },
    defaults: {
      id: uuidv4(), name: 'Mobile App', key: 'MOB',
      description: 'Native iOS and Android application.',
      type: 'scrum', status: 'active', leadId: bob.id,
      color: '#10b981', category: 'Engineering',
      budget: 80000.00,
    },
  });

  const [infra] = await Project.findOrCreate({
    where: { organizationId: org.id, key: 'OPS' },
    defaults: {
      id: uuidv4(), name: 'Infrastructure & DevOps', key: 'OPS',
      description: 'Cloud infrastructure, CI/CD, and platform reliability.',
      type: 'kanban', status: 'active', leadId: frank.id,
      color: '#f59e0b', category: 'Infrastructure',
    },
  });

  const projects = [webapp, mobile, infra];

  // Project members
  const memberSets = [
    { project: webapp, members: [
      { user: alice, role: 'admin' }, { user: bob, role: 'member' },
      { user: carol, role: 'member' }, { user: dave, role: 'member' },
      { user: eve, role: 'member' }, { user: viewer, role: 'viewer' },
    ]},
    { project: mobile, members: [
      { user: bob, role: 'admin' }, { user: carol, role: 'member' },
      { user: dave, role: 'member' }, { user: viewer, role: 'viewer' },
    ]},
    { project: infra, members: [
      { user: frank, role: 'admin' }, { user: alice, role: 'member' },
      { user: bob, role: 'member' }, { user: viewer, role: 'viewer' },
    ]},
  ];
  for (const { project, members } of memberSets) {
    for (const { user, role } of members) {
      await ProjectMember.findOrCreate({
        where: { projectId: project.id, userId: user.id },
        defaults: { id: uuidv4(), role },
      });
    }
  }
  console.log('  ✓ 3 projects + members');

  // ─── TEAMS ────────────────────────────────────────────────────────────────────
  console.log('Seeding teams...');
  const [frontendTeam] = await Team.findOrCreate({
    where: { organizationId: org.id, name: 'Frontend Team' },
    defaults: { id: uuidv4(), description: 'UI/UX focused engineers', color: '#6366f1', createdById: alice.id },
  });
  const [backendTeam] = await Team.findOrCreate({
    where: { organizationId: org.id, name: 'Backend Team' },
    defaults: { id: uuidv4(), description: 'API and database engineers', color: '#0ea5e9', createdById: alice.id },
  });
  const [devopsTeam] = await Team.findOrCreate({
    where: { organizationId: org.id, name: 'DevOps Team' },
    defaults: { id: uuidv4(), description: 'Infrastructure and deployment', color: '#f97316', createdById: alice.id },
  });

  const teamMemberSets = [
    { team: frontendTeam, members: [{ user: carol, role: 'lead' }, { user: dave, role: 'member' }] },
    { team: backendTeam, members: [{ user: bob, role: 'lead' }, { user: alice, role: 'member' }] },
    { team: devopsTeam, members: [{ user: frank, role: 'lead' }, { user: bob, role: 'member' }] },
  ];
  for (const { team, members } of teamMemberSets) {
    for (const { user, role } of members) {
      await TeamMember.findOrCreate({
        where: { teamId: team.id, userId: user.id },
        defaults: { id: uuidv4(), role },
      });
    }
  }
  console.log('  ✓ 3 teams + members');

  // ─── LABELS ───────────────────────────────────────────────────────────────────
  console.log('Seeding labels...');
  const labelDefs = [
    { name: 'frontend', color: '#6366f1' }, { name: 'backend', color: '#0ea5e9' },
    { name: 'bug', color: '#ef4444' }, { name: 'feature', color: '#22c55e' },
    { name: 'performance', color: '#f59e0b' }, { name: 'security', color: '#dc2626' },
    { name: 'documentation', color: '#8b5cf6' }, { name: 'infrastructure', color: '#f97316' },
  ];
  const labels = {};
  for (const ld of labelDefs) {
    const [l] = await Label.findOrCreate({
      where: { projectId: webapp.id, name: ld.name },
      defaults: { id: uuidv4(), ...ld, projectId: webapp.id },
    });
    labels[ld.name] = l;
  }
  // Mobile labels
  const [mobileLabel] = await Label.findOrCreate({
    where: { projectId: mobile.id, name: 'ios' },
    defaults: { id: uuidv4(), name: 'ios', color: '#0ea5e9', projectId: mobile.id },
  });
  const [androidLabel] = await Label.findOrCreate({
    where: { projectId: mobile.id, name: 'android' },
    defaults: { id: uuidv4(), name: 'android', color: '#22c55e', projectId: mobile.id },
  });
  console.log('  ✓ Labels');

  // ─── MILESTONES ──────────────────────────────────────────────────────────────
  console.log('Seeding milestones...');
  const [ms1] = await Milestone.findOrCreate({
    where: { projectId: webapp.id, title: 'v1.0 Launch' },
    defaults: { id: uuidv4(), description: 'Initial public launch', dueDate: '2026-06-30', status: 'open', createdById: alice.id },
  });
  const [ms2] = await Milestone.findOrCreate({
    where: { projectId: webapp.id, title: 'v1.1 – Performance' },
    defaults: { id: uuidv4(), description: 'Performance and stability', dueDate: '2026-08-31', status: 'open', createdById: alice.id },
  });
  console.log('  ✓ Milestones');

  // ─── RELEASES ────────────────────────────────────────────────────────────────
  console.log('Seeding releases...');
  const [rel1] = await Release.findOrCreate({
    where: { projectId: webapp.id, name: 'v0.9 Beta' },
    defaults: { id: uuidv4(), version: '0.9.0', description: 'Public beta release', releaseDate: '2026-04-15', status: 'released', createdById: alice.id },
  });
  const [rel2] = await Release.findOrCreate({
    where: { projectId: webapp.id, name: 'v1.0 GA' },
    defaults: { id: uuidv4(), version: '1.0.0', description: 'General availability', releaseDate: '2026-07-01', status: 'draft', createdById: alice.id },
  });
  console.log('  ✓ Releases');

  // ─── EPICS ───────────────────────────────────────────────────────────────────
  console.log('Seeding epics...');
  const [epicAuth] = await Epic.findOrCreate({
    where: { projectId: webapp.id, name: 'Authentication & Security' },
    defaults: { id: uuidv4(), description: 'Login, SSO, MFA, permissions', color: '#ef4444', startDate: '2026-04-01', endDate: '2026-06-30', status: 'in_progress', createdById: alice.id },
  });
  const [epicDash] = await Epic.findOrCreate({
    where: { projectId: webapp.id, name: 'Dashboard & Analytics' },
    defaults: { id: uuidv4(), description: 'Charts, metrics, reports', color: '#3b82f6', startDate: '2026-05-01', endDate: '2026-07-31', status: 'in_progress', createdById: alice.id },
  });
  const [epicInfraEpic] = await Epic.findOrCreate({
    where: { projectId: webapp.id, name: 'Performance Improvements' },
    defaults: { id: uuidv4(), description: 'Lazy loading, caching, CDN', color: '#10b981', startDate: '2026-06-01', endDate: '2026-08-31', status: 'todo', createdById: bob.id },
  });
  const [epicMobileOnboard] = await Epic.findOrCreate({
    where: { projectId: mobile.id, name: 'Onboarding Flow' },
    defaults: { id: uuidv4(), description: 'User registration and onboarding', color: '#8b5cf6', startDate: '2026-04-01', endDate: '2026-06-15', status: 'in_progress', createdById: bob.id },
  });
  console.log('  ✓ Epics');

  // ─── SPRINTS ──────────────────────────────────────────────────────────────────
  console.log('Seeding sprints...');
  const [sprint1] = await Sprint.findOrCreate({
    where: { projectId: webapp.id, name: 'Sprint 1 – Foundation' },
    defaults: { id: uuidv4(), goal: 'Set up authentication and core UI', startDate: '2026-04-01', endDate: '2026-04-14', status: 'completed', createdById: alice.id },
  });
  const [sprint2] = await Sprint.findOrCreate({
    where: { projectId: webapp.id, name: 'Sprint 2 – Features' },
    defaults: { id: uuidv4(), goal: 'Build dashboard and analytics', startDate: '2026-04-15', endDate: '2026-04-28', status: 'completed', createdById: alice.id },
  });
  const [sprint3] = await Sprint.findOrCreate({
    where: { projectId: webapp.id, name: 'Sprint 3 – Polish' },
    defaults: { id: uuidv4(), goal: 'Bug fixes and performance', startDate: '2026-04-29', endDate: '2026-05-12', status: 'active', createdById: alice.id },
  });
  const [sprint4] = await Sprint.findOrCreate({
    where: { projectId: webapp.id, name: 'Sprint 4 – Launch Prep' },
    defaults: { id: uuidv4(), goal: 'Final pre-launch tasks', startDate: '2026-05-13', endDate: '2026-05-26', status: 'planning', createdById: alice.id },
  });
  const [mobSprint1] = await Sprint.findOrCreate({
    where: { projectId: mobile.id, name: 'Mobile Sprint 1' },
    defaults: { id: uuidv4(), goal: 'Core mobile UI and onboarding', startDate: '2026-04-01', endDate: '2026-04-28', status: 'completed', createdById: bob.id },
  });
  const [mobSprint2] = await Sprint.findOrCreate({
    where: { projectId: mobile.id, name: 'Mobile Sprint 2' },
    defaults: { id: uuidv4(), goal: 'Push notifications and deep links', startDate: '2026-04-29', endDate: '2026-05-12', status: 'active', createdById: bob.id },
  });
  console.log('  ✓ Sprints');

  // ─── ISSUES ───────────────────────────────────────────────────────────────────
  console.log('Seeding issues...');
  const issueDefs = [
    // Web Sprint 1 – completed
    { k: 'WEB-1', title: 'Implement JWT authentication', type: 'story', status: 'done', priority: 'high', storyPoints: 8, epicId: epicAuth.id, sprintId: sprint1.id, reporterId: alice.id, assigneeId: bob.id, milestoneId: ms1.id },
    { k: 'WEB-2', title: 'Set up OAuth2 (Google SSO)', type: 'story', status: 'done', priority: 'high', storyPoints: 5, epicId: epicAuth.id, sprintId: sprint1.id, reporterId: alice.id, assigneeId: bob.id },
    { k: 'WEB-3', title: 'Design login and register pages', type: 'task', status: 'done', priority: 'medium', storyPoints: 3, epicId: epicAuth.id, sprintId: sprint1.id, reporterId: alice.id, assigneeId: carol.id },
    { k: 'WEB-4', title: 'Password reset via email flow', type: 'story', status: 'done', priority: 'medium', storyPoints: 5, epicId: epicAuth.id, sprintId: sprint1.id, reporterId: alice.id, assigneeId: bob.id },
    { k: 'WEB-5', title: 'Set up CI/CD pipeline for web', type: 'task', status: 'done', priority: 'high', storyPoints: 5, sprintId: sprint1.id, reporterId: frank.id, assigneeId: frank.id },
    // Web Sprint 2 – completed
    { k: 'WEB-6', title: 'Build dashboard overview component', type: 'story', status: 'done', priority: 'high', storyPoints: 8, epicId: epicDash.id, sprintId: sprint2.id, reporterId: eve.id, assigneeId: carol.id },
    { k: 'WEB-7', title: 'Issue analytics charts (Recharts)', type: 'story', status: 'done', priority: 'medium', storyPoints: 5, epicId: epicDash.id, sprintId: sprint2.id, reporterId: eve.id, assigneeId: carol.id },
    { k: 'WEB-8', title: 'Sprint velocity chart', type: 'task', status: 'done', priority: 'medium', storyPoints: 3, epicId: epicDash.id, sprintId: sprint2.id, reporterId: alice.id, assigneeId: carol.id },
    { k: 'WEB-9', title: 'Burn-down chart implementation', type: 'task', status: 'done', priority: 'medium', storyPoints: 5, epicId: epicDash.id, sprintId: sprint2.id, reporterId: alice.id, assigneeId: bob.id },
    { k: 'WEB-10', title: 'PDF export for reports', type: 'story', status: 'done', priority: 'low', storyPoints: 5, sprintId: sprint2.id, reporterId: eve.id, assigneeId: carol.id },
    // Web Sprint 3 – active
    { k: 'WEB-11', title: 'Fix avatar upload size limit', type: 'bug', status: 'in_progress', priority: 'high', storyPoints: 3, sprintId: sprint3.id, reporterId: dave.id, assigneeId: carol.id },
    { k: 'WEB-12', title: 'Lazy load pages with React.lazy', type: 'task', status: 'in_progress', priority: 'medium', storyPoints: 5, epicId: epicInfraEpic.id, sprintId: sprint3.id, reporterId: alice.id, assigneeId: bob.id },
    { k: 'WEB-13', title: 'Add WebSocket reconnect logic', type: 'bug', status: 'todo', priority: 'critical', storyPoints: 5, sprintId: sprint3.id, reporterId: frank.id, assigneeId: bob.id, dueDate: '2026-05-08' },
    { k: 'WEB-14', title: 'Write unit tests for auth service', type: 'task', status: 'todo', priority: 'high', storyPoints: 5, sprintId: sprint3.id, reporterId: alice.id, assigneeId: dave.id },
    { k: 'WEB-15', title: 'Accessibility audit (WCAG 2.1)', type: 'task', status: 'in_review', priority: 'medium', storyPoints: 3, sprintId: sprint3.id, reporterId: alice.id, assigneeId: carol.id, reviewStatus: 'pending' },
    { k: 'WEB-16', title: 'Cross-project analytics page', type: 'story', status: 'done', priority: 'medium', storyPoints: 8, sprintId: sprint3.id, reporterId: eve.id, assigneeId: carol.id },
    // Sprint 4 – planning
    { k: 'WEB-17', title: 'Security penetration testing', type: 'task', status: 'todo', priority: 'critical', storyPoints: 8, sprintId: sprint4.id, reporterId: alice.id, assigneeId: frank.id },
    { k: 'WEB-18', title: 'Load testing with k6', type: 'task', status: 'todo', priority: 'high', storyPoints: 5, sprintId: sprint4.id, reporterId: frank.id, assigneeId: frank.id },
    { k: 'WEB-19', title: 'User documentation & help center', type: 'story', status: 'todo', priority: 'medium', storyPoints: 5, sprintId: sprint4.id, reporterId: eve.id, assigneeId: carol.id },
    // Backlog
    { k: 'WEB-20', title: 'Dark mode support', type: 'improvement', status: 'todo', priority: 'low', storyPoints: 8, epicId: epicDash.id, reporterId: carol.id, assigneeId: null },
    { k: 'WEB-21', title: 'Notification preferences per user', type: 'story', status: 'todo', priority: 'medium', storyPoints: 5, reporterId: eve.id, assigneeId: null },
    { k: 'WEB-22', title: 'Keyboard shortcut modal', type: 'feature', status: 'done', priority: 'low', storyPoints: 2, sprintId: sprint2.id, reporterId: carol.id, assigneeId: carol.id },
    // Mobile
    { k: 'MOB-1', title: 'iOS onboarding screens', type: 'story', status: 'done', priority: 'high', storyPoints: 8, epicId: epicMobileOnboard.id, sprintId: mobSprint1.id, reporterId: bob.id, assigneeId: carol.id },
    { k: 'MOB-2', title: 'Android push notification setup', type: 'task', status: 'in_progress', priority: 'high', storyPoints: 5, sprintId: mobSprint2.id, reporterId: bob.id, assigneeId: bob.id },
    { k: 'MOB-3', title: 'Biometric authentication', type: 'story', status: 'todo', priority: 'medium', storyPoints: 5, epicId: epicMobileOnboard.id, sprintId: mobSprint2.id, reporterId: bob.id, assigneeId: carol.id },
    { k: 'MOB-4', title: 'App crash on Android 12 (fix)', type: 'bug', status: 'in_progress', priority: 'critical', storyPoints: 3, sprintId: mobSprint2.id, reporterId: dave.id, assigneeId: bob.id, dueDate: '2026-05-10' },
    // Infra
    { k: 'OPS-1', title: 'Set up Kubernetes cluster', type: 'task', status: 'done', priority: 'critical', storyPoints: 13, reporterId: frank.id, assigneeId: frank.id },
    { k: 'OPS-2', title: 'Configure Prometheus + Grafana', type: 'task', status: 'in_progress', priority: 'high', storyPoints: 8, reporterId: frank.id, assigneeId: frank.id },
    { k: 'OPS-3', title: 'Database backup automation', type: 'task', status: 'todo', priority: 'high', storyPoints: 5, reporterId: frank.id, assigneeId: frank.id },
    { k: 'OPS-4', title: 'SSL certificate renewal pipeline', type: 'task', status: 'done', priority: 'medium', storyPoints: 2, reporterId: frank.id, assigneeId: frank.id },
  ];

  const issueMap = {};
  for (const def of issueDefs) {
    const [issue] = await Issue.findOrCreate({
      where: { issueKey: def.k, projectId: def.k.startsWith('WEB') ? webapp.id : def.k.startsWith('MOB') ? mobile.id : infra.id },
      defaults: {
        id: uuidv4(),
        projectId: def.k.startsWith('WEB') ? webapp.id : def.k.startsWith('MOB') ? mobile.id : infra.id,
        sprintId: def.sprintId || null,
        epicId: def.epicId || null,
        reporterId: def.reporterId,
        assigneeId: def.assigneeId || null,
        title: def.title,
        type: def.type,
        status: def.status,
        priority: def.priority,
        storyPoints: def.storyPoints,
        issueKey: def.k,
        dueDate: def.dueDate || null,
        reviewStatus: def.reviewStatus || 'none',
        description: `## Overview\nThis issue covers: **${def.title}**.\n\n## Tasks\n- [ ] Research and planning\n- [ ] Implementation\n- [ ] Testing\n- [ ] Code review`,
        acceptanceCriteria: def.type === 'bug' ? 'Bug is no longer reproducible in all tested environments.' : 'Feature works as described and all tests pass.',
        position: issueDefs.indexOf(def),
      },
    });
    issueMap[def.k] = issue;
  }
  console.log(`  ✓ ${Object.keys(issueMap).length} issues`);

  // Issue labels
  await IssueLabel.findOrCreate({ where: { issueId: issueMap['WEB-1'].id, labelId: labels['backend'].id }, defaults: {} });
  await IssueLabel.findOrCreate({ where: { issueId: issueMap['WEB-2'].id, labelId: labels['backend'].id }, defaults: {} });
  await IssueLabel.findOrCreate({ where: { issueId: issueMap['WEB-2'].id, labelId: labels['security'].id }, defaults: {} });
  await IssueLabel.findOrCreate({ where: { issueId: issueMap['WEB-3'].id, labelId: labels['frontend'].id }, defaults: {} });
  await IssueLabel.findOrCreate({ where: { issueId: issueMap['WEB-6'].id, labelId: labels['frontend'].id }, defaults: {} });
  await IssueLabel.findOrCreate({ where: { issueId: issueMap['WEB-11'].id, labelId: labels['bug'].id }, defaults: {} });
  await IssueLabel.findOrCreate({ where: { issueId: issueMap['WEB-13'].id, labelId: labels['bug'].id }, defaults: {} });
  await IssueLabel.findOrCreate({ where: { issueId: issueMap['WEB-17'].id, labelId: labels['security'].id }, defaults: {} });
  await IssueLabel.findOrCreate({ where: { issueId: issueMap['WEB-18'].id, labelId: labels['performance'].id }, defaults: {} });
  await IssueLabel.findOrCreate({ where: { issueId: issueMap['WEB-20'].id, labelId: labels['frontend'].id }, defaults: {} });

  // ─── SUBTASKS ─────────────────────────────────────────────────────────────────
  await Issue.findOrCreate({
    where: { issueKey: 'WEB-1-SUB-1', projectId: webapp.id },
    defaults: { id: uuidv4(), issueKey: 'WEB-1-SUB-1', projectId: webapp.id, parentId: issueMap['WEB-1'].id, title: 'Create JWT middleware', type: 'subtask', status: 'done', priority: 'high', reporterId: alice.id, assigneeId: bob.id, storyPoints: 3 },
  });
  await Issue.findOrCreate({
    where: { issueKey: 'WEB-1-SUB-2', projectId: webapp.id },
    defaults: { id: uuidv4(), issueKey: 'WEB-1-SUB-2', projectId: webapp.id, parentId: issueMap['WEB-1'].id, title: 'Write auth unit tests', type: 'subtask', status: 'done', priority: 'medium', reporterId: alice.id, assigneeId: dave.id, storyPoints: 2 },
  });

  // ─── COMMENTS ────────────────────────────────────────────────────────────────
  console.log('Seeding comments...');
  const commentDefs = [
    { issueKey: 'WEB-1', userId: bob.id, content: 'Started implementing the JWT middleware. Using `jsonwebtoken` library. Should be done by EOD.' },
    { issueKey: 'WEB-1', userId: alice.id, content: 'Great! Make sure to handle token refresh edge cases.' },
    { issueKey: 'WEB-1', userId: dave.id, content: 'I can help review the PR once it\'s ready.', isInternal: true },
    { issueKey: 'WEB-13', userId: frank.id, content: 'Reproduced the WebSocket disconnect after 30min of inactivity on production. Priority bump needed.' },
    { issueKey: 'WEB-13', userId: bob.id, content: 'Looking into the ping/pong heartbeat mechanism in socket.io config.' },
    { issueKey: 'WEB-13', userId: alice.id, content: 'This is blocking several users. Please prioritize for this sprint.' },
    { issueKey: 'MOB-4', userId: dave.id, content: 'Crash occurs in `MainActivity.onCreate()` when `Bundle` is null on cold start. Stack trace attached.' },
    { issueKey: 'MOB-4', userId: bob.id, content: 'Found the root cause - null check missing on saved instance state. Fix in progress.' },
    { issueKey: 'OPS-2', userId: frank.id, content: 'Prometheus is collecting metrics. Working on Grafana dashboard templates now.' },
    { issueKey: 'WEB-15', userId: carol.id, content: 'Accessibility audit complete. Found 3 WCAG 2.1 AA violations - color contrast on buttons and missing ARIA labels.' },
  ];
  for (const def of commentDefs) {
    const existing = await Comment.findOne({ where: { issueId: issueMap[def.issueKey].id, userId: def.userId, content: def.content.substring(0, 30) } });
    if (!existing) {
      await Comment.create({ id: uuidv4(), issueId: issueMap[def.issueKey].id, userId: def.userId, content: def.content, isInternal: def.isInternal || false });
    }
  }
  console.log('  ✓ Comments');

  // ─── COMMENT REACTIONS ─────────────────────────────────────────────────────
  const web13Comment = await Comment.findOne({ where: { issueId: issueMap['WEB-13'].id }, order: [['createdAt', 'ASC']] });
  const mob4Comment = await Comment.findOne({ where: { issueId: issueMap['MOB-4'].id }, order: [['createdAt', 'ASC']] });
  const reactionDefs = [
    web13Comment ? { commentId: web13Comment.id, userId: alice.id, emoji: '🔥' } : null,
    web13Comment ? { commentId: web13Comment.id, userId: bob.id, emoji: '👀' } : null,
    mob4Comment ? { commentId: mob4Comment.id, userId: bob.id, emoji: '✅' } : null,
  ].filter(Boolean);
  for (const reaction of reactionDefs) {
    await CommentReaction.findOrCreate({ where: reaction, defaults: { id: uuidv4() } });
  }

  // ─── ATTACHMENTS ───────────────────────────────────────────────────────────
  console.log('Seeding attachments...');
  ensureUploadFixture('web-13-websocket-log.txt', 'WebSocket disconnect observed after 30 minutes of inactivity.\nReconnect attempts: 3\n');
  ensureUploadFixture('mob-4-crash-log.txt', 'Fatal Exception: java.lang.NullPointerException at MainActivity.onCreate\n');
  const attachmentDefs = [
    {
      issueId: issueMap['WEB-13'].id,
      userId: frank.id,
      filename: 'web-13-websocket-log.txt',
      originalName: 'websocket-log.txt',
      mimetype: 'text/plain',
      size: Buffer.byteLength('WebSocket disconnect observed after 30 minutes of inactivity.\nReconnect attempts: 3\n'),
      url: '/uploads/web-13-websocket-log.txt',
    },
    {
      issueId: issueMap['MOB-4'].id,
      userId: dave.id,
      filename: 'mob-4-crash-log.txt',
      originalName: 'android-crash-log.txt',
      mimetype: 'text/plain',
      size: Buffer.byteLength('Fatal Exception: java.lang.NullPointerException at MainActivity.onCreate\n'),
      url: '/uploads/mob-4-crash-log.txt',
    },
  ];
  for (const attachment of attachmentDefs) {
    await Attachment.findOrCreate({
      where: { issueId: attachment.issueId, filename: attachment.filename },
      defaults: { id: uuidv4(), ...attachment },
    });
  }
  console.log('  ✓ Attachments');

  // ─── TIME LOGS ────────────────────────────────────────────────────────────────
  console.log('Seeding time logs...');
  const timeLogs = [
    { issueKey: 'WEB-1', userId: bob.id, minutes: 240, description: 'JWT implementation', loggedDate: '2026-04-02', isBillable: true },
    { issueKey: 'WEB-1', userId: bob.id, minutes: 120, description: 'Writing tests', loggedDate: '2026-04-03', isBillable: true },
    { issueKey: 'WEB-2', userId: bob.id, minutes: 180, description: 'OAuth2 setup', loggedDate: '2026-04-04', isBillable: true },
    { issueKey: 'WEB-3', userId: carol.id, minutes: 360, description: 'Login page design and implementation', loggedDate: '2026-04-05', isBillable: true },
    { issueKey: 'WEB-6', userId: carol.id, minutes: 480, description: 'Dashboard component', loggedDate: '2026-04-16', isBillable: true },
    { issueKey: 'WEB-7', userId: carol.id, minutes: 300, description: 'Recharts integration', loggedDate: '2026-04-17', isBillable: true },
    { issueKey: 'WEB-11', userId: carol.id, minutes: 90, description: 'Debugging avatar upload', loggedDate: '2026-04-30', isBillable: false },
    { issueKey: 'WEB-12', userId: bob.id, minutes: 150, description: 'React.lazy setup', loggedDate: '2026-05-01', isBillable: true },
    { issueKey: 'MOB-1', userId: carol.id, minutes: 480, description: 'iOS onboarding screens', loggedDate: '2026-04-10', isBillable: true },
    { issueKey: 'OPS-1', userId: frank.id, minutes: 600, description: 'K8s cluster setup', loggedDate: '2026-04-08', isBillable: true },
    { issueKey: 'OPS-2', userId: frank.id, minutes: 420, description: 'Prometheus config', loggedDate: '2026-05-02', isBillable: true },
  ];
  for (const tl of timeLogs) {
    await TimeLog.findOrCreate({
      where: { issueId: issueMap[tl.issueKey].id, userId: tl.userId, loggedDate: tl.loggedDate },
      defaults: { id: uuidv4(), issueId: issueMap[tl.issueKey].id, userId: tl.userId, minutes: tl.minutes, description: tl.description, loggedDate: tl.loggedDate, isBillable: tl.isBillable },
    });
  }
  console.log('  ✓ Time logs');

  // ─── ACTIVITIES ───────────────────────────────────────────────────────────────
  console.log('Seeding activities...');
  const actDefs = [
    { issueKey: 'WEB-1', userId: alice.id, type: 'created', createdAt: new Date('2026-04-01T09:00:00Z') },
    { issueKey: 'WEB-1', userId: alice.id, type: 'assigned', field: 'assignee', newValue: 'bob.smith', createdAt: new Date('2026-04-01T09:01:00Z') },
    { issueKey: 'WEB-1', userId: bob.id, type: 'status_changed', field: 'status', oldValue: 'todo', newValue: 'in_progress', createdAt: new Date('2026-04-02T09:00:00Z') },
    { issueKey: 'WEB-1', userId: bob.id, type: 'status_changed', field: 'status', oldValue: 'in_progress', newValue: 'done', createdAt: new Date('2026-04-07T17:00:00Z') },
    { issueKey: 'WEB-13', userId: frank.id, type: 'created', createdAt: new Date('2026-04-29T10:00:00Z') },
    { issueKey: 'WEB-13', userId: alice.id, type: 'priority_changed', field: 'priority', oldValue: 'high', newValue: 'critical', createdAt: new Date('2026-04-29T11:00:00Z') },
    { issueKey: 'MOB-4', userId: dave.id, type: 'created', createdAt: new Date('2026-04-30T14:00:00Z') },
    { issueKey: 'MOB-4', userId: bob.id, type: 'assigned', field: 'assignee', newValue: 'bob.smith', createdAt: new Date('2026-04-30T14:30:00Z') },
  ];
  for (const def of actDefs) {
    await Activity.findOrCreate({
      where: { issueId: issueMap[def.issueKey].id, userId: def.userId, type: def.type, createdAt: def.createdAt },
      defaults: { id: uuidv4(), issueId: issueMap[def.issueKey].id, userId: def.userId, type: def.type, field: def.field || null, oldValue: def.oldValue || null, newValue: def.newValue || null, createdAt: def.createdAt },
    });
  }
  console.log('  ✓ Activities');

  // ─── VCS LINKS ────────────────────────────────────────────────────────────────
  console.log('Seeding VCS links...');
  await VcsLink.findOrCreate({
    where: { issueId: issueMap['WEB-1'].id, url: 'https://github.com/acme-corp/webapp/pull/42' },
    defaults: { id: uuidv4(), issueId: issueMap['WEB-1'].id, type: 'pull_request', title: 'feat: implement JWT auth', url: 'https://github.com/acme-corp/webapp/pull/42', status: 'merged', provider: 'github', createdById: bob.id },
  });
  await VcsLink.findOrCreate({
    where: { issueId: issueMap['WEB-3'].id, url: 'https://github.com/acme-corp/webapp/pull/45' },
    defaults: { id: uuidv4(), issueId: issueMap['WEB-3'].id, type: 'pull_request', title: 'feat: login page redesign', url: 'https://github.com/acme-corp/webapp/pull/45', status: 'merged', provider: 'github', createdById: carol.id },
  });
  await VcsLink.findOrCreate({
    where: { issueId: issueMap['WEB-13'].id, url: 'https://github.com/acme-corp/webapp/pull/78' },
    defaults: { id: uuidv4(), issueId: issueMap['WEB-13'].id, type: 'pull_request', title: 'fix: websocket reconnect', url: 'https://github.com/acme-corp/webapp/pull/78', status: 'open', provider: 'github', createdById: bob.id },
  });
  console.log('  ✓ VCS links');

  // ─── WIKI PAGES ───────────────────────────────────────────────────────────────
  console.log('Seeding wiki pages...');
  const [wikiHome] = await WikiPage.findOrCreate({
    where: { projectId: webapp.id, slug: 'home' },
    defaults: { id: uuidv4(), title: 'Welcome to Web App Wiki', content: '# Welcome\n\nThis is the documentation hub for the **Web Application** project.\n\n## Quick Links\n- [Architecture](#)\n- [API Reference](#)\n- [Development Setup](#)\n- [Deployment Guide](#)', authorId: alice.id, lastEditorId: alice.id, isPublished: true, position: 0 },
  });
  const [wikiArch] = await WikiPage.findOrCreate({
    where: { projectId: webapp.id, slug: 'architecture' },
    defaults: { id: uuidv4(), title: 'Architecture Overview', content: '# Architecture\n\n## Tech Stack\n- **Frontend**: React 18 + Vite + TailwindCSS\n- **Backend**: Node.js + Express + Sequelize\n- **Database**: PostgreSQL 15\n- **Cache**: Redis\n- **Queue**: Bull\n\n## Deployment\n- Kubernetes on AWS EKS\n- Docker containers\n- GitHub Actions CI/CD', authorId: alice.id, lastEditorId: bob.id, isPublished: true, position: 1 },
  });
  const [wikiSetup] = await WikiPage.findOrCreate({
    where: { projectId: webapp.id, slug: 'dev-setup' },
    defaults: { id: uuidv4(), title: 'Development Setup', content: '# Development Setup\n\n## Prerequisites\n- Node.js 18+\n- PostgreSQL 15\n- Docker (optional)\n\n## Steps\n```bash\ngit clone ...\ncd managem2\nnpm install\ncp .env.example .env\nnpm run dev\n```', authorId: bob.id, lastEditorId: bob.id, isPublished: true, position: 2 },
  });
  await WikiRevision.findOrCreate({
    where: { pageId: wikiArch.id, revisionNumber: 1 },
    defaults: { id: uuidv4(), pageId: wikiArch.id, title: 'Architecture Overview', content: '# Architecture\n\nInitial version.', editorId: alice.id, revisionNumber: 1 },
  });
  console.log('  ✓ Wiki pages');

  // ─── STANDUPS ────────────────────────────────────────────────────────────────
  console.log('Seeding standups...');
  const standupDefs = [
    { user: bob, date: '2026-05-05', yesterday: 'Worked on WebSocket reconnect logic', today: 'Continue WEB-13 fix, review PR #78', blockers: null, mood: 'good' },
    { user: carol, date: '2026-05-05', yesterday: 'Completed accessibility audit (WEB-15)', today: 'Fix color contrast issues found in audit', blockers: null, mood: 'great' },
    { user: dave, date: '2026-05-05', yesterday: 'Tested WEB-14 unit tests coverage', today: 'More test coverage for auth service', blockers: 'Need access to staging environment', mood: 'okay' },
    { user: frank, date: '2026-05-05', yesterday: 'Set up Prometheus collectors', today: 'Grafana dashboard templates', blockers: null, mood: 'good' },
    { user: bob, date: '2026-05-06', yesterday: 'Found root cause of WS disconnect', today: 'Submit PR for WEB-13 fix', blockers: null, mood: 'great' },
    { user: carol, date: '2026-05-06', yesterday: 'Fixed button contrast issues', today: 'ARIA labels for modals', blockers: null, mood: 'good' },
  ];
  for (const def of standupDefs) {
    await Standup.findOrCreate({
      where: { projectId: webapp.id, userId: def.user.id, date: def.date },
      defaults: { id: uuidv4(), projectId: webapp.id, sprintId: sprint3.id, userId: def.user.id, date: def.date, yesterday: def.yesterday, today: def.today, blockers: def.blockers, mood: def.mood },
    });
  }
  console.log('  ✓ Standups');

  // ─── RETROSPECTIVES ──────────────────────────────────────────────────────────
  console.log('Seeding retrospectives...');
  const [retro1] = await Retrospective.findOrCreate({
    where: { projectId: webapp.id, sprintId: sprint2.id },
    defaults: { id: uuidv4(), projectId: webapp.id, sprintId: sprint2.id, title: 'Sprint 2 Retro', status: 'closed', createdById: alice.id },
  });
  const retroItems = [
    { retroId: retro1.id, category: 'went_well', content: 'Dashboard shipped ahead of schedule!', votes: 5, authorId: alice.id },
    { retroId: retro1.id, category: 'went_well', content: 'Great team collaboration on analytics charts', votes: 4, authorId: bob.id },
    { retroId: retro1.id, category: 'to_improve', content: 'PR reviews taking too long – need faster turnaround', votes: 3, authorId: carol.id },
    { retroId: retro1.id, category: 'to_improve', content: 'Estimation accuracy for frontend tasks', votes: 2, authorId: dave.id },
    { retroId: retro1.id, category: 'action_item', content: 'Set 24hr review SLA for PRs', votes: 4, authorId: alice.id },
    { retroId: retro1.id, category: 'action_item', content: 'Add frontend estimation guidelines to wiki', votes: 2, authorId: bob.id },
  ];
  for (const item of retroItems) {
    await RetroItem.findOrCreate({
      where: { retroId: item.retroId, content: item.content.substring(0, 30) },
      defaults: { id: uuidv4(), ...item },
    });
  }
  console.log('  ✓ Retrospectives');

  // ─── GOALS ───────────────────────────────────────────────────────────────────
  console.log('Seeding goals...');
  await Goal.findOrCreate({
    where: { projectId: webapp.id, title: 'Achieve 95% test coverage' },
    defaults: { id: uuidv4(), description: 'Increase unit + integration test coverage to 95%', status: 'active', dueDate: '2026-06-30', targetValue: 95, currentValue: 68, unit: '%', createdById: alice.id },
  });
  await Goal.findOrCreate({
    where: { projectId: webapp.id, title: 'Reduce page load time to < 2s' },
    defaults: { id: uuidv4(), description: 'Core Web Vitals: LCP < 2s on all main pages', status: 'active', dueDate: '2026-06-30', targetValue: 2000, currentValue: 3400, unit: 'ms', createdById: eve.id },
  });
  await Goal.findOrCreate({
    where: { projectId: webapp.id, title: 'Close all critical bugs pre-launch' },
    defaults: { id: uuidv4(), description: 'Zero open critical/high bugs at v1.0 GA date', status: 'active', dueDate: '2026-07-01', targetValue: 0, currentValue: 2, unit: 'open bugs', createdById: alice.id },
  });
  console.log('  ✓ Goals');

  // ─── TEST CASES ──────────────────────────────────────────────────────────────
  console.log('Seeding test cases...');
  const [tc1] = await TestCase.findOrCreate({
    where: { projectId: webapp.id, title: 'Login with valid credentials' },
    defaults: { id: uuidv4(), description: 'Verify user can login with correct email and password', steps: [{ step: 1, action: 'Navigate to /login' }, { step: 2, action: 'Enter valid email' }, { step: 3, action: 'Enter valid password' }, { step: 4, action: 'Click Login button' }], expectedResult: 'User is redirected to dashboard', type: 'manual', priority: 'critical', status: 'active', createdById: dave.id },
  });
  const [tc2] = await TestCase.findOrCreate({
    where: { projectId: webapp.id, title: 'Login with invalid credentials' },
    defaults: { id: uuidv4(), description: 'Verify error shown on invalid login', steps: [{ step: 1, action: 'Navigate to /login' }, { step: 2, action: 'Enter wrong password' }, { step: 3, action: 'Click Login' }], expectedResult: 'Error message: "Invalid credentials"', type: 'manual', priority: 'high', status: 'active', createdById: dave.id },
  });
  const [tc3] = await TestCase.findOrCreate({
    where: { projectId: webapp.id, title: 'Create new issue via API' },
    defaults: { id: uuidv4(), description: 'POST /issues creates issue and returns 201', steps: [{ step: 1, action: 'Send POST with valid payload' }, { step: 2, action: 'Check response' }], expectedResult: 'Status 201, issue ID in response', type: 'automated', priority: 'high', status: 'active', createdById: dave.id },
  });
  const [tc4] = await TestCase.findOrCreate({
    where: { projectId: webapp.id, title: 'Dashboard chart renders with data' },
    defaults: { id: uuidv4(), description: 'Verify analytics charts render with real data', steps: [{ step: 1, action: 'Log in as admin' }, { step: 2, action: 'Navigate to Reports' }, { step: 3, action: 'Check chart renders' }], expectedResult: 'All charts visible with correct data', type: 'manual', priority: 'medium', status: 'active', createdById: dave.id },
  });

  const [ts1] = await TestSuite.findOrCreate({
    where: { projectId: webapp.id, name: 'Authentication Suite' },
    defaults: { id: uuidv4(), description: 'All auth-related test cases', createdById: dave.id },
  });
  await TestSuiteCase.findOrCreate({ where: { testSuiteId: ts1.id, testCaseId: tc1.id }, defaults: {} });
  await TestSuiteCase.findOrCreate({ where: { testSuiteId: ts1.id, testCaseId: tc2.id }, defaults: {} });

  const [tr1] = await TestRun.findOrCreate({
    where: { projectId: webapp.id, name: 'Sprint 3 Regression Run' },
    defaults: { id: uuidv4(), sprintId: sprint3.id, status: 'running', environment: 'staging', startedAt: new Date('2026-05-01T09:00:00Z'), createdById: dave.id },
  });
  await TestResult.findOrCreate({
    where: { testRunId: tr1.id, testCaseId: tc1.id },
    defaults: { id: uuidv4(), status: 'passed', notes: 'Passed on Chrome, Firefox, Safari', executedById: dave.id, executedAt: new Date('2026-05-01T10:00:00Z') },
  });
  await TestResult.findOrCreate({
    where: { testRunId: tr1.id, testCaseId: tc2.id },
    defaults: { id: uuidv4(), status: 'passed', notes: 'Error message shown correctly', executedById: dave.id, executedAt: new Date('2026-05-01T10:30:00Z') },
  });
  await TestResult.findOrCreate({
    where: { testRunId: tr1.id, testCaseId: tc3.id },
    defaults: { id: uuidv4(), status: 'pending', executedById: null },
  });
  console.log('  ✓ Test cases + suites + run');

  // ─── CUSTOM FIELDS ────────────────────────────────────────────────────────────
  console.log('Seeding custom fields...');
  const [cfEnv] = await CustomField.findOrCreate({
    where: { projectId: webapp.id, name: 'Environment' },
    defaults: { id: uuidv4(), fieldType: 'select', options: ['development', 'staging', 'production'], required: false, position: 0 },
  });
  const [cfBrowser] = await CustomField.findOrCreate({
    where: { projectId: webapp.id, name: 'Affected Browser' },
    defaults: { id: uuidv4(), fieldType: 'multiselect', options: ['Chrome', 'Firefox', 'Safari', 'Edge'], required: false, position: 1 },
  });
  await CustomFieldValue.findOrCreate({
    where: { issueId: issueMap['WEB-11'].id, fieldId: cfEnv.id },
    defaults: { id: uuidv4(), value: 'production' },
  });
  await CustomFieldValue.findOrCreate({
    where: { issueId: issueMap['WEB-11'].id, fieldId: cfBrowser.id },
    defaults: { id: uuidv4(), value: ['Chrome', 'Firefox'] },
  });
  console.log('  ✓ Custom fields');

  // ─── WORKFLOW RULES ───────────────────────────────────────────────────────────
  console.log('Seeding workflow rules...');
  await WorkflowRule.findOrCreate({
    where: { projectId: webapp.id, name: 'Auto-assign to reporter on done' },
    defaults: { id: uuidv4(), trigger: 'status_changed', triggerConfig: { from: '*', to: 'done' }, action: 'notify', actionConfig: { target: 'reporter', message: 'Your issue has been resolved!' }, isActive: true, createdById: alice.id },
  });
  await WorkflowRule.findOrCreate({
    where: { projectId: webapp.id, name: 'Notify on critical priority' },
    defaults: { id: uuidv4(), trigger: 'priority_changed', triggerConfig: { to: 'critical' }, action: 'notify', actionConfig: { target: 'lead', message: 'Critical issue needs attention!' }, isActive: true, createdById: alice.id },
  });
  console.log('  ✓ Workflow rules');

  // ─── SAVED FILTERS ────────────────────────────────────────────────────────────
  console.log('Seeding saved filters...');
  await SavedFilter.findOrCreate({
    where: { userId: alice.id, name: 'My Open Issues' },
    defaults: { id: uuidv4(), projectId: webapp.id, filters: { assigneeId: alice.id, status: ['todo', 'in_progress'] }, isShared: false },
  });
  await SavedFilter.findOrCreate({
    where: { userId: bob.id, name: 'Critical Bugs' },
    defaults: { id: uuidv4(), projectId: webapp.id, filters: { type: 'bug', priority: 'critical' }, isShared: true },
  });
  console.log('  ✓ Saved filters');

  // ─── BOARD CONFIG ─────────────────────────────────────────────────────────────
  await BoardConfig.findOrCreate({
    where: { projectId: webapp.id },
    defaults: { id: uuidv4(), wipLimits: { in_progress: 5 }, swimlaneField: 'assignee', quickFilters: ['My Issues', 'Critical', 'Bugs'], columnOrder: ['todo', 'in_progress', 'in_review', 'done'] },
  });

  // ─── ISSUE LINKS ─────────────────────────────────────────────────────────────
  await IssueLink.findOrCreate({
    where: { sourceIssueId: issueMap['WEB-13'].id, targetIssueId: issueMap['WEB-1'].id },
    defaults: { id: uuidv4(), linkType: 'relates_to', createdById: bob.id },
  });
  await IssueLink.findOrCreate({
    where: { sourceIssueId: issueMap['WEB-11'].id, targetIssueId: issueMap['WEB-13'].id },
    defaults: { id: uuidv4(), linkType: 'blocks', createdById: alice.id },
  });

  // ─── NOTIFICATIONS ────────────────────────────────────────────────────────────
  console.log('Seeding notifications...');
  const notifDefs = [
    { userId: bob.id, actorId: alice.id, issueId: issueMap['WEB-13'].id, type: 'issue_assigned', title: 'You were assigned to WEB-13', message: 'Alice assigned you to "Add WebSocket reconnect logic"' },
    { userId: alice.id, actorId: bob.id, issueId: issueMap['WEB-1'].id, type: 'issue_commented', title: 'New comment on WEB-1', message: 'Bob commented on "Implement JWT authentication"' },
    { userId: carol.id, actorId: alice.id, issueId: issueMap['WEB-15'].id, type: 'issue_status_changed', title: 'WEB-15 status updated', message: 'Status changed to "in_review"' },
    { userId: bob.id, actorId: frank.id, issueId: issueMap['WEB-13'].id, type: 'mention', title: 'You were mentioned in WEB-13', message: '@bob can you look at the WebSocket issue?' },
    { userId: dave.id, actorId: alice.id, issueId: issueMap['WEB-14'].id, type: 'issue_assigned', title: 'You were assigned to WEB-14', message: 'Alice assigned you to "Write unit tests for auth service"' },
  ];
  for (const n of notifDefs) {
    await Notification.findOrCreate({
      where: { userId: n.userId, issueId: n.issueId, type: n.type },
      defaults: { id: uuidv4(), ...n, link: `/issues/${n.issueId}` },
    });
  }
  console.log('  ✓ Notifications');

  // ─── WATCHERS ─────────────────────────────────────────────────────────────────
  const watcherPairs = [
    { issueId: issueMap['WEB-13'].id, userId: alice.id },
    { issueId: issueMap['WEB-13'].id, userId: frank.id },
    { issueId: issueMap['WEB-13'].id, userId: eve.id },
    { issueId: issueMap['MOB-4'].id, userId: alice.id },
    { issueId: issueMap['MOB-4'].id, userId: bob.id },
  ];
  for (const wp of watcherPairs) {
    await Watcher.findOrCreate({ where: wp, defaults: {} });
  }

  // ─── ISSUE VOTES ─────────────────────────────────────────────────────────────
  await IssueVote.findOrCreate({ where: { issueId: issueMap['WEB-20'].id, userId: carol.id }, defaults: { id: uuidv4() } });
  await IssueVote.findOrCreate({ where: { issueId: issueMap['WEB-20'].id, userId: bob.id }, defaults: { id: uuidv4() } });
  await IssueVote.findOrCreate({ where: { issueId: issueMap['WEB-20'].id, userId: eve.id }, defaults: { id: uuidv4() } });

  // ─── ISSUE TEMPLATES ─────────────────────────────────────────────────────────
  await IssueTemplate.findOrCreate({
    where: { projectId: webapp.id, name: 'Bug Report' },
    defaults: { id: uuidv4(), description: '## Steps to Reproduce\n1. \n\n## Expected Behavior\n\n## Actual Behavior\n\n## Environment\n', type: 'bug', priority: 'medium', createdById: alice.id },
  });
  await IssueTemplate.findOrCreate({
    where: { projectId: webapp.id, name: 'Feature Request' },
    defaults: { id: uuidv4(), description: '## Problem\n\n## Proposed Solution\n\n## Acceptance Criteria\n- [ ] \n', type: 'story', priority: 'medium', createdById: eve.id },
  });

  // ─── CUSTOM ROLES ────────────────────────────────────────────────────────────
  await CustomRole.findOrCreate({
    where: { organizationId: org.id, name: 'Release Manager' },
    defaults: { id: uuidv4(), description: 'Manages releases and deployments', permissions: ['release:create', 'release:update', 'release:publish', 'sprint:complete'], color: '#f97316' },
  });

  // ─── API TOKENS ─────────────────────────────────────────────────────────────
  const apiTokenDefs = [
    { userId: alice.id, organizationId: org.id, name: 'Alice CLI Token', rawToken: 'mgm_alice_demo_token' },
    { userId: superAdmin.id, organizationId: null, name: 'Super Admin Automation', rawToken: 'mgm_superadmin_demo_token' },
  ];
  for (const def of apiTokenDefs) {
    const tokenHash = crypto.createHash('sha256').update(def.rawToken).digest('hex');
    await ApiToken.findOrCreate({
      where: { userId: def.userId, name: def.name },
      defaults: {
        id: uuidv4(),
        userId: def.userId,
        organizationId: def.organizationId,
        name: def.name,
        tokenHash,
        tokenPrefix: def.rawToken.slice(0, 8),
        scopes: ['read', 'write'],
        expiresAt: null,
        isActive: true,
      },
    });
  }

  // ─── PROJECT STATUSES ────────────────────────────────────────────────────────
  const statusDefs = [
    { name: 'Todo', color: '#6B7280', category: 'todo', position: 0, isDefault: true },
    { name: 'In Progress', color: '#3b82f6', category: 'in_progress', position: 1, isDefault: false },
    { name: 'In Review', color: '#f59e0b', category: 'in_progress', position: 2, isDefault: false },
    { name: 'Done', color: '#22c55e', category: 'done', position: 3, isDefault: false },
    { name: 'Blocked', color: '#ef4444', category: 'in_progress', position: 4, isDefault: false },
  ];
  for (const sd of statusDefs) {
    await ProjectStatus.findOrCreate({
      where: { projectId: webapp.id, name: sd.name },
      defaults: { id: uuidv4(), projectId: webapp.id, ...sd },
    });
  }

  // ─── PROJECT ISSUE TYPES ───────────────────────────────────────────────────
  const issueTypeDefs = [
    { name: 'Customer Request', icon: 'service_request', color: '#2563EB', description: 'Externally requested work item', isDefault: false },
    { name: 'Technical Debt', icon: 'improvement', color: '#7C3AED', description: 'Refactoring or maintainability work', isDefault: false },
    { name: 'Spike', icon: 'spike', color: '#F59E0B', description: 'Time-boxed research task', isDefault: true },
  ];
  for (const typeDef of issueTypeDefs) {
    await ProjectIssueType.findOrCreate({
      where: { projectId: webapp.id, name: typeDef.name },
      defaults: { id: uuidv4(), projectId: webapp.id, ...typeDef },
    });
  }

  // ─── SLA RULES ───────────────────────────────────────────────────────────────
  console.log('Seeding SLA rules...');
  const [slaCritical] = await SlaRule.findOrCreate({
    where: { projectId: webapp.id, name: 'Critical Bug SLA' },
    defaults: { id: uuidv4(), priority: 'critical', responseTimeHours: 1, resolutionTimeHours: 4, escalateToId: alice.id, isActive: true },
  });
  const [slaHigh] = await SlaRule.findOrCreate({
    where: { projectId: webapp.id, name: 'High Priority SLA' },
    defaults: { id: uuidv4(), priority: 'high', responseTimeHours: 4, resolutionTimeHours: 24, escalateToId: alice.id, isActive: true },
  });
  await SlaRule.findOrCreate({
    where: { projectId: webapp.id, name: 'General SLA' },
    defaults: { id: uuidv4(), priority: 'any', responseTimeHours: 8, resolutionTimeHours: 72, isActive: true },
  });
  console.log('  ✓ SLA rules');

  // ─── SLA TIMERS ──────────────────────────────────────────────────────────────
  await SlaTimer.findOrCreate({
    where: { issueId: issueMap['WEB-13'].id, slaRuleId: slaCritical.id, type: 'resolution' },
    defaults: { id: uuidv4(), dueAt: new Date(Date.now() - 2 * 60 * 60 * 1000), breachedAt: new Date(Date.now() - 1 * 60 * 60 * 1000), status: 'breached' },
  });
  await SlaTimer.findOrCreate({
    where: { issueId: issueMap['MOB-4'].id, slaRuleId: slaCritical.id, type: 'response' },
    defaults: { id: uuidv4(), dueAt: new Date(Date.now() + 30 * 60 * 1000), status: 'active' },
  });

  // ─── APPROVAL STEPS ──────────────────────────────────────────────────────────
  console.log('Seeding approval steps...');
  await ApprovalStep.findOrCreate({
    where: { issueId: issueMap['WEB-17'].id, approverId: alice.id },
    defaults: { id: uuidv4(), stepNumber: 1, status: 'pending' },
  });
  await ApprovalStep.findOrCreate({
    where: { issueId: issueMap['WEB-17'].id, approverId: frank.id },
    defaults: { id: uuidv4(), stepNumber: 2, status: 'pending' },
  });
  await ApprovalStep.findOrCreate({
    where: { issueId: issueMap['WEB-15'].id, approverId: alice.id },
    defaults: { id: uuidv4(), stepNumber: 1, status: 'approved', comment: 'WCAG audit looks thorough, good work!', decidedAt: new Date() },
  });
  console.log('  ✓ Approval steps');

  // ─── ORG INTEGRATIONS ────────────────────────────────────────────────────────
  console.log('Seeding integrations...');
  await OrgIntegration.findOrCreate({
    where: { organizationId: org.id, name: 'GitHub Webhook' },
    defaults: { id: uuidv4(), type: 'github', url: 'https://github.com/acme-corp/webapp', events: ['push', 'pull_request', 'pull_request_review'], isActive: true, createdById: alice.id },
  });
  await OrgIntegration.findOrCreate({
    where: { organizationId: org.id, name: 'Slack Notifications' },
    defaults: { id: uuidv4(), type: 'slack', url: 'https://hooks.slack.com/services/T00000/B00000/XXXXXXXX', events: ['issue_created', 'sprint_started', 'sprint_completed'], isActive: true, createdById: alice.id },
  });
  console.log('  ✓ Integrations');

  // ─── AUDIT LOGS ───────────────────────────────────────────────────────────────
  await AuditLog.create({ id: uuidv4(), userId: superAdmin.id, organizationId: org.id, action: 'ORG_CREATED', entity: 'Organization', entityId: org.id, details: { name: 'Acme Corp' }, ipAddress: '127.0.0.1', level: 'info' });
  await AuditLog.create({ id: uuidv4(), userId: alice.id, organizationId: org.id, action: 'PROJECT_CREATED', entity: 'Project', entityId: webapp.id, details: { name: 'Web Application', key: 'WEB' }, ipAddress: '192.168.1.101', level: 'info' });
  await AuditLog.create({ id: uuidv4(), userId: alice.id, organizationId: org.id, action: 'MEMBER_INVITED', entity: 'OrganizationMember', entityId: bob.id, details: { email: 'bob@managem.dev', role: 'admin' }, ipAddress: '192.168.1.101', level: 'info' });

  // ─── SYSTEM SETTINGS ─────────────────────────────────────────────────────────
  await SystemSetting.findOrCreate({ where: { category: 'general', key: 'app_name' }, defaults: { id: uuidv4(), value: 'Managem', description: 'Application name', isPublic: true } });
  await SystemSetting.findOrCreate({ where: { category: 'general', key: 'allow_registration' }, defaults: { id: uuidv4(), value: true, description: 'Allow new user registration', isPublic: false } });
  await SystemSetting.findOrCreate({ where: { category: 'limits', key: 'max_file_upload_mb' }, defaults: { id: uuidv4(), value: 25, description: 'Maximum file upload size in MB', isPublic: false } });
  await SystemSetting.findOrCreate({ where: { category: 'email', key: 'from_address' }, defaults: { id: uuidv4(), value: 'noreply@managem.dev', description: 'Email from address', isPublic: false } });

  console.log('\n🎉 Seed complete!\n');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('DEMO USERS');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  const userList = [
    { email: 'superadmin@managem.dev', password: 'SuperAdmin123!', role: 'Platform Super Admin' },
    { email: 'alice@managem.dev',      password: 'Alice123!',      role: 'Org Owner / Engineering Manager' },
    { email: 'bob@managem.dev',        password: 'Bob123!',        role: 'Org Admin / Senior Developer' },
    { email: 'carol@managem.dev',      password: 'Carol123!',      role: 'Org Member / Frontend Developer' },
    { email: 'dave@managem.dev',       password: 'Dave123!',       role: 'Org Member / QA Engineer' },
    { email: 'eve@managem.dev',        password: 'Eve123!',        role: 'Org Member / Product Manager' },
    { email: 'frank@managem.dev',      password: 'Frank123!',      role: 'Org Member / DevOps Engineer' },
    { email: 'viewer@managem.dev',     password: 'Viewer123!',     role: 'Org Viewer / Stakeholder' },
  ];
  userList.forEach(u => console.log(`  ${u.email.padEnd(32)} ${u.password.padEnd(18)} ${u.role}`));
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
}

seed().then(() => process.exit(0)).catch(e => { console.error('Seed failed:', e); process.exit(1); });
