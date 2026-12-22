# Build context: the verified Phase 42 release bundle, never a working checkout.
FROM node:24-bookworm-slim AS dependencies
WORKDIR /srv/api
COPY api/package.json api/package-lock.json ./
RUN npm ci --include=dev --ignore-scripts --no-audit --no-fund

FROM node:24-bookworm-slim
WORKDIR /srv/api
COPY --from=dependencies /srv/api/node_modules ./node_modules
COPY api/ ./
COPY web/ /srv/web/
COPY RELEASE SCHEMA /srv/
ARG GG_BUILD
RUN test -n "$GG_BUILD" && printf '%s\n' "$GG_BUILD" > /srv/BUILD
ENV NODE_ENV=production PORT=3000 GG_EDGE=true
USER node
EXPOSE 3000
CMD ["node","dist/server.js"]
