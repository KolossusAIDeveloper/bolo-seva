# Stage 1: Build the React frontend
FROM node:22.11.0-alpine AS frontend-build
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# Stage 2: Python backend + nginx + supervisord + Evolution API + PostgreSQL in one container
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PUBLIC_BASE_URL=https://bolo-seva-f444b1.kolossusai.cloud \
    APP_ENV=production \
    PRIMARY_LANGUAGE=gu-IN \
    HOSTED_SPEECH_URL=off \
    TELEPHONY_PROVIDER=exotel \
    STT_CHAIN=gnani,sarvam,browser \
    TTS_CHAIN=gnani,sarvam,browser \
    LLM_CHAIN=sarvam,rules \
    PHONE_BARGE_IN=on \
    PHONE_VOICE_DIR=/srv/data/voice \
    PHONE_TRACE=on \
    NOTIFY_TIMEOUT_S=50 \
    SARVAM_API_KEY=sk_il5s659h_nQGnwvHqeoSqCSDqOikgjm4h \
    GNANI_API_KEY=vach_1ytE2CY5X2OfbvdgN6l5NfFewr9ALvwtIGGEa3RaQ8sW1wZ7kdPkRFEskg4on1NtBveCPgEiJhcXJ5V1NhmnzYbdV6QmyplZ_d88c6c09ae6b4611a32ac982cc9f8a46 \
    EXOTEL_API_KEY=ae503e5120818c503ca15eab0f2b5d5b0c72bf4a98e431e9 \
    EXOTEL_API_TOKEN=0f93aa387af894235f07c23cdc6e0ce3bf981d7aa1542d00 \
    EXOTEL_ACCOUNT_SID=ocius1 \
    EXOTEL_CALLER_ID=01141189397 \
    EXOTEL_APP_ID=1420882 \
    EXOTEL_API_HOST=api.exotel.com \
    TELEPHONY_WEBHOOK_SECRET=putPi6NErXkP9CjV9A_Wa6PS5Uqz3h0ysRr2BNi6bQs \
    EMAIL_PROVIDER=smtp \
    SMTP_HOST=smtp.gmail.com \
    SMTP_PORT=587 \
    SMTP_SECURITY=starttls \
    SMTP_USER=pragneshwork28@gmail.com \
    SMTP_PASS=xxbleftxugkmqzsh \
    EMAIL_FROM=pragneshwork28@gmail.com \
    EMAIL_FROM_NAME=Bolo\ Seva \
    WHATSAPP_PROVIDER=evolution \
    EVOLUTION_API_URL=http://127.0.0.1:8081 \
    EVOLUTION_API_KEY=f0c136c75650029bd6875bb49f97ad2c135ee1d01edb4e80 \
    EVOLUTION_INSTANCE=pragnesh

# Install nginx, supervisor, fonts, tesseract, Node.js, PostgreSQL
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       nginx \
       supervisor \
       fonts-lohit-gujr fonts-lohit-deva \
       tesseract-ocr tesseract-ocr-hin tesseract-ocr-guj tesseract-ocr-mar \
       postgresql postgresql-client \
       curl ca-certificates gnupg \
    && curl -fsSL https://deb.nodesource.com/setup_22.x | bash - \
    && apt-get install -y nodejs \
    && rm -rf /var/lib/apt/lists/*

# Copy Evolution API from official image (includes dist/, prisma/, node_modules/)
COPY --from=evoapicloud/evolution-api:latest /evolution /evolution
# Confirm what start scripts and dist files are available
RUN echo "=== Evolution API structure ===" && ls /evolution/ \
    && echo "=== Prisma schemas ===" && find /evolution/prisma -name '*.prisma' 2>/dev/null || true \
    && echo "=== Package scripts ===" && node -e "const p=require('/evolution/package.json'); console.log(JSON.stringify(p.scripts,null,2))" 2>/dev/null || true \
    && echo "=== dist/main.js ===" && ls -lh /evolution/dist/main.js 2>/dev/null || echo "dist/main.js not found"

# PostgreSQL init script for Evolution API
COPY init-postgres.sh /init-postgres.sh
RUN chmod +x /init-postgres.sh

# Install Python deps
WORKDIR /srv
COPY backend/requirements.txt .
RUN pip install -r requirements.txt

# Copy backend app
COPY backend/app ./app
COPY backend/scripts ./scripts

# Copy built frontend into nginx html dir
COPY --from=frontend-build /app/dist/ /usr/share/nginx/html/

# Nginx config — backend is now localhost:8000
COPY nginx/nginx.conf /etc/nginx/nginx.conf
# Override the upstream to point to localhost
RUN sed -i 's|server backend:8000;|server 127.0.0.1:8000;|g' /etc/nginx/nginx.conf

# Create data dir
RUN mkdir -p /srv/data /srv/data/voice

# Supervisord config
RUN mkdir -p /var/log/supervisor
COPY supervisord.conf /etc/supervisor/conf.d/supervisord.conf

EXPOSE 8080

COPY entrypoint.sh /entrypoint.sh
COPY start-evolution.sh /start-evolution.sh
RUN chmod +x /entrypoint.sh /start-evolution.sh

# Give the container 120s to become healthy — postgres init + Evolution API startup takes ~30-60s
HEALTHCHECK --interval=15s --timeout=10s --start-period=120s --retries=5 \
    CMD curl -sf http://localhost:8080/healthz || exit 1

CMD ["/entrypoint.sh"]
