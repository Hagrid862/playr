FROM node:24-alpine AS base

FROM base AS builder
RUN apk add --no-cache libc6-compat
WORKDIR /app
RUN npm install turbo@2.11.17 --global
COPY . .
RUN turbo prune @repo/web --docker

FROM base AS installer
RUN apk add --no-cache libc6-compat
WORKDIR /app

COPY .gitignore .gitignore
COPY --from=builder /app/out/json/ .
COPY --from=builder /app/out/pnpm-lock.yaml ./pnpm-lock.yaml

RUN npm install -g pnpm@10.32.1 \
    && test "$(pnpm --version)" = "$(node -p "require('./package.json').packageManager.split('@')[1]")" \
    && pnpm install --frozen-lockfile

COPY --from=builder /app/out/full/ .
COPY turbo.json turbo.json

# Set build arguments for Vite
ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL
# Public address of this app, for link previews.
ARG VITE_WEB_URL
ENV VITE_WEB_URL=$VITE_WEB_URL

# Build the project
RUN pnpm turbo build --filter=@repo/web...

FROM nginx:alpine AS runner
COPY --from=installer /app/apps/web/dist /usr/share/nginx/html
RUN rm /etc/nginx/conf.d/default.conf \
    && printf 'server {\n  listen 80;\n  server_name _;\n  root /usr/share/nginx/html;\n  index index.html;\n  location / {\n    try_files $uri $uri/ /index.html;\n  }\n}\n' > /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
