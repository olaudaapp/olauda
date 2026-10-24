FROM lukemathwalker/cargo-chef:latest-rust-1.95-slim-bookworm AS chef
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends \
        pkg-config \
        libssl-dev \
        ca-certificates \
    && rm -rf /var/lib/apt/lists/*

FROM chef AS planner
COPY . .
RUN cargo chef prepare --recipe-path recipe.json

FROM chef AS builder
COPY --from=planner /app/recipe.json recipe.json
# Every member, so either service's dependencies come from the cache.
RUN cargo chef cook --release --workspace --recipe-path recipe.json
COPY . .
# One image per service of the workspace: `server` (the API) or `auth` (the
# authorization server).
ARG BIN=server
# The package as well: a plain --bin only looks in the workspace's default
# member, the API.
RUN cargo build --release --package "$BIN" --bin "$BIN" && cp "target/release/$BIN" /app/service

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
