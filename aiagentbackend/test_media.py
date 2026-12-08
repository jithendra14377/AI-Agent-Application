"""Checks every image and video service that has a key in .env, with one real request each.
Run (in aiagentbackend, venv active):
    python test_media.py            images only (fast, almost free)
    python test_media.py video      images + one 5 second video per video service (uses credits)
Results are saved in storage/_test/.
"""
import sys
import time
from pathlib import Path
 
from dotenv import load_dotenv
 
load_dotenv()
import media  # noqa: E402  (after load_dotenv so the keys are visible)
 
out = Path(__file__).parent / "storage" / "_test"
out.mkdir(parents=True, exist_ok=True)
print("ffmpeg:", media.ffmpeg_path() or "NOT FOUND (videos can't be joined; set FFMPEG_PATH in .env)")
 
print("\n--- images ---")
for m in media.IMAGE_MODELS:
    if not media._ready(m):
        print(f"  skip  {m['id']:32} (no key in .env)")
        continue
    t = time.time()
    try:
        raw = media.IMAGE_FUNCS[m["provider"]](m, "A cup of South Indian filter coffee on a wooden table, morning light", 1080, 1080)
        jpg = media.to_jpeg(raw, "1:1")
        (out / f"{m['id'].replace(':', '_')}.jpg").write_bytes(jpg)
        print(f"  OK    {m['id']:32} {time.time() - t:5.1f}s")
    except Exception as e:
        print(f"  FAIL  {m['id']:32} {str(e)[:150]}")
 
if "video" in sys.argv:
    print("\n--- video (one clip each, this can take minutes) ---")
    for m in media.VIDEO_MODELS:
        if m["provider"] == "slideshow" or not media._ready(m):
            continue
        t = time.time()
        try:
            raw = media.VIDEO_FUNCS[m["provider"]](m, "Steam rising from a cup of filter coffee, camera slowly pushes in", 5, "1:1")
            p = out / f"{m['id'].replace(':', '_')}.mp4"
            p.write_bytes(raw)
            print(f"  OK    {m['id']:32} {time.time() - t:5.1f}s  clip length {media.clip_seconds(p):.1f}s")
        except Exception as e:
            print(f"  FAIL  {m['id']:32} {str(e)[:150]}")
print(f"\nFiles saved in {out}")
 