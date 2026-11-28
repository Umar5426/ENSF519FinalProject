FROM node:22-alpine AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:22-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=dependencies /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-alpine AS runtime
ARG DEPLOY_COMMIT=local
LABEL org.opencontainers.image.revision=$DEPLOY_COMMIT
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 northline
COPY --from=build --chown=northline:nodejs /app/.next/standalone ./
COPY --from=build --chown=northline:nodejs /app/.next/static ./.next/static
COPY --from=build --chown=northline:nodejs /app/public ./public
USER northline
EXPOSE 3000
CMD ["node", "server.js"]
