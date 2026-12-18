#!/bin/bash
set -e
# Run PostgreSQL init for Evolution API in background — don't block nginx/uvicorn startup
bash /init-postgres.sh &
# Start all services immediately via supervisord
exec /usr/bin/supervisord -n -c /etc/supervisor/conf.d/supervisord.conf
