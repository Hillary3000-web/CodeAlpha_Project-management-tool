# ProjectSync API
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production

# Install production dependencies first, so code changes don't reinstall them.
# `npm ci` also runs `prisma generate` (postinstall), which needs the schema.
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src

# Run as the unprivileged user that ships with the Node image.
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD wget -qO- http://localhost:3000/api/health || exit 1

# Apply pending database migrations, then start. `exec` lets Node receive stop signals.
CMD ["sh", "-c", "npx prisma migrate deploy && exec node src/server.js"]
