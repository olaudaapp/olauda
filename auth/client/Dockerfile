FROM node:22-alpine AS base
RUN corepack enable pnpm

FROM base AS deps
WORKDIR /app
COPY pnpm-lock.yaml package.json pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS builder
WORKDIR /app

ARG VITE_APP_URL
ARG VITE_AUTH_URL
ARG VITE_HOMEPAGE_URL

ENV NODE_ENV=production
ENV VITE_APP_URL=$VITE_APP_URL
ENV VITE_AUTH_URL=$VITE_AUTH_URL
ENV VITE_HOMEPAGE_URL=$VITE_HOMEPAGE_URL

COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm exec vite build

# Alpine's nginx instead of the official image, which has no brotli module.
FROM alpine:3 AS runner

RUN apk add --no-cache nginx nginx-mod-http-brotli \
    && ln -sf /dev/stdout /var/log/nginx/access.log \
    && ln -sf /dev/stderr /var/log/nginx/error.log \
    && rm /etc/nginx/http.d/default.conf

COPY nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx/default.conf /etc/nginx/http.d/default.conf

EXPOSE 80
STOPSIGNAL SIGQUIT
CMD ["nginx", "-g", "daemon off;"]
