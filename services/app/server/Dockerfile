# Packs the API that Deploy App Stack (.github/workflows/deploy-app.yaml)
# compiled; the context is the directory of its binary.
FROM debian:trixie-slim
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
        ca-certificates \
        libssl3t64 \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system --gid 1001 app \
    && useradd --system --uid 1001 --gid app --no-create-home app

COPY app-server /app/service

USER app
EXPOSE 3000

ENTRYPOINT ["/app/service"]
