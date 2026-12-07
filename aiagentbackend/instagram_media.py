"""Finds out why Instagram rejected a post. It checks two things:
  1. the image/video files of the job (Instagram accepts JPEG photos only), and
  2. the public web address Instagram downloads the media from (a tunnel such as ngrok).

Run from the aiagentbackend folder with the venv active:
    python check_instagram_media.py 87
87 is the job number (POST-100087 means job 87). Without a number it uses the newest job.
Add --fix-images to convert non-JPEG photos of that job to real JPEG files.
Nothing secret is printed. Only web addresses, file facts and the saved error text.
"""
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

STORAGE = Path(__file__).resolve().parent / "storage"
TUNNEL_WORDS = ("ngrok", "trycloudflare", "loca.lt", "localtunnel", "serveo", "cloudflare")


def inspect_image(path: Path) -> list:
    """Returns a list of problems Instagram would complain about (empty list = looks fine)."""
    from PIL import Image
    problems = []
    with Image.open(path) as im:
        fmt, (w, h) = im.format, im.size
    print(f"    format={fmt}  size={w}x{h}  file={path.stat().st_size // 1024} KB  name={path.name}")
    if fmt != "JPEG":
        problems.append(f"This photo is {fmt}. Instagram accepts JPEG photos only.")
    ratio = w / h
    if not 0.8 <= ratio <= 1.91:
        problems.append(f"Aspect ratio {ratio:.2f} is outside the 4:5 to 1.91:1 range Instagram expects for photos.")
    if path.stat().st_size > 8 * 1024 * 1024:
        problems.append("The file is over 8 MB.")
    if fmt == "JPEG" and path.suffix.lower() not in (".jpg", ".jpeg"):
        problems.append(f"It is a JPEG but named {path.suffix}. A wrong file type can confuse the download.")
    return problems


def probe_url(base: str) -> str:
    """Opens <base>/api/health the way Meta's downloader does and says what came back."""
    url = base.rstrip("/") + "/api/health"
    req = urllib.request.Request(url, headers={"User-Agent": "facebookexternalhit/1.1", "Range": "bytes=0-1023"})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            body = r.read(300).decode("utf8", "ignore")
            status, ctype = r.status, r.headers.get("Content-Type", "")
    except urllib.error.HTTPError as e:
        body = e.read(300).decode("utf8", "ignore")
        status, ctype = e.code, e.headers.get("Content-Type", "")
    except Exception as e:
        return f"CANNOT REACH {url}: {type(e).__name__}. The tunnel is not running or the address is wrong."
    flat = re.sub(r"\s+", " ", body)[:110]
    if "ERR_NGROK" in body or "ngrok" in body.lower() and "offline" in body.lower():
        return f"TUNNEL OFFLINE (status {status}): ngrok says this address is not online. Start ngrok and use the NEW address."
    if "text/html" in ctype:
        return f"GOT A WEB PAGE, NOT YOUR BACKEND (status {status}). Instagram sees HTML instead of your file. Body starts: {flat}"
    if status in (200, 206) and '"ok"' in body:
        return f"OK (status {status}): the address reaches your backend."
    return f"UNEXPECTED (status {status}, {ctype}): {flat}"


def public_urls() -> dict:
    found = {}
    for name, value in os.environ.items():
        v = value.strip().strip('"')
        if v.startswith("https://") and (any(w in v.lower() for w in TUNNEL_WORDS) or "PUBLIC" in name.upper()):
            found[name] = v
    return found


def main():
    import psycopg
    from dotenv import load_dotenv
    from psycopg.rows import dict_row
    load_dotenv()
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    fix = "--fix-images" in sys.argv

    with psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row) as conn:
        job_id = int(args[0]) if args else conn.execute("SELECT MAX(id) AS id FROM content_jobs").fetchone()["id"]
        print(f"\n=== Job {job_id}  (POST-{100000 + job_id}) ===")

        print("\n1) What each platform answered (saved by the publisher):")
        for r in conn.execute("SELECT platform, status, error FROM platform_posts WHERE job_id=%s ORDER BY platform", (job_id,)):
            print(f"  {r['platform']:<10} {r['status']:<10} {r['error'] or ''}")

        print("\n2) Media files:")
        assets = conn.execute("SELECT id, kind, storage_path FROM assets WHERE job_id=%s ORDER BY id", (job_id,)).fetchall()
        bad_images = []
        for a in assets:
            p = STORAGE / a["storage_path"]
            print(f"  asset {a['id']} ({a['kind']}): {a['storage_path']}")
            if not p.is_file():
                print("    MISSING on disk. The storage folder no longer has this file.")
                continue
            if a["kind"] == "image":
                issues = inspect_image(p)
                for i in issues:
                    print("    PROBLEM:", i)
                if any("JPEG" in i for i in issues):
                    bad_images.append((a["id"], p))
            else:
                probe = Path(os.environ.get("FFMPEG_PATH", "")).with_name("ffprobe.exe") if os.environ.get("FFMPEG_PATH") else None
                if probe and probe.exists():
                    out = subprocess.run([str(probe), "-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height,duration",
                                          "-of", "csv=p=0", str(p)], capture_output=True, text=True).stdout.strip()
                    print("    streams:", out.replace("\n", " | "))
                else:
                    print(f"    video file, {p.stat().st_size // 1024} KB (ffprobe not found, skipped details)")

        if fix and bad_images:
            from PIL import Image
            print("\n   Converting to JPEG ...")
            for asset_id, p in bad_images:
                with Image.open(p) as im:
                    new = p.with_suffix(".jpg")
                    im.convert("RGB").save(new, "JPEG", quality=92)
                conn.execute("UPDATE assets SET storage_path=%s WHERE id=%s", (str(new.relative_to(STORAGE)).replace("\\", "/"), asset_id))
                print(f"   asset {asset_id}: now {new.name} (the old file was kept)")
            conn.commit()

    print("\n3) The public address Instagram downloads from:")
    urls = public_urls()
    if not urls:
        print("  No https address found in .env. Instagram downloads files from the internet, so one is needed.")
        print("  Tell me which .env line holds it.")
    for name, url in urls.items():
        print(f"  {name} = {url}")
        print("   ->", probe_url(url))
    print()


if __name__ == "__main__":
    main()
