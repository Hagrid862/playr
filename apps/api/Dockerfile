FROM node:24-alpine AS base

FROM base AS builder
# Check https://github.com/nodejs/docker-node/tree/b4117f9333da4138b03a546ec926ef50a31506c3#nodealpine to understand why libc6-compat might be needed.
RUN apk add --no-cache libc6-compat openssl
# Set working directory
WORKDIR /app
# Install turbo global
RUN npm install turbo@2.11.17 --global
COPY . .
RUN turbo prune @repo/api --docker

# Add lockfile and package.json's of isolated subworkspace
FROM base AS manifests
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

# First install dependencies (as they change less often)
COPY .gitignore .gitignore
COPY --from=builder /app/out/json/ .
COPY --from=builder /app/out/pnpm-lock.yaml ./pnpm-lock.yaml

# Install pnpm
RUN npm install -g pnpm@10.32.1 \
    && test "$(pnpm --version)" = "$(node -p "require('./package.json').packageManager.split('@')[1]")"

FROM manifests AS prod-deps
RUN pnpm install --prod --frozen-lockfile

FROM manifests AS installer
RUN pnpm install --frozen-lockfile

# Build the project and its dependencies
COPY --from=builder /app/out/full/ .
COPY turbo.json turbo.json

FROM base AS migrations
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app/packages/db
COPY --from=installer /app/node_modules /app/node_modules
COPY --from=installer /app/packages/db/node_modules ./node_modules
COPY --from=installer /app/packages/db/prisma.config.ts ./prisma.config.ts
COPY --from=installer /app/packages/db/prisma ./prisma
USER node
ENTRYPOINT ["node", "node_modules/prisma/build/index.js"]
CMD ["migrate", "deploy"]

FROM installer AS build
# Generate prisma client
RUN pnpm turbo run prisma:generate --filter=@repo/db

RUN pnpm turbo build --filter=@repo/api...

FROM base AS runner
RUN apk add --no-cache libc6-compat openssl ffmpeg
WORKDIR /app

# Don't run production as root
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nestjs
USER nestjs

# Keep the pnpm virtual store and workspace links at their original paths.
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=prod-deps /app/apps/api/package.json ./apps/api/package.json
COPY --from=prod-deps /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=prod-deps /app/packages/db/package.json ./packages/db/package.json
COPY --from=prod-deps /app/packages/db/node_modules ./packages/db/node_modules
COPY --from=build /app/packages/db/dist ./packages/db/dist
COPY --from=prod-deps /app/packages/contracts/package.json ./packages/contracts/package.json
COPY --from=prod-deps /app/packages/contracts/node_modules ./packages/contracts/node_modules
COPY --from=build /app/packages/contracts/dist ./packages/contracts/dist

EXPOSE 8000

CMD ["node", "apps/api/dist/main.js"]
