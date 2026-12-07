
from pathlib import Path
import re
import shutil

AGENT = Path(__file__).with_name("agent.py")

if not AGENT.exists():
    raise SystemExit("agent.py was not found in this folder.")

source = AGENT.read_text(encoding="utf-8")


def replace_function(source, name, replacement):
    lines = source.splitlines(keepends=True)

    starts = [
        i for i, line in enumerate(lines)
        if line.startswith(f"def {name}(")
    ]

    if len(starts) != 1:
        raise RuntimeError(
            f"Expected exactly one function named {name}; found {len(starts)}."
        )

    start = starts[0]
    end = start + 1

    while end < len(lines):
        line = lines[end]

        if (
            line.startswith("def ")
            or line.startswith("class ")
            or (line.startswith("#") and "----" in line)
        ):
            break

        end += 1

    lines[start:end] = [replacement.rstrip() + "\n\n"]
    return "".join(lines)


IMAGE_ORDER = r'''
def image_provider_order():
    """Hugging Face first; Cloudflare is the automatic fallback."""
    choice = (
        os.environ.get("IMAGE_PROVIDER", "huggingface")
        .strip()
        .lower()
        .replace("hf", "huggingface")
    )

    if choice.endswith("_only"):
        name = choice[:-5]
        if name not in IMAGE_PROVIDERS:
            raise RuntimeError(f"Unknown image provider: {choice}")
        return [name]

    if choice not in IMAGE_PROVIDERS:
        raise RuntimeError(
            f"Unknown IMAGE_PROVIDER '{choice}'. "
            f"Choose: {', '.join(IMAGE_PROVIDERS)}"
        )

    return [choice] + [
        name for name in IMAGE_PROVIDERS if name != choice
    ]
'''

IMAGE_FETCH = r'''
def fetch_image(prompt: str):
    """Return image bytes, extension and the provider that generated it."""
    errors = []

    for name in image_provider_order():
        try:
            raw, ext = IMAGE_PROVIDERS[name](prompt)

            if not raw or len(raw) < 1000:
                raise RuntimeError("Provider returned an empty image")

            with Image.open(io.BytesIO(raw)) as check:
                check.verify()

            print(f"[agent] Image generated successfully using {name}")

            if errors:
                print(
                    "[agent] Image fallback history: "
                    + " | ".join(errors)[:500]
                )

            return raw, ext, name

        except Exception as e:
            message = f"{type(e).__name__}: {str(e)[:250]}"
            errors.append(f"{name}: {message}")
            print(f"[agent] Image provider {name} failed: {message}")

    raise RuntimeError(
        "All image providers failed: " + " | ".join(errors)[:600]
    )
'''

VIDEO_FUNCTIONS = r'''
def fetch_video_huggingface(prompt: str):
    """Generate a video using Hugging Face Inference Providers."""

    token = os.environ.get("HF_TOKEN", "").strip()
    if not token:
        raise RuntimeError("HF_TOKEN is missing from .env")

    model = os.environ.get(
        "HF_VIDEO_MODEL",
        "Wan-AI/Wan2.2-TI2V-5B"
    ).strip()

    provider = os.environ.get(
        "HF_VIDEO_PROVIDER",
        "fal-ai"
    ).strip()

    if not model:
        raise RuntimeError("HF_VIDEO_MODEL is empty")

    if not provider:
        raise RuntimeError("HF_VIDEO_PROVIDER is empty")

    client = InferenceClient(
        provider=provider,
        api_key=token,
        timeout=600,
    )

    video = client.text_to_video(
        prompt=prompt,
        model=model,
    )

    if not isinstance(video, (bytes, bytearray)):
        raise RuntimeError(
            "Hugging Face returned an unexpected video response."
        )

    raw = bytes(video)

    if len(raw) < 10000:
        raise RuntimeError("Hugging Face returned an empty video.")

    if b"ftyp" not in raw[:32]:
        raise RuntimeError("Hugging Face did not return a valid MP4.")

    return raw


def build_ffmpeg_video(imgs, caps, secs, folder):
    """Create the original image-storyboard video as a fallback."""

    ffmpeg = os.environ.get("FFMPEG_PATH") or shutil.which("ffmpeg")

    if not ffmpeg:
        raise RuntimeError("FFmpeg is not installed on this server.")

    n = len(imgs)
    frames = max(25, int(secs / n * 25))
    clips = []

    for i, row in enumerate(imgs):
        source = STORAGE_DIR / row["storage_path"]

        with Image.open(source) as original:
            frame = _cover(original.convert("RGB"))

        frame = _caption(
            frame,
            caps[i] if i < len(caps) else ""
        )

        png = folder / f"scene_{i + 1}.png"
        frame.save(png)

        clip = folder / f"scene_{i + 1}.mp4"

        zoom = (
            "'min(zoom+0.0012,1.25)'"
            if i % 2 == 0
            else "'if(eq(on,1),1.25,max(zoom-0.0012,1.0))'"
        )

        fade_out = max(0.1, frames / 25 - 0.4)

        vf = (
            f"scale=2160:2160,"
            f"zoompan=z={zoom}:"
            f"x='iw/2-(iw/zoom/2)':"
            f"y='ih/2-(ih/zoom/2)':"
            f"d={frames}:s=1080x1080:fps=25,"
            f"fade=t=in:st=0:d=0.4,"
            f"fade=t=out:st={fade_out:.2f}:d=0.4,"
            f"format=yuv420p"
        )

        proc = subprocess.run(
            [
                ffmpeg, "-y", "-i", str(png),
                "-vf", vf,
                "-c:v", "libx264",
                "-pix_fmt", "yuv420p",
                str(clip),
            ],
            capture_output=True,
            text=True,
            timeout=180,
        )

        if proc.returncode != 0 or not clip.is_file():
            raise RuntimeError(
                "FFmpeg scene creation failed: " + proc.stderr[-500:]
            )

        clips.append(clip)

    out = folder / "video_1.mp4"

    cmd = [ffmpeg, "-y"]

    for clip in clips:
        cmd += ["-i", str(clip)]

    cmd += [
        "-filter_complex",
        "".join(f"[{i}:v]" for i in range(n))
        + f"concat=n={n}:v=1:a=0[v]",
        "-map", "[v]",
        "-c:v", "libx264",
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        str(out),
    ]

    proc = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        timeout=240,
    )

    if proc.returncode != 0 or not out.is_file():
        raise RuntimeError(
            "FFmpeg final video creation failed: " + proc.stderr[-500:]
        )

    for clip in clips:
        clip.unlink(missing_ok=True)

    return out


def tool_generate_video(pool, job_id, a):
    """Hugging Face video first, with the existing FFmpeg fallback."""

    if failures(pool, job_id, "generate_video") >= 2:
        return {
            "error": (
                "Video generation has failed repeatedly. "
                "Do not retry. Submit the draft without a video."
            )
        }

    try:
        secs = max(8, min(20, int(a.get("seconds") or 20)))
    except (TypeError, ValueError):
        secs = 20

    with pool.connection() as conn:
        job = conn.execute(
            "SELECT instruction FROM content_jobs WHERE id=%s",
            (job_id,),
        ).fetchone()

        imgs = conn.execute(
            """
            SELECT storage_path
            FROM assets
            WHERE job_id=%s AND kind='image'
            ORDER BY id
            """,
            (job_id,),
        ).fetchall()

        steps = conn.execute(
            """
            SELECT input
            FROM job_steps
            WHERE job_id=%s
              AND tool_name='generate_image'
              AND status='done'
            ORDER BY step_no
            """,
            (job_id,),
        ).fetchall()

        have = conn.execute(
            """
            SELECT COUNT(*) AS n
            FROM assets
            WHERE job_id=%s AND kind='video'
            """,
            (job_id,),
        ).fetchone()["n"]

    if len(imgs) < 2:
        return {
            "error": (
                "Generate at least 2 scene images first "
                "(4 or 5 is best), then call generate_video."
            )
        }

    if have:
        return {"error": "A video already exists for this job."}

    folder = STORAGE_DIR / f"job_{job_id}"
    folder.mkdir(parents=True, exist_ok=True)

    caps = [
        str((step["input"] or {}).get("caption", "")).strip()[:60]
        for step in steps
    ]

    instruction = str((job or {}).get("instruction") or "").strip()

    scene_description = "; ".join(
        caption for caption in caps if caption
    )

    prompt = (
        "Create a polished cinematic square-format social media video. "
        f"Subject and topic: {instruction[:900]}. "
        f"Visual story progression: {scene_description[:700]}. "
        "Keep the subject and visual style consistent throughout. "
        "Use natural motion, smooth camera movement, coherent scenes "
        "and professional lighting. No text, letters, logos or watermarks. "
        "Do not depict recognizable real people."
    )

    selected = (
        os.environ.get("VIDEO_PROVIDER", "huggingface")
        .strip()
        .lower()
        .replace("hf", "huggingface")
    )

    errors = []
    provider_used = None
    output = folder / "video_1.mp4"

    if selected not in ("huggingface", "huggingface_only", "ffmpeg"):
        return {
            "error": (
                f"Unknown VIDEO_PROVIDER '{selected}'. "
                "Choose huggingface or ffmpeg."
            )
        }

    # Primary: Hugging Face Wan video generation.
    if selected in ("huggingface", "huggingface_only"):
        try:
            raw = fetch_video_huggingface(prompt)
            output.write_bytes(raw)
            provider_used = "huggingface"
            print("[agent] Video generated successfully using Hugging Face.")

        except Exception as e:
            message = f"{type(e).__name__}: {str(e)[:400]}"
            errors.append("Hugging Face: " + message)
            print("[agent] Hugging Face video generation failed: " + message)

            if selected == "huggingface_only":
                return {
                    "error": (
                        "Hugging Face video generation failed: "
                        + message
                        + ". FFmpeg fallback is disabled."
                    )
                }

    # Fallback: original FFmpeg scene-image storyboard.
    if provider_used is None:
        try:
            output = build_ffmpeg_video(imgs, caps, secs, folder)
            provider_used = "ffmpeg"
            print("[agent] Video generated using FFmpeg fallback.")

        except Exception as e:
            errors.append(
                f"FFmpeg: {type(e).__name__}: {str(e)[:400]}"
            )
            return {
                "error": (
                    "All video generation methods failed: "
                    + " | ".join(errors)[:900]
                    + ". You can submit the draft without a video."
                )
            }

    if not output.is_file() or output.stat().st_size < 10000:
        return {"error": "Generated video file is missing or invalid."}

    rel = str(output.relative_to(STORAGE_DIR)).replace("\\", "/")

    with pool.connection() as conn:
        row = conn.execute(
            """
            INSERT INTO assets (job_id, kind, storage_path, provider)
            VALUES (%s, 'video', %s, %s)
            RETURNING id
            """,
            (job_id, rel, provider_used),
        ).fetchone()

    return {
        "ok": True,
        "asset_id": row["id"],
        "provider": provider_used,
        "seconds_requested": secs,
        "fallback_used": provider_used == "ffmpeg",
    }
'''


# Replace only the three media functions/sections.
updated = source
updated = replace_function(updated, "image_provider_order", IMAGE_ORDER)
updated = replace_function(updated, "fetch_image", IMAGE_FETCH)
updated = replace_function(updated, "tool_generate_video", VIDEO_FUNCTIONS)

# Verify that the expected functions and tool registry still exist.
required = [
    "def brains(",
    "def chat(",
    "def fetch_image_huggingface(",
    "def fetch_image_cloudflare(",
    "def tool_write_copy(",
    "def tool_generate_image(",
    "def tool_generate_video(",
    "def tool_submit(",
    "def run_tool(",
    "def run_agent(",
    '"generate_video": tool_generate_video',
]

missing = [item for item in required if item not in updated]

if missing:
    raise RuntimeError(
        "Update cancelled. Missing expected code: " + ", ".join(missing)
    )

# Check syntax before replacing the original file.
compile(updated, str(AGENT), "exec")

backup = AGENT.with_name("agent.py.before_hf_media.bak")
shutil.copy2(AGENT, backup)

AGENT.write_text(updated, encoding="utf-8")

print("SUCCESS: agent.py updated.")
print(f"Backup: {backup}")
print("Image: Hugging Face primary, Cloudflare fallback.")
print("Video: Hugging Face primary, FFmpeg fallback.")
print("Other agent functions were preserved.")
