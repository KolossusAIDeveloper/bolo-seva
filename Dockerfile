# Stage 1: Build the React frontend
FROM node:22.11.0-alpine AS frontend-build
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# Stage 2: Python backend + nginx + supervisord in one container
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PUBLIC_BASE_URL=https://bolo-seva-f444b1.kolossusai.cloud \
    APP_ENV=production \
    PRIMARY_LANGUAGE=gu-IN \
    HOSTED_SPEECH_URL=https://bolo-seva-api.vercel.app \
    TELEPHONY_PROVIDER=exotel \
    STT_CHAIN=sarvam,hosted,browser \
    TTS_CHAIN=sarvam,hosted,browser

# Install nginx, supervisor, fonts, tesseract
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       nginx \
       supervisor \
       fonts-lohit-gujr fonts-lohit-deva \
       tesseract-ocr tesseract-ocr-hin tesseract-ocr-guj tesseract-ocr-mar \
    && rm -rf /var/lib/apt/lists/*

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

CMD ["/usr/bin/supervisord", "-n", "-c", "/etc/supervisor/conf.d/supervisord.conf"]
