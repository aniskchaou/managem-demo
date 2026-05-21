const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');
require('dotenv').config();

const { sequelize } = require('./src/models');
const routes = require('./src/routes');
const webhooks = require('./src/routes/webhooks');
const { setupSocket } = require('./src/socket');
const errorHandler = require('./src/middleware/errorHandler');
const projectCtrl = require('./src/controllers/projectController');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

// Security middleware
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve built frontend (SPA)
const publicDir = path.join(__dirname, 'public');
if (require('fs').existsSync(publicDir)) {
  app.use(express.static(publicDir));
}

// Static uploads
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Attach io to every request
app.use((req, _res, next) => {
  req.io = io;
  next();
});

// Webhook routes (no auth required)
app.use('/api/webhooks', webhooks);

// API routes
app.use('/api', routes);

// Public board (no auth)
app.get('/api/public/board/:shareToken', projectCtrl.getPublicBoard);

// Health check
app.get('/health', (_req, res) => res.json({ status: 'OK', timestamp: new Date() }));

// Global error handler
app.use(errorHandler);

// SPA fallback: serve index.html for all non-API routes
const publicDir2 = path.join(__dirname, 'public');
if (require('fs').existsSync(path.join(publicDir2, 'index.html'))) {
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads') || req.path.startsWith('/socket.io')) {
      return next();
    }
    res.sendFile(path.join(publicDir2, 'index.html'));
  });
}

// Setup socket.io handlers
setupSocket(io);

const PORT = process.env.PORT || 5000;

async function runCompatibilityMigrations() {
  const migrations = [
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS name VARCHAR(255)`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar VARCHAR(255)`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS timezone VARCHAR(255) DEFAULT 'UTC'`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN DEFAULT true`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS "lastLogin" TIMESTAMP WITH TIME ZONE`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS "isSuspended" BOOLEAN DEFAULT false`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS "suspendedReason" TEXT`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS "mfaEnabled" BOOLEAN DEFAULT false`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS "mfaSecret" VARCHAR(255)`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS "passwordResetToken" VARCHAR(255)`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS "passwordResetExpires" TIMESTAMP WITH TIME ZONE`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS "jobTitle" VARCHAR(255)`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS department VARCHAR(255)`,
    `CREATE TABLE IF NOT EXISTS subscriptions (
      id UUID PRIMARY KEY,
      "organizationId" UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      plan VARCHAR(50) NOT NULL DEFAULT 'free',
      status VARCHAR(50) NOT NULL DEFAULT 'active',
      "billingCycle" VARCHAR(50) NOT NULL DEFAULT 'monthly',
      amount DECIMAL(10,2) NOT NULL DEFAULT 0,
      currency VARCHAR(8) NOT NULL DEFAULT 'USD',
      "startedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
      "currentPeriodStart" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
      "currentPeriodEnd" TIMESTAMP WITH TIME ZONE,
      "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT FALSE,
      "externalSubscriptionId" VARCHAR(255),
      metadata JSONB NOT NULL DEFAULT '{}',
      "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
      "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
      UNIQUE("organizationId")
    )`,
    `CREATE TABLE IF NOT EXISTS payment_transactions (
      id UUID PRIMARY KEY,
      "organizationId" UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      "subscriptionId" UUID REFERENCES subscriptions(id) ON DELETE SET NULL,
      "userId" UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      amount DECIMAL(10,2) NOT NULL DEFAULT 0,
      currency VARCHAR(8) NOT NULL DEFAULT 'USD',
      status VARCHAR(50) NOT NULL DEFAULT 'succeeded',
      provider VARCHAR(50) NOT NULL DEFAULT 'demo',
      "paymentMethod" VARCHAR(100) NOT NULL DEFAULT 'demo-card',
      description VARCHAR(255),
      metadata JSONB NOT NULL DEFAULT '{}',
      "paidAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
      "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
      "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
    )`,
    `ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'`,
    `CREATE TABLE IF NOT EXISTS organization_invites (
      id UUID PRIMARY KEY,
      "organizationId" UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      "invitedById" UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      "acceptedById" UUID REFERENCES users(id) ON DELETE SET NULL,
      email VARCHAR(255) NOT NULL,
      token VARCHAR(255) NOT NULL UNIQUE,
      status VARCHAR(50) NOT NULL DEFAULT 'pending',
      "orgRole" VARCHAR(20) NOT NULL DEFAULT 'member',
      "jobTitle" VARCHAR(255),
      "teamIds" JSONB NOT NULL DEFAULT '[]',
      "projectIds" JSONB NOT NULL DEFAULT '[]',
      "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
      "acceptedAt" TIMESTAMP WITH TIME ZONE,
      metadata JSONB NOT NULL DEFAULT '{}',
      "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
      "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
    )`,
  ];

  for (const sql of migrations) {
    await sequelize.query(sql);
  }

  const [userColumns] = await sequelize.query(
    "SELECT column_name FROM information_schema.columns WHERE table_name = 'users'"
  );
  const userColumnSet = new Set(userColumns.map((column) => column.column_name));

  if (userColumnSet.has('firstName') || userColumnSet.has('lastName')) {
    await sequelize.query(`UPDATE users
      SET name = TRIM(CONCAT(COALESCE("firstName", ''), ' ', COALESCE("lastName", '')))
      WHERE name IS NULL AND (
        ${userColumnSet.has('firstName') ? '"firstName" IS NOT NULL' : 'false'} OR
        ${userColumnSet.has('lastName') ? '"lastName" IS NOT NULL' : 'false'}
      )`);
  }

  await sequelize.query(`UPDATE users SET name = username WHERE name IS NULL AND username IS NOT NULL`);

  if (userColumnSet.has('avatarUrl')) {
    await sequelize.query(`UPDATE users SET avatar = "avatarUrl" WHERE avatar IS NULL AND "avatarUrl" IS NOT NULL`);
  }

  if (userColumnSet.has('status')) {
    await sequelize.query(`UPDATE users
      SET "isActive" = CASE
        WHEN status IS NULL THEN true
        WHEN LOWER(status) IN ('inactive', 'disabled', 'suspended') THEN false
        ELSE true
      END
      WHERE "isActive" IS NULL`);
  }

  await sequelize.query(`UPDATE users SET timezone = 'UTC' WHERE timezone IS NULL`);
}

const DB_DIALECT = process.env.DB_DIALECT || 'sqlite';

sequelize
  .authenticate()
  .then(async () => {
    if (DB_DIALECT === 'postgres') {
      await runCompatibilityMigrations();
    } else {
      // For SQLite and MySQL, create missing tables (no alter on existing ones)
      await sequelize.sync();
    }
    console.log('\u2705 Database connected and synced (' + DB_DIALECT + ')');
    server.listen(PORT, () => {
      console.log(`🚀 Server running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('❌ Database connection error:', err.message);
    process.exit(1);
  });

module.exports = { app, server };
