"""Proxy STT provider — forwards audio to an external endpoint that holds the API key."""

from __future__ import annotations

import json
import time

from app.providers.router import (
    LANGUAGES_WITH_MARATHI,
    ProviderError,
    encode_multipart,
    env_float,
    env_text,
    http_post,
)
from app.providers.stt.base import SttProvider

DEFAULT_PROXY_URL = "https://bolo-seva-api.vercel.app/api/speech/stt"
DEFAULT_MIME = "audio/wav"


class ProxyStt(SttProvider):
    name = "proxy"
    key_env = None  # the proxy holds the key
    default_languages = LANGUAGES_WITH_MARATHI

    def transcribe(self, audio_bytes: bytes, language_hint: str) -> tuple[str, str, int]:
        url = env_text(self.env, "PROXY_STT_URL", DEFAULT_PROXY_URL)
        mime = env_text(self.env, "PROXY_STT_AUDIO_MIME", DEFAULT_MIME)
        timeout = env_float(self.env, "PROVIDER_HTTP_TIMEOUT_S", 30.0)
        body, content_type = encode_multipart(
            {"language_code": language_hint},
            "file",
            "audio.wav",
            audio_bytes,
            mime,
        )
        started = time.perf_counter()
        raw, _ = http_post(url, body, {"Content-Type": content_type}, timeout)
        latency_ms = int((time.perf_counter() - started) * 1000)
        data = json.loads(raw)
        text = data.get("transcript")
        if not isinstance(text, str):
            raise ProviderError("proxy stt: no transcript in response")
        detected = data.get("language_code") or language_hint
        return text, str(detected), latency_ms
