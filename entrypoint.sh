#!/bin/bash
set -e

PG_DATA=/var/lib/postgresql/15/main

# Run postgres init in the background so nginx+uvicorn start immediately
(
    if [ ! -f "$PG_DATA/PG_VERSION" ]; then
        echo "[pg-init] Initializing PostgreSQL data directory..."
        su postgres -c "/usr/lib/postgresql/15/bin/initdb -D $PG_DATA --auth-host=md5 --auth-local=trust"
    fi

    # Wait for supervisord's postgres to be ready
    echo "[pg-init] Waiting for PostgreSQL to become ready..."
    for i in $(seq 1 30); do
        if su postgres -c "pg_isready -h 127.0.0.1 -p 5432" >/dev/null 2>&1; then
            break
        fi
        sleep 2
    done

    echo "[pg-init] Creating evolution user and database..."
    su postgres -c "psql -p 5432 -c \"DO \$\$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='evolution') THEN CREATE USER evolution WITH PASSWORD 'evopass123'; END IF; END \$\$;\"" || true
    su postgres -c "psql -p 5432 -c \"CREATE DATABASE evolution OWNER evolution;\"" 2>/dev/null || true
    su postgres -c "psql -p 5432 -c \"GRANT ALL PRIVILEGES ON DATABASE evolution TO evolution;\"" || true
    echo "[pg-init] Done."
) &

# Start all services immediately — nginx answers on :8080 right away
exec /usr/bin/supervisord -n -c /etc/supervisor/conf.d/supervisord.conf
