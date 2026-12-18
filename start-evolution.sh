#!/bin/bash
# Wait for PostgreSQL to be fully ready before starting Evolution API
echo "[evolution] Waiting for PostgreSQL..."
for i in $(seq 1 60); do
    if pg_isready -h 127.0.0.1 -p 5432 -U evolution 2>/dev/null; then
        echo "[evolution] PostgreSQL is ready."
        break
    fi
    sleep 2
done

# Extra wait to ensure postgres user/db creation is complete
sleep 5

cd /evolution

echo "[evolution] Running Prisma migrations..."
npx prisma migrate deploy --schema=/evolution/prisma/postgresql-schema.prisma 2>/dev/null \
  || npx prisma migrate deploy 2>/dev/null \
  || npx prisma db push --schema=/evolution/prisma/postgresql-schema.prisma --accept-data-loss 2>/dev/null \
  || npx prisma db push --accept-data-loss 2>/dev/null \
  || echo "[evolution] Prisma migrate skipped — will try to start anyway"

echo "[evolution] Starting Evolution API on port 8081..."
# Try npm start:prod first, fall back to direct node
if [ -f /evolution/dist/main.js ]; then
    exec node /evolution/dist/main.js
elif npm run start:prod 2>&1; then
    true
else
    echo "[evolution] All start methods failed"
    exit 1
fi
