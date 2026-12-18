#!/bin/bash
set -e
# Run PostgreSQL init for Evolution API (idempotent — safe to run on every restart)
bash /init-postgres.sh
# Start all services via supervisord
exec /usr/bin/supervisord -n -c /etc/supervisor/conf.d/supervisord.conf
