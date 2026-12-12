# Stage 1: Build client
FROM node:24-alpine AS client-builder
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
# The client imports the shared rules through the @shared alias (../shared)
COPY shared /app/shared
RUN npm run build

# Stage 2: Build and run server with client
# Layout mirrors the repo (/app/server, /app/shared) so the server's relative
# imports of the shared rules resolve the same way as in development.
FROM node:24-alpine
WORKDIR /app/server

# Copy server files
COPY server/package*.json ./
RUN npm ci --omit=dev

# Copy server source and the shared rules it imports
COPY server/src ./src
COPY shared /app/shared

# Copy built client dist from Stage 1 (served from /app/server/client/dist)
COPY --from=client-builder /app/client/dist ./client/dist

# Expose port
EXPOSE 3001

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
CMD node -e "require('http').get('http://localhost:3001/health', (r) => {if (r.statusCode !== 200) throw new Error(r.statusCode)})"

# Start server
CMD ["node", "src/index.js"]
