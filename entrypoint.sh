#!/bin/bash
set -e

PG_DATA=/var/lib/postgresql/15/main

# Initialize PostgreSQL data directory if first run
if [ ! -f "$PG_DATA/PG_VERSION" ]; then
    echo "[entrypoint] Initializing PostgreSQL data directory..."
    su postgres -c "/usr/lib/postgresql/15/bin/initdb -D $PG_DATA --auth-host=md5 --auth-local=trust"
fi

# Start PostgreSQL directly (not via supervisord yet) so we can run init SQL
echo "[entrypoint] Starting PostgreSQL for init..."
su postgres -c "/usr/lib/postgresql/15/bin/pg_ctl -D $PG_DATA -l /tmp/pg-init.log start -w -o '-p 5432 -c listen_addresses=127.0.0.1'"

# Create evolution user/db if not exists
echo "[entrypoint] Setting up Evolution API database..."
su postgres -c "psql -p 5432 -c \"DO \$\$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='evolution') THEN CREATE USER evolution WITH PASSWORD 'evopass123'; END IF; END \$\$;\"" || true
su postgres -c "psql -p 5432 -c \"CREATE DATABASE evolution OWNER evolution;\"" 2>/dev/null || true
su postgres -c "psql -p 5432 -c \"GRANT ALL PRIVILEGES ON DATABASE evolution TO evolution;\"" || true

# Stop the temp PostgreSQL — supervisord will start it properly
echo "[entrypoint] Stopping temp PostgreSQL, handing off to supervisord..."
su postgres -c "/usr/lib/postgresql/15/bin/pg_ctl -D $PG_DATA stop -w"

echo "[entrypoint] Starting all services via supervisord..."
exec /usr/bin/supervisord -n -c /etc/supervisor/conf.d/supervisord.conf
