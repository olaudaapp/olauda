# The same major version as the database, since pg_dump and pg_restore must
# not be older than the server they talk to.
FROM postgres:18

RUN apt-get update \
    && apt-get install -y --no-install-recommends rclone ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY --chmod=0755 backup.sh /usr/local/bin/olauda-backup

USER postgres
ENTRYPOINT ["olauda-backup"]
CMD ["schedule"]
