FROM node:22-alpine AS base
RUN corepack enable pnpm

FROM base AS deps
WORKDIR /app
COPY pnpm-lock.yaml package.json pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS builder
WORKDIR /app

# `production` builds the web app, `login` the login UI for the
# authorization server's origin (see vite.config.ts).
ARG BUILD_MODE=production
ARG VITE_API_URL
ARG VITE_HOMEPAGE_URL
ARG VITE_APP_URL
ARG VITE_AUTH_URL

ENV NODE_ENV=production
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_HOMEPAGE_URL=$VITE_HOMEPAGE_URL
ENV VITE_APP_URL=$VITE_APP_URL
ENV VITE_AUTH_URL=$VITE_AUTH_URL

COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm exec vite build --mode "$BUILD_MODE" \
    && if [ "$BUILD_MODE" = login ]; then mv dist-login out; else mv dist out; fi

FROM nginx:alpine AS runner

ARG VITE_API_URL

COPY nginx/render-security-headers.sh nginx/security-headers.conf.template /tmp/nginx/
RUN mkdir -p /etc/nginx/snippets \
    && /tmp/nginx/render-security-headers.sh \
        /tmp/nginx/security-headers.conf.template /etc/nginx/snippets/security-headers.conf \
    && rm -r /tmp/nginx

COPY --from=builder /app/out /usr/share/nginx/html
COPY nginx/default.conf /etc/nginx/conf.d/default.conf

EXPOSE 80