#!/bin/bash
set -e
# Initialize PostgreSQL for Evolution API — runs once at container first start

PG_DATA=/var/lib/postgresql/15/main
PG_VERSION_FILE="$PG_DATA/PG_VERSION"

if [ ! -f "$PG_VERSION_FILE" ]; then
    echo "[init-postgres] Initializing PostgreSQL data directory..."
    su postgres -c "/usr/lib/postgresql/15/bin/initdb -D $PG_DATA --auth-host=md5 --auth-local=trust"
fi

echo "[init-postgres] Starting PostgreSQL temporarily..."
su postgres -c "/usr/lib/postgresql/15/bin/pg_ctl -D $PG_DATA -l /tmp/pg-init.log start -w -o '-p 5432 -c listen_addresses=127.0.0.1'"

echo "[init-postgres] Creating evolution user and database..."
su postgres -c "psql -p 5432 -c \"DO \\\$\\\$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='evolution') THEN CREATE USER evolution WITH PASSWORD 'evopass123'; END IF; END \\\$\\\$;\"" || true
su postgres -c "psql -p 5432 -c \"CREATE DATABASE evolution OWNER evolution;\"" 2>/dev/null || true
su postgres -c "psql -p 5432 -c \"GRANT ALL PRIVILEGES ON DATABASE evolution TO evolution;\"" || true

echo "[init-postgres] Stopping temporary PostgreSQL..."
su postgres -c "/usr/lib/postgresql/15/bin/pg_ctl -D $PG_DATA stop -w"

echo "[init-postgres] Done."
