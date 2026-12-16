"""Lets the super admin switch AI models off on the AI Model Management screen.
 
A switched-off model disappears from the users' model lists AND is skipped by the agent, including in Auto.
install(pool) is called once from main.py. It wraps agent.brains() and media._ready() so the rest of
agent.py and media.py work exactly as before.
"""
import time
 
import agent
import media
 
_cache = {"at": 0.0, "off": set()}
_pool = None
_orig_brains = agent.brains
_orig_ready = media._ready
 
 
def disabled_ids() -> set:
    if _pool is None:
        return set()
    if time.time() - _cache["at"] > 10:
        try:
            with _pool.connection() as conn:
                rows = conn.execute("SELECT model_id FROM ai_model_settings WHERE NOT enabled").fetchall()
            _cache.update(at=time.time(), off={r["model_id"] for r in rows})
        except Exception:
            _cache["at"] = time.time()  # table missing (schema_012 not run yet): everything stays on
    return _cache["off"]
 
 
def clear_cache():
    _cache["at"] = 0.0
 
 
def all_brains():
    """Every configured text model, switched off or not (for the admin screen)."""
    return _orig_brains()
 
 
def _brains():
    off = disabled_ids()
    out = []
    for b in _orig_brains():
        models = [m for m in b["models"] if f"{b['idx']}:{m}" not in off]
        if models:
            out.append({**b, "models": models})
    return out
 
 
def _ready(m):
    return m["id"] not in disabled_ids() and _orig_ready(m)
 
 
def media_ready_ignoring_switch(m) -> bool:
    return _orig_ready(m)
 
 
def install(pool):
    global _pool
    _pool = pool
    agent.brains = _brains
    media._ready = _ready
 