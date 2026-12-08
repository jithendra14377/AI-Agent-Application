"""Makes agent.py generate images through image_providers.py (Cloudflare with Hugging Face fallback).

Run from the aiagentbackend folder with the venv active:
    python patch_agent_images.py
It saves a backup as agent.py.bak and changes only the fetch_image function.
If it cannot find that function it changes nothing.
"""
import ast
import shutil
import sys
from pathlib import Path

AGENT = Path("agent.py")
if not AGENT.exists():
    sys.exit("Cannot find agent.py. Run this from the aiagentbackend folder.")
if not Path("image_providers.py").exists():
    sys.exit("image_providers.py is not in this folder yet. Save it here first.")

src = AGENT.read_text(encoding="utf-8")
if "from image_providers import generate_image" in src:
    sys.exit("agent.py is already patched. Nothing to do.")

tree = ast.parse(src)
node = next((n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == "fetch_image"), None)
if node is None:
    sys.exit("Could not find a function named fetch_image in agent.py. Nothing was changed.\n"
             "Send me agent.py and I will adjust the patch.")

NEW = '''def fetch_image(prompt: str, *args, **kwargs):
    """Images come from image_providers.py: Cloudflare first, Hugging Face as backup (see IMAGE_PROVIDERS in .env)."""
    from image_providers import generate_image
    return generate_image(prompt)
'''

lines = src.splitlines(keepends=True)
start = (min(d.lineno for d in node.decorator_list) if node.decorator_list else node.lineno) - 1
lines[start:node.end_lineno] = [NEW]

shutil.copy(AGENT, AGENT.with_name("agent.py.bak"))
AGENT.write_text("".join(lines), encoding="utf-8")
ast.parse(AGENT.read_text(encoding="utf-8"))   # make sure the result is valid Python
print("Done. agent.py now uses image_providers.py. Backup saved as agent.py.bak")
