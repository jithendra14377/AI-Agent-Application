"""Image generation with automatic fallback between providers.

The order comes from IMAGE_PROVIDERS in .env, for example:
    IMAGE_PROVIDERS=huggingface,cloudflare
Default: cloudflare,huggingface.

A provider that says its daily allowance is used up is skipped until it resets, so the
next images in the same job do not waste time on it. Nothing here ever prints a key.
"""
import io
import json
import os
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

import base64

_COOLDOWN: dict = {}   # provider name -> time (epoch seconds) when we may try it again


class _Skip(Exception):
    """This provider is not set up. Try the next one."""


def _next_utc_midnight() -> float:
    now = datetime.now(timezone.utc)
    return (now.replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=1)).timestamp()


def _ext(raw: bytes) -> str:
    return ".png" if raw[:4] == b"\x89PNG" else ".jpg"


# ---------------- Cloudflare Workers AI (FLUX.1 schnell) ----------------
def _cloudflare(prompt: str) -> bytes:
    account = os.environ.get("CF_ACCOUNT_ID", "").strip()
    token = os.environ.get("CF_API_TOKEN", "").strip()
    if not account or not token:
        raise _Skip("Cloudflare keys are missing in .env")
    url = f"https://api.cloudflare.com/client/v4/accounts/{account}/ai/run/@cf/black-forest-labs/flux-1-schnell"
    req = urllib.request.Request(
        url, data=json.dumps({"prompt": prompt, "steps": 4}).encode(),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json", "User-Agent": "SocialFlowAI"},
    )
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            data = json.load(r)
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf8", "ignore")
        if e.code == 429:
            daily = "daily" in body.lower() or "neurons" in body.lower()
            _COOLDOWN["cloudflare"] = _next_utc_midnight() if daily else time.time() + 120
            raise RuntimeError("daily free allowance used up (resets 00:00 UTC, 5:30 AM India time)" if daily
                               else "busy, rate limited")
        raise RuntimeError(f"HTTP {e.code}: {body[:100]}")
    b64 = (data.get("result") or {}).get("image")
    if not b64:
        raise RuntimeError("no image returned: " + str(data.get("errors"))[:100])
    return base64.b64decode(b64)


# ---------------- Hugging Face Inference Providers (FLUX.1 schnell by default) ----------------
def _huggingface(prompt: str) -> bytes:
    token = os.environ.get("HF_TOKEN", "").strip()
    if not token:
        raise _Skip("HF_TOKEN is missing in .env")
    try:
        from huggingface_hub import InferenceClient
    except ImportError:
        raise _Skip("run: pip install -U huggingface_hub")
    model = os.environ.get("HF_IMAGE_MODEL", "black-forest-labs/FLUX.1-schnell").strip()
    provider = os.environ.get("HF_IMAGE_PROVIDER", "auto").strip() or "auto"
    try:
        client = InferenceClient(provider=provider, api_key=token, timeout=120)
        image = client.text_to_image(prompt, model=model)
    except Exception as e:
        text = str(e)
        low = text.lower()
        if "402" in low or "payment" in low or "credit" in low:
            _COOLDOWN["huggingface"] = time.time() + 3600
            raise RuntimeError("credits are used up or billing is not enabled on your Hugging Face account")
        if "401" in low or "403" in low or "unauthorized" in low or "forbidden" in low:
            raise RuntimeError("token rejected. Create a token with the 'Inference Providers' permission")
        if "429" in low:
            _COOLDOWN["huggingface"] = time.time() + 300
            raise RuntimeError("rate limited, try again in a few minutes")
        raise RuntimeError(text[:120])
    buf = io.BytesIO()
    image.save(buf, format="PNG")
    return buf.getvalue()


PROVIDERS = {"cloudflare": _cloudflare, "huggingface": _huggingface}


def generate_image(prompt: str):
    """Returns (image_bytes, extension). Tries each provider in order until one works."""
    order = [p.strip().lower() for p in os.environ.get("IMAGE_PROVIDERS", "cloudflare,huggingface").split(",") if p.strip()]
    notes = []
    for name in order:
        fn = PROVIDERS.get(name)
        if not fn:
            notes.append(f"{name}: unknown provider")
            continue
        if _COOLDOWN.get(name, 0) > time.time():
            notes.append(f"{name}: paused until it resets")
            continue
        try:
            raw = fn(prompt)
            print(f"[images] {name} ok")
            return raw, _ext(raw)
        except _Skip as e:
            notes.append(f"{name}: {e}")
        except Exception as e:
            print(f"[images] {name} failed: {e}")
            notes.append(f"{name}: {e}")
    raise RuntimeError("No image provider worked. " + " | ".join(notes))
