# ── Stage 1: deps ────────────────────────────────────────────────────────────
FROM node:20-alpine AS deps

# Build tools for native addons (sqlite3 uses node-gyp)
RUN apk add --no-cache python3 make g++

WORKDIR /app

COPY package*.json ./

# Install all production dependencies.
# mysql2 is not in package.json by default, so we add it here so the image
# supports all three dialects (postgres / mysql / sqlite) at runtime.
RUN npm ci --omit=dev && npm install mysql2 --save-optional

# ── Stage 2: runtime ─────────────────────────────────────────────────────────
FROM node:20-alpine AS runtime

# curl is needed for the HEALTHCHECK
RUN apk add --no-cache curl

WORKDIR /app

# Copy installed modules from deps stage
COPY --from=deps /app/node_modules ./node_modules

# Copy application source
COPY . .

# Create persistent directories
RUN mkdir -p uploads data

# Drop root – run as unprivileged node user
USER node

EXPOSE 5000

HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=3 \
  CMD curl -fs http://localhost:5000/api/health || exit 1

CMD ["node", "server.js"]
