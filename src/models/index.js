const sequelize = require('../config/database');
const { DataTypes } = require('sequelize');

// ─── MODELS ────────────────────────────────────────────────────────────────────

const User = sequelize.define('User', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  email: { type: DataTypes.STRING, unique: true, allowNull: false, validate: { isEmail: true } },
  password: { type: DataTypes.STRING, allowNull: false },
  name: { type: DataTypes.STRING, allowNull: false },
  username: { type: DataTypes.STRING, unique: true, allowNull: false },
  avatar: { type: DataTypes.STRING, defaultValue: null },
  bio: { type: DataTypes.TEXT, defaultValue: null },
  timezone: { type: DataTypes.STRING, defaultValue: 'UTC' },
  isActive: { type: DataTypes.BOOLEAN, defaultValue: true },
  lastLogin: { type: DataTypes.DATE, defaultValue: null },
  role: { type: DataTypes.ENUM('user', 'admin', 'super_admin'), defaultValue: 'user' },
  isSuspended: { type: DataTypes.BOOLEAN, defaultValue: false },
  suspendedReason: { type: DataTypes.TEXT, defaultValue: null },
  mfaEnabled: { type: DataTypes.BOOLEAN, defaultValue: false },
  mfaSecret: { type: DataTypes.STRING, defaultValue: null },
  passwordResetToken: { type: DataTypes.STRING, defaultValue: null },
  passwordResetExpires: { type: DataTypes.DATE, defaultValue: null },
  jobTitle: { type: DataTypes.STRING, defaultValue: null },
  department: { type: DataTypes.STRING, defaultValue: null },
}, {
  tableName: 'users',
  defaultScope: { attributes: { exclude: ['password', 'mfaSecret', 'passwordResetToken'] } },
  scopes: { withPassword: { attributes: {} } },
});

const Organization = sequelize.define('Organization', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  name: { type: DataTypes.STRING, allowNull: false },
  slug: { type: DataTypes.STRING, unique: true, allowNull: false },
  description: { type: DataTypes.TEXT, defaultValue: null },
  logo: { type: DataTypes.STRING, defaultValue: null },
  website: { type: DataTypes.STRING, defaultValue: null },
  plan: { type: DataTypes.ENUM('free', 'premium', 'enterprise'), defaultValue: 'free' },
  ownerId: { type: DataTypes.UUID, allowNull: false },
  isSuspended: { type: DataTypes.BOOLEAN, defaultValue: false },
  suspendedAt: { type: DataTypes.DATE, defaultValue: null },
  suspendedReason: { type: DataTypes.TEXT, defaultValue: null },
  maxMembers: { type: DataTypes.INTEGER, defaultValue: 10 },
  maxProjects: { type: DataTypes.INTEGER, defaultValue: 5 },
  storageUsed: { type: DataTypes.BIGINT, defaultValue: 0 },
  storageLimit: { type: DataTypes.BIGINT, defaultValue: 1073741824 }, // 1GB
  timezone: { type: DataTypes.STRING, defaultValue: 'UTC' },
  domains: { type: DataTypes.JSON, defaultValue: [] },
  workingDays: { type: DataTypes.JSON, defaultValue: [1, 2, 3, 4, 5] },
  holidays: { type: DataTypes.JSON, defaultValue: [] },
  branding: { type: DataTypes.JSON, defaultValue: {} },
}, { tableName: 'organizations' });

const OrganizationMember = sequelize.define('OrganizationMember', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  organizationId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
  role: { type: DataTypes.ENUM('owner', 'admin', 'member', 'viewer'), defaultValue: 'member' },
  isSuspended: { type: DataTypes.BOOLEAN, defaultValue: false },
  suspendedAt: { type: DataTypes.DATE, defaultValue: null },
  suspendedReason: { type: DataTypes.TEXT, defaultValue: null },
}, { tableName: 'organization_members' });

const Project = sequelize.define('Project', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  organizationId: { type: DataTypes.UUID, allowNull: false },
  name: { type: DataTypes.STRING, allowNull: false },
  key: { type: DataTypes.STRING(10), allowNull: false },
  description: { type: DataTypes.TEXT, defaultValue: null },
  type: { type: DataTypes.ENUM('scrum', 'kanban', 'software', 'business', 'ops'), defaultValue: 'scrum' },
  status: { type: DataTypes.ENUM('active', 'archived'), defaultValue: 'active' },
  leadId: { type: DataTypes.UUID, defaultValue: null },
  avatar: { type: DataTypes.STRING, defaultValue: null },
  color: { type: DataTypes.STRING, defaultValue: '#0052CC' },
  isPrivate: { type: DataTypes.BOOLEAN, defaultValue: false },
  category: { type: DataTypes.STRING, defaultValue: null },
  budget: { type: DataTypes.DECIMAL(12, 2), defaultValue: null },
  budgetSpent: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  shareToken: { type: DataTypes.UUID, defaultValue: null, unique: true },
}, { tableName: 'projects' });

const ProjectMember = sequelize.define('ProjectMember', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  projectId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
  role: { type: DataTypes.ENUM('admin', 'member', 'viewer'), defaultValue: 'member' },
}, { tableName: 'project_members' });

const Epic = sequelize.define('Epic', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  projectId: { type: DataTypes.UUID, allowNull: false },
  name: { type: DataTypes.STRING, allowNull: false },
  description: { type: DataTypes.TEXT, defaultValue: null },
  color: { type: DataTypes.STRING, defaultValue: '#8777D9' },
  startDate: { type: DataTypes.DATEONLY, defaultValue: null },
  endDate: { type: DataTypes.DATEONLY, defaultValue: null },
  status: { type: DataTypes.ENUM('todo', 'in_progress', 'done'), defaultValue: 'todo' },
  createdById: { type: DataTypes.UUID, allowNull: false },
}, { tableName: 'epics' });

const Sprint = sequelize.define('Sprint', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  projectId: { type: DataTypes.UUID, allowNull: false },
  name: { type: DataTypes.STRING, allowNull: false },
  goal: { type: DataTypes.TEXT, defaultValue: null },
  startDate: { type: DataTypes.DATEONLY, defaultValue: null },
  endDate: { type: DataTypes.DATEONLY, defaultValue: null },
  status: { type: DataTypes.ENUM('planning', 'active', 'completed'), defaultValue: 'planning' },
  capacity: { type: DataTypes.INTEGER, defaultValue: null, comment: 'story points capacity' },
  completedPoints: { type: DataTypes.INTEGER, defaultValue: 0 },
  createdById: { type: DataTypes.UUID, allowNull: false },
}, { tableName: 'sprints' });

const Issue = sequelize.define('Issue', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  projectId: { type: DataTypes.UUID, allowNull: false },
  sprintId: { type: DataTypes.UUID, defaultValue: null },
  epicId: { type: DataTypes.UUID, defaultValue: null },
  parentId: { type: DataTypes.UUID, defaultValue: null },
  reporterId: { type: DataTypes.UUID, allowNull: false },
  assigneeId: { type: DataTypes.UUID, defaultValue: null },
  title: { type: DataTypes.STRING, allowNull: false },
  description: { type: DataTypes.TEXT, defaultValue: null },
  type: { type: DataTypes.ENUM('epic', 'story', 'task', 'bug', 'subtask', 'spike', 'incident', 'service_request', 'improvement', 'change_request'), defaultValue: 'task' },
  status: { type: DataTypes.ENUM('todo', 'in_progress', 'in_review', 'done', 'cancelled'), defaultValue: 'todo' },
  priority: { type: DataTypes.ENUM('critical', 'high', 'medium', 'low', 'none'), defaultValue: 'medium' },
  storyPoints: { type: DataTypes.INTEGER, defaultValue: null },
  originalEstimate: { type: DataTypes.INTEGER, defaultValue: null, comment: 'minutes' },
  timeSpent: { type: DataTypes.INTEGER, defaultValue: 0, comment: 'minutes' },
  dueDate: { type: DataTypes.DATEONLY, defaultValue: null },
  position: { type: DataTypes.FLOAT, defaultValue: 0 },
  isArchived: { type: DataTypes.BOOLEAN, defaultValue: false },
  issueKey: { type: DataTypes.STRING, defaultValue: null },
  milestoneId: { type: DataTypes.UUID, defaultValue: null },
  releaseId: { type: DataTypes.UUID, defaultValue: null },
  reviewStatus: { type: DataTypes.ENUM('none', 'pending', 'approved', 'changes_requested'), defaultValue: 'none' },
  reviewerId: { type: DataTypes.UUID, defaultValue: null },
  acceptanceCriteria: { type: DataTypes.TEXT, defaultValue: null },
  businessValue: { type: DataTypes.INTEGER, defaultValue: null },
  severity: { type: DataTypes.ENUM('critical', 'high', 'medium', 'low', 'none'), defaultValue: 'none' },
  environment: { type: DataTypes.STRING, defaultValue: null },
}, { tableName: 'issues' });

const Comment = sequelize.define('Comment', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  issueId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
  content: { type: DataTypes.TEXT, allowNull: false },
  isEdited: { type: DataTypes.BOOLEAN, defaultValue: false },
  isInternal: { type: DataTypes.BOOLEAN, defaultValue: false },
  parentId: { type: DataTypes.UUID, defaultValue: null },
}, { tableName: 'comments' });

const Attachment = sequelize.define('Attachment', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  issueId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
  filename: { type: DataTypes.STRING, allowNull: false },
  originalName: { type: DataTypes.STRING, allowNull: false },
  mimetype: { type: DataTypes.STRING, allowNull: false },
  size: { type: DataTypes.INTEGER, allowNull: false },
  url: { type: DataTypes.STRING, allowNull: false },
  version: { type: DataTypes.INTEGER, defaultValue: 1 },
  parentAttachmentId: { type: DataTypes.UUID, defaultValue: null },
}, { tableName: 'attachments' });

const Label = sequelize.define('Label', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  projectId: { type: DataTypes.UUID, allowNull: false },
  name: { type: DataTypes.STRING, allowNull: false },
  color: { type: DataTypes.STRING, defaultValue: '#0052CC' },
  description: { type: DataTypes.STRING, defaultValue: null },
}, { tableName: 'labels' });

const IssueLabel = sequelize.define('IssueLabel', {
  issueId: { type: DataTypes.UUID, allowNull: false },
  labelId: { type: DataTypes.UUID, allowNull: false },
}, { tableName: 'issue_labels', timestamps: false });

const Activity = sequelize.define('Activity', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  issueId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
  type: {
    type: DataTypes.ENUM(
      'created', 'updated', 'status_changed', 'priority_changed',
      'assigned', 'unassigned', 'commented', 'attachment_added',
      'sprint_changed', 'epic_changed', 'label_added', 'label_removed',
      'due_date_set', 'story_points_updated', 'title_updated', 'description_updated'
    ),
    allowNull: false,
  },
  field: { type: DataTypes.STRING, defaultValue: null },
  oldValue: { type: DataTypes.TEXT, defaultValue: null },
  newValue: { type: DataTypes.TEXT, defaultValue: null },
}, { tableName: 'activities', updatedAt: false });

const Notification = sequelize.define('Notification', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false },
  actorId: { type: DataTypes.UUID, defaultValue: null },
  issueId: { type: DataTypes.UUID, defaultValue: null },
  type: {
    type: DataTypes.ENUM(
      'issue_assigned', 'issue_commented', 'issue_status_changed',
      'issue_priority_changed', 'mention', 'sprint_started', 'sprint_completed',
      'project_invite'
    ),
    allowNull: false,
  },
  title: { type: DataTypes.STRING, allowNull: false },
  message: { type: DataTypes.TEXT, defaultValue: null },
  isRead: { type: DataTypes.BOOLEAN, defaultValue: false },
  link: { type: DataTypes.STRING, defaultValue: null },
}, { tableName: 'notifications', updatedAt: false });

const Watcher = sequelize.define('Watcher', {
  issueId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
}, { tableName: 'watchers', timestamps: false });

// ─── NEW MODELS ─────────────────────────────────────────────────────────────────

const AuditLog = sequelize.define('AuditLog', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, defaultValue: null },
  organizationId: { type: DataTypes.UUID, defaultValue: null },
  action: { type: DataTypes.STRING, allowNull: false },
  entity: { type: DataTypes.STRING, defaultValue: null },
  entityId: { type: DataTypes.STRING, defaultValue: null },
  details: { type: DataTypes.JSON, defaultValue: {} },
  ipAddress: { type: DataTypes.STRING, defaultValue: null },
  userAgent: { type: DataTypes.STRING, defaultValue: null },
  level: { type: DataTypes.ENUM('info', 'warning', 'error', 'critical'), defaultValue: 'info' },
}, { tableName: 'audit_logs', updatedAt: false });

const SystemSetting = sequelize.define('SystemSetting', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  category: { type: DataTypes.STRING, allowNull: false },
  key: { type: DataTypes.STRING, allowNull: false },
  value: { type: DataTypes.JSON, defaultValue: null },
  description: { type: DataTypes.TEXT, defaultValue: null },
  isPublic: { type: DataTypes.BOOLEAN, defaultValue: false },
}, { tableName: 'system_settings', indexes: [{ unique: true, fields: ['category', 'key'] }] });

const WikiPage = sequelize.define('WikiPage', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  projectId: { type: DataTypes.UUID, allowNull: false },
  parentId: { type: DataTypes.UUID, defaultValue: null },
  title: { type: DataTypes.STRING, allowNull: false },
  slug: { type: DataTypes.STRING, allowNull: false },
  content: { type: DataTypes.TEXT, defaultValue: '' },
  authorId: { type: DataTypes.UUID, allowNull: false },
  lastEditorId: { type: DataTypes.UUID, defaultValue: null },
  isPublished: { type: DataTypes.BOOLEAN, defaultValue: true },
  position: { type: DataTypes.INTEGER, defaultValue: 0 },
}, { tableName: 'wiki_pages' });

const TimeLog = sequelize.define('TimeLog', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  issueId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
  minutes: { type: DataTypes.INTEGER, allowNull: false },
  description: { type: DataTypes.TEXT, defaultValue: null },
  loggedDate: { type: DataTypes.DATEONLY, allowNull: false },
  isBillable: { type: DataTypes.BOOLEAN, defaultValue: false },
}, { tableName: 'time_logs' });

const CustomField = sequelize.define('CustomField', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  projectId: { type: DataTypes.UUID, allowNull: false },
  name: { type: DataTypes.STRING, allowNull: false },
  fieldType: { type: DataTypes.ENUM('text', 'number', 'date', 'select', 'multiselect', 'url', 'checkbox'), defaultValue: 'text' },
  options: { type: DataTypes.JSON, defaultValue: [] },
  required: { type: DataTypes.BOOLEAN, defaultValue: false },
  position: { type: DataTypes.INTEGER, defaultValue: 0 },
}, { tableName: 'custom_fields' });

const CustomFieldValue = sequelize.define('CustomFieldValue', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  issueId: { type: DataTypes.UUID, allowNull: false },
  fieldId: { type: DataTypes.UUID, allowNull: false },
  value: { type: DataTypes.JSON, defaultValue: null },
}, { tableName: 'custom_field_values' });

const WorkflowRule = sequelize.define('WorkflowRule', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  projectId: { type: DataTypes.UUID, allowNull: false },
  name: { type: DataTypes.STRING, allowNull: false },
  trigger: { type: DataTypes.STRING, allowNull: false },
  triggerConfig: { type: DataTypes.JSON, defaultValue: {} },
  action: { type: DataTypes.STRING, allowNull: false },
  actionConfig: { type: DataTypes.JSON, defaultValue: {} },
  isActive: { type: DataTypes.BOOLEAN, defaultValue: true },
  createdById: { type: DataTypes.UUID, allowNull: false },
}, { tableName: 'workflow_rules' });

// ─── MILESTONE MODEL ─────────────────────────────────────────────────────────

const Milestone = sequelize.define('Milestone', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  projectId: { type: DataTypes.UUID, allowNull: false },
  title: { type: DataTypes.STRING, allowNull: false },
  description: { type: DataTypes.TEXT, defaultValue: null },
  dueDate: { type: DataTypes.DATEONLY, defaultValue: null },
  status: { type: DataTypes.ENUM('open', 'closed'), defaultValue: 'open' },
  createdById: { type: DataTypes.UUID, allowNull: false },
}, { tableName: 'milestones' });

// ─── RELEASE MODEL ────────────────────────────────────────────────────────────

const Release = sequelize.define('Release', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  projectId: { type: DataTypes.UUID, allowNull: false },
  name: { type: DataTypes.STRING, allowNull: false },
  description: { type: DataTypes.TEXT, defaultValue: null },
  version: { type: DataTypes.STRING, defaultValue: null },
  releaseDate: { type: DataTypes.DATEONLY, defaultValue: null },
  status: { type: DataTypes.ENUM('draft', 'released', 'archived'), defaultValue: 'draft' },
  createdById: { type: DataTypes.UUID, allowNull: false },
}, { tableName: 'releases' });

// ─── ISSUE LINK MODEL ─────────────────────────────────────────────────────────

const IssueLink = sequelize.define('IssueLink', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  sourceIssueId: { type: DataTypes.UUID, allowNull: false },
  targetIssueId: { type: DataTypes.UUID, allowNull: false },
  linkType: {
    type: DataTypes.ENUM('blocks', 'blocked_by', 'relates_to', 'duplicates', 'duplicated_by', 'cloned_from'),
    defaultValue: 'relates_to',
  },
  createdById: { type: DataTypes.UUID, allowNull: false },
}, { tableName: 'issue_links' });

// ─── TEAM MODELS ─────────────────────────────────────────────────────────────

const Team = sequelize.define('Team', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  organizationId: { type: DataTypes.UUID, allowNull: false },
  name: { type: DataTypes.STRING, allowNull: false },
  description: { type: DataTypes.TEXT, defaultValue: null },
  color: { type: DataTypes.STRING, defaultValue: '#0052CC' },
  createdById: { type: DataTypes.UUID, allowNull: false },
}, { tableName: 'teams' });

const TeamMember = sequelize.define('TeamMember', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  teamId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
  role: { type: DataTypes.ENUM('lead', 'member'), defaultValue: 'member' },
}, { tableName: 'team_members' });

// ─── AGILE CEREMONY MODELS ────────────────────────────────────────────────────

const Standup = sequelize.define('Standup', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  projectId: { type: DataTypes.UUID, allowNull: false },
  sprintId: { type: DataTypes.UUID, defaultValue: null },
  userId: { type: DataTypes.UUID, allowNull: false },
  date: { type: DataTypes.DATEONLY, allowNull: false },
  yesterday: { type: DataTypes.TEXT, defaultValue: null },
  today: { type: DataTypes.TEXT, defaultValue: null },
  blockers: { type: DataTypes.TEXT, defaultValue: null },
  mood: { type: DataTypes.ENUM('great', 'good', 'okay', 'bad', 'blocked'), defaultValue: 'good' },
}, { tableName: 'standups' });

const Retrospective = sequelize.define('Retrospective', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  projectId: { type: DataTypes.UUID, allowNull: false },
  sprintId: { type: DataTypes.UUID, defaultValue: null },
  title: { type: DataTypes.STRING, allowNull: false },
  status: { type: DataTypes.ENUM('open', 'closed'), defaultValue: 'open' },
  createdById: { type: DataTypes.UUID, allowNull: false },
}, { tableName: 'retrospectives' });

const RetroItem = sequelize.define('RetroItem', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  retroId: { type: DataTypes.UUID, allowNull: false },
  category: { type: DataTypes.ENUM('went_well', 'to_improve', 'action_item'), allowNull: false },
  content: { type: DataTypes.TEXT, allowNull: false },
  votes: { type: DataTypes.INTEGER, defaultValue: 0 },
  authorId: { type: DataTypes.UUID, allowNull: false },
}, { tableName: 'retro_items' });

// ─── VCS INTEGRATION MODELS ───────────────────────────────────────────────────

const VcsLink = sequelize.define('VcsLink', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  issueId: { type: DataTypes.UUID, allowNull: false },
  type: { type: DataTypes.ENUM('commit', 'pull_request', 'branch'), allowNull: false },
  title: { type: DataTypes.STRING, defaultValue: null },
  url: { type: DataTypes.STRING, allowNull: false },
  sha: { type: DataTypes.STRING(40), defaultValue: null },
  status: { type: DataTypes.ENUM('open', 'merged', 'closed', 'pending', 'success', 'failed', 'unknown'), defaultValue: 'unknown' },
  provider: { type: DataTypes.ENUM('github', 'gitlab', 'bitbucket', 'other'), defaultValue: 'other' },
  createdById: { type: DataTypes.UUID, allowNull: false },
}, { tableName: 'vcs_links' });

// ─── ISSUE INTERACTION MODELS ─────────────────────────────────────────────────

const IssueVote = sequelize.define('IssueVote', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  issueId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
}, { tableName: 'issue_votes', indexes: [{ unique: true, fields: ['issueId', 'userId'] }] });

// ─── SAVED FILTER MODEL ───────────────────────────────────────────────────────

const SavedFilter = sequelize.define('SavedFilter', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false },
  projectId: { type: DataTypes.UUID, defaultValue: null },
  name: { type: DataTypes.STRING, allowNull: false },
  filters: { type: DataTypes.JSON, defaultValue: {} },
  isShared: { type: DataTypes.BOOLEAN, defaultValue: false },
}, { tableName: 'saved_filters' });

// ─── BOARD CONFIG MODEL ───────────────────────────────────────────────────────

const BoardConfig = sequelize.define('BoardConfig', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  projectId: { type: DataTypes.UUID, allowNull: false, unique: true },
  wipLimits: { type: DataTypes.JSON, defaultValue: {} },
  swimlaneField: { type: DataTypes.ENUM('none', 'assignee', 'priority', 'epic', 'type'), defaultValue: 'none' },
  quickFilters: { type: DataTypes.JSON, defaultValue: [] },
  columnOrder: { type: DataTypes.JSON, defaultValue: [] },
  hiddenColumns: { type: DataTypes.JSON, defaultValue: [] },
}, { tableName: 'board_configs' });

// ─── GOAL MODEL ──────────────────────────────────────────────────────────────

const Goal = sequelize.define('Goal', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  projectId: { type: DataTypes.UUID, allowNull: false },
  title: { type: DataTypes.STRING, allowNull: false },
  description: { type: DataTypes.TEXT, defaultValue: null },
  status: { type: DataTypes.ENUM('active', 'completed', 'cancelled'), defaultValue: 'active' },
  dueDate: { type: DataTypes.DATEONLY, defaultValue: null },
  targetValue: { type: DataTypes.INTEGER, defaultValue: null },
  currentValue: { type: DataTypes.INTEGER, defaultValue: 0 },
  unit: { type: DataTypes.STRING, defaultValue: null },
  createdById: { type: DataTypes.UUID, allowNull: false },
}, { tableName: 'goals' });

const IssueTemplate = sequelize.define('IssueTemplate', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  projectId: { type: DataTypes.UUID, allowNull: false },
  name: { type: DataTypes.STRING, allowNull: false },
  description: { type: DataTypes.TEXT, defaultValue: null },
  type: { type: DataTypes.STRING, defaultValue: 'task' },
  priority: { type: DataTypes.STRING, defaultValue: 'medium' },
  storyPoints: { type: DataTypes.INTEGER, defaultValue: null },
  acceptanceCriteria: { type: DataTypes.TEXT, defaultValue: null },
  labelIds: { type: DataTypes.JSON, defaultValue: [] },
  createdById: { type: DataTypes.UUID, allowNull: false },
}, { tableName: 'issue_templates' });

// ─── QA MODELS ────────────────────────────────────────────────────────────────

const TestCase = sequelize.define('TestCase', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  projectId: { type: DataTypes.UUID, allowNull: false },
  title: { type: DataTypes.STRING, allowNull: false },
  description: { type: DataTypes.TEXT, defaultValue: null },
  steps: { type: DataTypes.JSON, defaultValue: [] },
  expectedResult: { type: DataTypes.TEXT, defaultValue: null },
  type: { type: DataTypes.ENUM('manual', 'automated'), defaultValue: 'manual' },
  priority: { type: DataTypes.ENUM('critical', 'high', 'medium', 'low'), defaultValue: 'medium' },
  status: { type: DataTypes.ENUM('active', 'draft', 'deprecated'), defaultValue: 'draft' },
  createdById: { type: DataTypes.UUID, allowNull: false },
}, { tableName: 'test_cases' });

const TestSuite = sequelize.define('TestSuite', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  projectId: { type: DataTypes.UUID, allowNull: false },
  name: { type: DataTypes.STRING, allowNull: false },
  description: { type: DataTypes.TEXT, defaultValue: null },
  createdById: { type: DataTypes.UUID, allowNull: false },
}, { tableName: 'test_suites' });

const TestSuiteCase = sequelize.define('TestSuiteCase', {
  testSuiteId: { type: DataTypes.UUID, allowNull: false },
  testCaseId: { type: DataTypes.UUID, allowNull: false },
}, { tableName: 'test_suite_cases', timestamps: false });

const TestRun = sequelize.define('TestRun', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  projectId: { type: DataTypes.UUID, allowNull: false },
  sprintId: { type: DataTypes.UUID, defaultValue: null },
  name: { type: DataTypes.STRING, allowNull: false },
  status: { type: DataTypes.ENUM('planning', 'running', 'completed'), defaultValue: 'planning' },
  environment: { type: DataTypes.STRING, defaultValue: null },
  startedAt: { type: DataTypes.DATE, defaultValue: null },
  completedAt: { type: DataTypes.DATE, defaultValue: null },
  createdById: { type: DataTypes.UUID, allowNull: false },
}, { tableName: 'test_runs' });

const TestResult = sequelize.define('TestResult', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  testRunId: { type: DataTypes.UUID, allowNull: false },
  testCaseId: { type: DataTypes.UUID, allowNull: false },
  status: { type: DataTypes.ENUM('pending', 'passed', 'failed', 'skipped', 'blocked'), defaultValue: 'pending' },
  notes: { type: DataTypes.TEXT, defaultValue: null },
  executedById: { type: DataTypes.UUID, defaultValue: null },
  executedAt: { type: DataTypes.DATE, defaultValue: null },
}, { tableName: 'test_results' });

// ─── API TOKEN MODEL ──────────────────────────────────────────────────────────

const ApiToken = sequelize.define('ApiToken', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false },
  organizationId: { type: DataTypes.UUID, defaultValue: null },
  name: { type: DataTypes.STRING, allowNull: false },
  tokenHash: { type: DataTypes.STRING, allowNull: false },
  tokenPrefix: { type: DataTypes.STRING(8), allowNull: false },
  scopes: { type: DataTypes.JSON, defaultValue: ['read'] },
  expiresAt: { type: DataTypes.DATE, defaultValue: null },
  lastUsedAt: { type: DataTypes.DATE, defaultValue: null },
  isActive: { type: DataTypes.BOOLEAN, defaultValue: true },
}, { tableName: 'api_tokens' });

// ─── CUSTOM ROLE MODEL ────────────────────────────────────────────────────────

const CustomRole = sequelize.define('CustomRole', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  organizationId: { type: DataTypes.UUID, allowNull: false },
  name: { type: DataTypes.STRING, allowNull: false },
  description: { type: DataTypes.TEXT, defaultValue: null },
  permissions: { type: DataTypes.JSON, defaultValue: [] },
  color: { type: DataTypes.STRING, defaultValue: '#6366F1' },
}, { tableName: 'custom_roles' });

// ─── PROJECT CONFIG MODELS ────────────────────────────────────────────────────

const ProjectStatus = sequelize.define('ProjectStatus', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  projectId: { type: DataTypes.UUID, allowNull: false },
  name: { type: DataTypes.STRING, allowNull: false },
  color: { type: DataTypes.STRING, defaultValue: '#6B7280' },
  category: { type: DataTypes.ENUM('todo', 'in_progress', 'done'), defaultValue: 'todo' },
  position: { type: DataTypes.INTEGER, defaultValue: 0 },
  isDefault: { type: DataTypes.BOOLEAN, defaultValue: false },
}, { tableName: 'project_statuses' });

const ProjectIssueType = sequelize.define('ProjectIssueType', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  projectId: { type: DataTypes.UUID, allowNull: false },
  name: { type: DataTypes.STRING, allowNull: false },
  icon: { type: DataTypes.STRING, defaultValue: 'task' },
  color: { type: DataTypes.STRING, defaultValue: '#4B5563' },
  description: { type: DataTypes.TEXT, defaultValue: null },
  isDefault: { type: DataTypes.BOOLEAN, defaultValue: false },
}, { tableName: 'project_issue_types' });

// ─── COMMENT REACTION MODEL ──────────────────────────────────────────────────

const CommentReaction = sequelize.define('CommentReaction', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  commentId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
  emoji: { type: DataTypes.STRING(10), allowNull: false },
}, { tableName: 'comment_reactions', indexes: [{ unique: true, fields: ['commentId', 'userId', 'emoji'] }] });

// ─── WIKI REVISION MODEL ──────────────────────────────────────────────────────

const WikiRevision = sequelize.define('WikiRevision', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  pageId: { type: DataTypes.UUID, allowNull: false },
  title: { type: DataTypes.STRING, allowNull: false },
  content: { type: DataTypes.TEXT, defaultValue: '' },
  editorId: { type: DataTypes.UUID, allowNull: false },
  revisionNumber: { type: DataTypes.INTEGER, defaultValue: 1 },
}, { tableName: 'wiki_revisions', updatedAt: false });

// ─── ORG INTEGRATION MODEL ────────────────────────────────────────────────────

// ApprovalStep model
const ApprovalStep = sequelize.define('ApprovalStep', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  issueId: { type: DataTypes.UUID, allowNull: false },
  stepNumber: { type: DataTypes.INTEGER, defaultValue: 1 },
  approverId: { type: DataTypes.UUID, allowNull: false },
  status: { type: DataTypes.ENUM('pending', 'approved', 'rejected'), defaultValue: 'pending' },
  comment: { type: DataTypes.TEXT, defaultValue: null },
  decidedAt: { type: DataTypes.DATE, defaultValue: null },
}, { tableName: 'approval_steps' });

// SlaRule model
const SlaRule = sequelize.define('SlaRule', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  projectId: { type: DataTypes.UUID, allowNull: false },
  name: { type: DataTypes.STRING, allowNull: false },
  priority: { type: DataTypes.ENUM('critical', 'high', 'medium', 'low', 'any'), defaultValue: 'any' },
  responseTimeHours: { type: DataTypes.INTEGER, defaultValue: 4 },
  resolutionTimeHours: { type: DataTypes.INTEGER, defaultValue: 24 },
  escalateToId: { type: DataTypes.UUID, defaultValue: null },
  isActive: { type: DataTypes.BOOLEAN, defaultValue: true },
}, { tableName: 'sla_rules' });

// SlaTimer model
const SlaTimer = sequelize.define('SlaTimer', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  issueId: { type: DataTypes.UUID, allowNull: false },
  slaRuleId: { type: DataTypes.UUID, allowNull: false },
  type: { type: DataTypes.ENUM('response', 'resolution'), defaultValue: 'resolution' },
  dueAt: { type: DataTypes.DATE, allowNull: false },
  breachedAt: { type: DataTypes.DATE, defaultValue: null },
  escalatedAt: { type: DataTypes.DATE, defaultValue: null },
  status: { type: DataTypes.ENUM('active', 'completed', 'breached', 'paused'), defaultValue: 'active' },
}, { tableName: 'sla_timers' });

const OrgIntegration = sequelize.define('OrgIntegration', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  organizationId: { type: DataTypes.UUID, allowNull: false },
  type: { type: DataTypes.ENUM('webhook', 'slack', 'github', 'gitlab'), allowNull: false },
  name: { type: DataTypes.STRING, allowNull: false },
  url: { type: DataTypes.STRING, allowNull: false },
  secret: { type: DataTypes.STRING, defaultValue: null },
  events: { type: DataTypes.JSON, defaultValue: [] },
  isActive: { type: DataTypes.BOOLEAN, defaultValue: true },
  createdById: { type: DataTypes.UUID, allowNull: false },
}, { tableName: 'org_integrations' });

const ThirdPartyIntegration = sequelize.define('ThirdPartyIntegration', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  organizationId: { type: DataTypes.UUID, allowNull: false },
  service: {
    type: DataTypes.ENUM(
      'github', 'gitlab', 'bitbucket',
      'slack', 'microsoft_teams',
      'google_login', 'google_drive', 'google_meet', 'google_calendar',
      'stripe', 'paypal',
      'dropbox', 'onedrive'
    ),
    allowNull: false,
  },
  isEnabled: { type: DataTypes.BOOLEAN, defaultValue: false },
  config: { type: DataTypes.JSON, defaultValue: {} },
  enabledById: { type: DataTypes.UUID, defaultValue: null },
}, { tableName: 'third_party_integrations' });

const Subscription = sequelize.define('Subscription', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  organizationId: { type: DataTypes.UUID, allowNull: false },
  plan: { type: DataTypes.ENUM('free', 'premium', 'enterprise'), defaultValue: 'free' },
  status: { type: DataTypes.ENUM('active', 'cancelled', 'past_due', 'trialing', 'pending'), defaultValue: 'active' },
  billingCycle: { type: DataTypes.ENUM('monthly', 'yearly'), defaultValue: 'monthly' },
  amount: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 },
  currency: { type: DataTypes.STRING(8), defaultValue: 'USD' },
  startedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  currentPeriodStart: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  currentPeriodEnd: { type: DataTypes.DATE, defaultValue: null },
  cancelAtPeriodEnd: { type: DataTypes.BOOLEAN, defaultValue: false },
  externalSubscriptionId: { type: DataTypes.STRING, defaultValue: null },
  metadata: { type: DataTypes.JSON, defaultValue: {} },
}, { tableName: 'subscriptions' });

const PaymentTransaction = sequelize.define('PaymentTransaction', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  organizationId: { type: DataTypes.UUID, allowNull: false },
  subscriptionId: { type: DataTypes.UUID, defaultValue: null },
  userId: { type: DataTypes.UUID, allowNull: false },
  amount: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 },
  currency: { type: DataTypes.STRING(8), defaultValue: 'USD' },
  status: { type: DataTypes.ENUM('succeeded', 'pending', 'failed', 'refunded'), defaultValue: 'succeeded' },
  provider: { type: DataTypes.STRING(50), defaultValue: 'demo' },
  paymentMethod: { type: DataTypes.STRING(100), defaultValue: 'demo-card' },
  description: { type: DataTypes.STRING, defaultValue: null },
  metadata: { type: DataTypes.JSON, defaultValue: {} },
  paidAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
}, { tableName: 'payment_transactions' });

const OrganizationInvite = sequelize.define('OrganizationInvite', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  organizationId: { type: DataTypes.UUID, allowNull: false },
  invitedById: { type: DataTypes.UUID, allowNull: false },
  acceptedById: { type: DataTypes.UUID, defaultValue: null },
  email: { type: DataTypes.STRING, allowNull: false },
  token: { type: DataTypes.STRING, allowNull: false, unique: true },
  status: { type: DataTypes.ENUM('pending', 'accepted', 'expired', 'revoked'), defaultValue: 'pending' },
  orgRole: { type: DataTypes.ENUM('admin', 'member', 'viewer'), defaultValue: 'member' },
  jobTitle: { type: DataTypes.STRING, defaultValue: null },
  teamIds: { type: DataTypes.JSON, defaultValue: [] },
  projectIds: { type: DataTypes.JSON, defaultValue: [] },
  expiresAt: { type: DataTypes.DATE, allowNull: false },
  acceptedAt: { type: DataTypes.DATE, defaultValue: null },
  metadata: { type: DataTypes.JSON, defaultValue: {} },
}, { tableName: 'organization_invites' });

// User ↔ Organization
Organization.belongsTo(User, { foreignKey: 'ownerId', as: 'owner' });
Organization.belongsToMany(User, { through: OrganizationMember, foreignKey: 'organizationId', as: 'members' });
User.belongsToMany(Organization, { through: OrganizationMember, foreignKey: 'userId', as: 'organizations' });

// Organization ↔ Project
Organization.hasMany(Project, { foreignKey: 'organizationId', as: 'projects', onDelete: 'CASCADE' });
Project.belongsTo(Organization, { foreignKey: 'organizationId', as: 'organization' });

// Project members
Project.belongsToMany(User, { through: ProjectMember, foreignKey: 'projectId', as: 'members' });
User.belongsToMany(Project, { through: ProjectMember, foreignKey: 'userId', as: 'projects' });
Project.hasMany(ProjectMember, { foreignKey: 'projectId', as: 'projectMembers', onDelete: 'CASCADE' });
ProjectMember.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });
User.hasMany(ProjectMember, { foreignKey: 'userId', as: 'projectMemberships' });
ProjectMember.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Project.belongsTo(User, { foreignKey: 'leadId', as: 'lead' });

// Project ↔ Epic
Project.hasMany(Epic, { foreignKey: 'projectId', as: 'epics', onDelete: 'CASCADE' });
Epic.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });
Epic.belongsTo(User, { foreignKey: 'createdById', as: 'createdBy' });

// Project ↔ Sprint
Project.hasMany(Sprint, { foreignKey: 'projectId', as: 'sprints', onDelete: 'CASCADE' });
Sprint.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });
Sprint.belongsTo(User, { foreignKey: 'createdById', as: 'createdBy' });

// Project ↔ Issue
Project.hasMany(Issue, { foreignKey: 'projectId', as: 'issues', onDelete: 'CASCADE' });
Issue.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });

// Sprint ↔ Issue
Sprint.hasMany(Issue, { foreignKey: 'sprintId', as: 'issues' });
Issue.belongsTo(Sprint, { foreignKey: 'sprintId', as: 'sprint' });

// Epic ↔ Issue
Epic.hasMany(Issue, { foreignKey: 'epicId', as: 'issues' });
Issue.belongsTo(Epic, { foreignKey: 'epicId', as: 'epic' });

// Issue parent/child (subtasks)
Issue.hasMany(Issue, { foreignKey: 'parentId', as: 'subtasks' });
Issue.belongsTo(Issue, { foreignKey: 'parentId', as: 'parent' });

// Issue ↔ User (reporter/assignee)
Issue.belongsTo(User, { foreignKey: 'reporterId', as: 'reporter' });
Issue.belongsTo(User, { foreignKey: 'assigneeId', as: 'assignee' });

// Issue ↔ Comment
Issue.hasMany(Comment, { foreignKey: 'issueId', as: 'comments', onDelete: 'CASCADE' });
Comment.belongsTo(Issue, { foreignKey: 'issueId', as: 'issue' });
Comment.belongsTo(User, { foreignKey: 'userId', as: 'author' });
Comment.hasMany(Comment, { foreignKey: 'parentId', as: 'replies' });
Comment.belongsTo(Comment, { foreignKey: 'parentId', as: 'parent' });

// Issue ↔ Attachment
Issue.hasMany(Attachment, { foreignKey: 'issueId', as: 'attachments', onDelete: 'CASCADE' });
Attachment.belongsTo(Issue, { foreignKey: 'issueId', as: 'issue' });
Attachment.belongsTo(User, { foreignKey: 'userId', as: 'uploader' });

// Issue ↔ Label
Issue.belongsToMany(Label, { through: IssueLabel, foreignKey: 'issueId', as: 'labels' });
Label.belongsToMany(Issue, { through: IssueLabel, foreignKey: 'labelId', as: 'issues' });
Project.hasMany(Label, { foreignKey: 'projectId', as: 'labels', onDelete: 'CASCADE' });
Label.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });

// Issue ↔ Activity
Issue.hasMany(Activity, { foreignKey: 'issueId', as: 'activities', onDelete: 'CASCADE' });
Activity.belongsTo(Issue, { foreignKey: 'issueId', as: 'issue' });
Activity.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// Notification
Notification.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Notification.belongsTo(User, { foreignKey: 'actorId', as: 'actor' });
Notification.belongsTo(Issue, { foreignKey: 'issueId', as: 'issue' });

// Watcher
Issue.belongsToMany(User, { through: Watcher, foreignKey: 'issueId', as: 'watchers' });
User.belongsToMany(Issue, { through: Watcher, foreignKey: 'userId', as: 'watchedIssues' });

// AuditLog
AuditLog.belongsTo(User, { foreignKey: 'userId', as: 'user' });
AuditLog.belongsTo(Organization, { foreignKey: 'organizationId', as: 'organization' });

// WikiPage
Project.hasMany(WikiPage, { foreignKey: 'projectId', as: 'wikiPages', onDelete: 'CASCADE' });
WikiPage.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });
WikiPage.belongsTo(User, { foreignKey: 'authorId', as: 'author' });
WikiPage.belongsTo(User, { foreignKey: 'lastEditorId', as: 'lastEditor' });
WikiPage.hasMany(WikiPage, { foreignKey: 'parentId', as: 'children' });
WikiPage.belongsTo(WikiPage, { foreignKey: 'parentId', as: 'parent' });

// TimeLog
Issue.hasMany(TimeLog, { foreignKey: 'issueId', as: 'timeLogs', onDelete: 'CASCADE' });
TimeLog.belongsTo(Issue, { foreignKey: 'issueId', as: 'issue' });
TimeLog.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// CustomField
Project.hasMany(CustomField, { foreignKey: 'projectId', as: 'customFields', onDelete: 'CASCADE' });
CustomField.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });
Issue.hasMany(CustomFieldValue, { foreignKey: 'issueId', as: 'customFieldValues', onDelete: 'CASCADE' });
CustomFieldValue.belongsTo(Issue, { foreignKey: 'issueId', as: 'issue' });
CustomFieldValue.belongsTo(CustomField, { foreignKey: 'fieldId', as: 'field' });

// WorkflowRule
Project.hasMany(WorkflowRule, { foreignKey: 'projectId', as: 'workflowRules', onDelete: 'CASCADE' });
WorkflowRule.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });
WorkflowRule.belongsTo(User, { foreignKey: 'createdById', as: 'createdBy' });

// Team
Organization.hasMany(Team, { foreignKey: 'organizationId', as: 'teams', onDelete: 'CASCADE' });
Team.belongsTo(Organization, { foreignKey: 'organizationId', as: 'organization' });
Team.belongsTo(User, { foreignKey: 'createdById', as: 'createdBy' });
Team.belongsToMany(User, { through: TeamMember, foreignKey: 'teamId', as: 'members' });
User.belongsToMany(Team, { through: TeamMember, foreignKey: 'userId', as: 'teams' });

// ApiToken
User.hasMany(ApiToken, { foreignKey: 'userId', as: 'apiTokens', onDelete: 'CASCADE' });
ApiToken.belongsTo(User, { foreignKey: 'userId', as: 'user' });
ApiToken.belongsTo(Organization, { foreignKey: 'organizationId', as: 'organization' });

// CustomRole
Organization.hasMany(CustomRole, { foreignKey: 'organizationId', as: 'customRoles', onDelete: 'CASCADE' });
CustomRole.belongsTo(Organization, { foreignKey: 'organizationId', as: 'organization' });

// ProjectStatus
Project.hasMany(ProjectStatus, { foreignKey: 'projectId', as: 'customStatuses', onDelete: 'CASCADE' });
ProjectStatus.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });

// ProjectIssueType
Project.hasMany(ProjectIssueType, { foreignKey: 'projectId', as: 'customIssueTypes', onDelete: 'CASCADE' });
ProjectIssueType.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });

// Milestone
Project.hasMany(Milestone, { foreignKey: 'projectId', as: 'milestones', onDelete: 'CASCADE' });
Milestone.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });
Milestone.belongsTo(User, { foreignKey: 'createdById', as: 'createdBy' });
Issue.belongsTo(Milestone, { foreignKey: 'milestoneId', as: 'milestone' });
Milestone.hasMany(Issue, { foreignKey: 'milestoneId', as: 'issues' });

// Release
Project.hasMany(Release, { foreignKey: 'projectId', as: 'releases', onDelete: 'CASCADE' });
Release.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });
Release.belongsTo(User, { foreignKey: 'createdById', as: 'createdBy' });
Issue.belongsTo(Release, { foreignKey: 'releaseId', as: 'release' });
Release.hasMany(Issue, { foreignKey: 'releaseId', as: 'issues' });

// IssueLink
IssueLink.belongsTo(Issue, { foreignKey: 'sourceIssueId', as: 'sourceIssue' });
IssueLink.belongsTo(Issue, { foreignKey: 'targetIssueId', as: 'targetIssue' });
IssueLink.belongsTo(User, { foreignKey: 'createdById', as: 'createdBy' });
Issue.hasMany(IssueLink, { foreignKey: 'sourceIssueId', as: 'outwardLinks' });
Issue.hasMany(IssueLink, { foreignKey: 'targetIssueId', as: 'inwardLinks' });

// Issue reviewer
Issue.belongsTo(User, { foreignKey: 'reviewerId', as: 'reviewer' });

// Standup
Sprint.hasMany(Standup, { foreignKey: 'sprintId', as: 'standups', onDelete: 'CASCADE' });
Standup.belongsTo(Sprint, { foreignKey: 'sprintId', as: 'sprint' });
Standup.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Project.hasMany(Standup, { foreignKey: 'projectId', as: 'standups', onDelete: 'CASCADE' });
Standup.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });

// Retrospective
Sprint.hasMany(Retrospective, { foreignKey: 'sprintId', as: 'retrospectives', onDelete: 'CASCADE' });
Retrospective.belongsTo(Sprint, { foreignKey: 'sprintId', as: 'sprint' });
Retrospective.belongsTo(User, { foreignKey: 'createdById', as: 'createdBy' });
Retrospective.hasMany(RetroItem, { foreignKey: 'retroId', as: 'items', onDelete: 'CASCADE' });
RetroItem.belongsTo(Retrospective, { foreignKey: 'retroId', as: 'retro' });
RetroItem.belongsTo(User, { foreignKey: 'authorId', as: 'author' });
Project.hasMany(Retrospective, { foreignKey: 'projectId', as: 'retrospectives', onDelete: 'CASCADE' });
Retrospective.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });

// VcsLink
Issue.hasMany(VcsLink, { foreignKey: 'issueId', as: 'vcsLinks', onDelete: 'CASCADE' });
VcsLink.belongsTo(Issue, { foreignKey: 'issueId', as: 'issue' });
VcsLink.belongsTo(User, { foreignKey: 'createdById', as: 'createdBy' });

// IssueVote
Issue.hasMany(IssueVote, { foreignKey: 'issueId', as: 'votes', onDelete: 'CASCADE' });
IssueVote.belongsTo(Issue, { foreignKey: 'issueId', as: 'issue' });
IssueVote.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// SavedFilter
User.hasMany(SavedFilter, { foreignKey: 'userId', as: 'savedFilters', onDelete: 'CASCADE' });
SavedFilter.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Project.hasMany(SavedFilter, { foreignKey: 'projectId', as: 'savedFilters', onDelete: 'CASCADE' });
SavedFilter.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });

// BoardConfig
Project.hasOne(BoardConfig, { foreignKey: 'projectId', as: 'boardConfig', onDelete: 'CASCADE' });
BoardConfig.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });

// Goal
Project.hasMany(Goal, { foreignKey: 'projectId', as: 'goals', onDelete: 'CASCADE' });
Goal.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });
Goal.belongsTo(User, { foreignKey: 'createdById', as: 'createdBy' });

// IssueTemplate associations
Project.hasMany(IssueTemplate, { foreignKey: 'projectId', as: 'issueTemplates', onDelete: 'CASCADE' });
IssueTemplate.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });
IssueTemplate.belongsTo(User, { foreignKey: 'createdById', as: 'createdBy' });

// CommentReaction
Comment.hasMany(CommentReaction, { foreignKey: 'commentId', as: 'reactions', onDelete: 'CASCADE' });
CommentReaction.belongsTo(Comment, { foreignKey: 'commentId', as: 'comment' });
CommentReaction.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// WikiRevision
WikiPage.hasMany(WikiRevision, { foreignKey: 'pageId', as: 'revisions', onDelete: 'CASCADE' });
WikiRevision.belongsTo(WikiPage, { foreignKey: 'pageId', as: 'page' });
WikiRevision.belongsTo(User, { foreignKey: 'editorId', as: 'editor' });

// OrgIntegration
Organization.hasMany(OrgIntegration, { foreignKey: 'organizationId', as: 'integrations', onDelete: 'CASCADE' });
OrgIntegration.belongsTo(Organization, { foreignKey: 'organizationId', as: 'organization' });
OrgIntegration.belongsTo(User, { foreignKey: 'createdById', as: 'createdBy' });

// ThirdPartyIntegration
Organization.hasMany(ThirdPartyIntegration, { foreignKey: 'organizationId', as: 'thirdPartyIntegrations', onDelete: 'CASCADE' });
ThirdPartyIntegration.belongsTo(Organization, { foreignKey: 'organizationId', as: 'organization' });

// Subscription and payments
Organization.hasOne(Subscription, { foreignKey: 'organizationId', as: 'subscription', onDelete: 'CASCADE' });
Subscription.belongsTo(Organization, { foreignKey: 'organizationId', as: 'organization' });
Organization.hasMany(PaymentTransaction, { foreignKey: 'organizationId', as: 'payments', onDelete: 'CASCADE' });
PaymentTransaction.belongsTo(Organization, { foreignKey: 'organizationId', as: 'organization' });
PaymentTransaction.belongsTo(Subscription, { foreignKey: 'subscriptionId', as: 'subscription' });
PaymentTransaction.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// Organization invites
Organization.hasMany(OrganizationInvite, { foreignKey: 'organizationId', as: 'invites', onDelete: 'CASCADE' });
OrganizationInvite.belongsTo(Organization, { foreignKey: 'organizationId', as: 'organization' });
OrganizationInvite.belongsTo(User, { foreignKey: 'invitedById', as: 'invitedBy' });
OrganizationInvite.belongsTo(User, { foreignKey: 'acceptedById', as: 'acceptedBy' });

// ApprovalStep
Issue.hasMany(ApprovalStep, { foreignKey: 'issueId', as: 'approvalSteps', onDelete: 'CASCADE' });
ApprovalStep.belongsTo(Issue, { foreignKey: 'issueId', as: 'issue' });
ApprovalStep.belongsTo(User, { foreignKey: 'approverId', as: 'approver' });

// SlaRule
Project.hasMany(SlaRule, { foreignKey: 'projectId', as: 'slaRules', onDelete: 'CASCADE' });
SlaRule.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });
SlaRule.belongsTo(User, { foreignKey: 'escalateToId', as: 'escalateTo' });

// SlaTimer
Issue.hasMany(SlaTimer, { foreignKey: 'issueId', as: 'slaTimers', onDelete: 'CASCADE' });
SlaTimer.belongsTo(Issue, { foreignKey: 'issueId', as: 'issue' });
SlaTimer.belongsTo(SlaRule, { foreignKey: 'slaRuleId', as: 'slaRule' });

// QA Models
Project.hasMany(TestCase, { foreignKey: 'projectId', as: 'testCases', onDelete: 'CASCADE' });
TestCase.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });
TestCase.belongsTo(User, { foreignKey: 'createdById', as: 'createdBy' });

Project.hasMany(TestSuite, { foreignKey: 'projectId', as: 'testSuites', onDelete: 'CASCADE' });
TestSuite.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });
TestSuite.belongsTo(User, { foreignKey: 'createdById', as: 'createdBy' });
TestSuite.belongsToMany(TestCase, { through: TestSuiteCase, foreignKey: 'testSuiteId', as: 'testCases' });
TestCase.belongsToMany(TestSuite, { through: TestSuiteCase, foreignKey: 'testCaseId', as: 'testSuites' });

Project.hasMany(TestRun, { foreignKey: 'projectId', as: 'testRuns', onDelete: 'CASCADE' });
TestRun.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });
TestRun.belongsTo(User, { foreignKey: 'createdById', as: 'createdBy' });
TestRun.hasMany(TestResult, { foreignKey: 'testRunId', as: 'results', onDelete: 'CASCADE' });

TestResult.belongsTo(TestRun, { foreignKey: 'testRunId', as: 'testRun' });
TestResult.belongsTo(TestCase, { foreignKey: 'testCaseId', as: 'testCase' });
TestResult.belongsTo(User, { foreignKey: 'executedById', as: 'executedBy' });

module.exports = {
  sequelize,
  User,
  Organization,
  OrganizationMember,
  Project,
  ProjectMember,
  Epic,
  Sprint,
  Issue,
  Comment,
  Attachment,
  Label,
  IssueLabel,
  Activity,
  Notification,
  Watcher,
  AuditLog,
  SystemSetting,
  WikiPage,
  TimeLog,
  CustomField,
  CustomFieldValue,
  WorkflowRule,
  Team,
  TeamMember,
  ApiToken,
  CustomRole,
  ProjectStatus,
  ProjectIssueType,
  Milestone,
  Release,
  IssueLink,
  Standup,
  Retrospective,
  RetroItem,
  VcsLink,
  IssueVote,
  SavedFilter,
  BoardConfig,
  Goal,
  IssueTemplate,
  TestCase,
  TestSuite,
  TestSuiteCase,
  TestRun,
  TestResult,
  CommentReaction,
  WikiRevision,
  OrgIntegration,
  ThirdPartyIntegration,
  Subscription,
  PaymentTransaction,
  OrganizationInvite,
  ApprovalStep,
  SlaRule,
  SlaTimer,
};

