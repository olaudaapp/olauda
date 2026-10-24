# Built with services/app/ as the context: the API embeds its database's migrations
# (services/app/db/migrations) and the newest app version (services/app/client/package.json).
FROM lukemathwalker/cargo-chef:latest-rust-1.95-slim-bookworm AS chef
WORKDIR /app/server
RUN apt-get update && apt-get install -y --no-install-recommends \
        pkg-config \
        libssl-dev \
        ca-certificates \
    && rm -rf /var/lib/apt/lists/*

FROM chef AS planner
COPY server/ ./
RUN cargo chef prepare --recipe-path recipe.json

FROM chef AS builder
COPY --from=planner /app/server/recipe.json recipe.json
RUN cargo chef cook --release --recipe-path recipe.json
COPY server/ ./
COPY db/migrations /app/db/migrations
COPY client/package.json /app/client/package.json
RUN cargo build --release --locked && cp target/release/app-server /app/service

FROM debian:bookworm-slim AS runtime
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
        ca-certificates \
        libssl3 \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system --gid 1001 app \
    && useradd --system --uid 1001 --gid app --no-create-home app

COPY --from=builder /app/service /app/service

USER app
EXPOSE 3000

ENTRYPOINT ["/app/service"]
