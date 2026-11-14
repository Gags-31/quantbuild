"""Project versioning: snapshot, list, diff, rollback."""
from __future__ import annotations

import difflib
import json
import shutil
import time
from dataclasses import asdict
from pathlib import Path
from typing import Any, TYPE_CHECKING

if TYPE_CHECKING:
    from .context import ProjectContext


def _versions_dir(ctx: "ProjectContext") -> Path:
    d = ctx.root / "versions"
    d.mkdir(parents=True, exist_ok=True)
    return d


def create_snapshot(ctx: "ProjectContext", reason: str = "manual") -> dict[str, Any]:
    """Snapshot project.json + generated files as a version."""
    ts = int(time.time() * 1000)
    vid = f"v{ts}"
    vdir = _versions_dir(ctx) / vid
    vdir.mkdir(parents=True, exist_ok=True)

    # snapshot metadata + project state
    meta = {
        "id": vid,
        "reason": reason,
        "created_at": time.time(),
        "status": ctx.status,
        "file_count": len(ctx.file_structure),
    }
    (vdir / "project.json").write_text(
        json.dumps(asdict(ctx), indent=2, default=str), encoding="utf-8"
    )

    # snapshot generated files
    gen_src = ctx.generated_dir
    gen_dst = vdir / "generated"
    if gen_src.exists():
        shutil.copytree(gen_src, gen_dst, dirs_exist_ok=True)

    (vdir / "meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return meta


def list_versions(ctx: "ProjectContext") -> list[dict[str, Any]]:
    vdir = ctx.root / "versions"
    if not vdir.exists():
        return []
    items = []
    for p in sorted(vdir.iterdir(), reverse=True):
        meta_path = p / "meta.json"
        if meta_path.exists():
            try:
                items.append(json.loads(meta_path.read_text(encoding="utf-8")))
            except Exception:
                items.append({"id": p.name, "reason": "unknown", "created_at": 0})
    return items


def diff_versions(ctx: "ProjectContext", a: str, b: str) -> dict[str, Any]:
    """Unified diff between two snapshots (or 'current' for live state)."""
    def files_for(vid: str) -> dict[str, str]:
        if vid == "current":
            base = ctx.generated_dir
        else:
            base = ctx.root / "versions" / vid / "generated"
        out: dict[str, str] = {}
        if base.exists():
            for f in base.rglob("*"):
                if f.is_file():
                    try:
                        out[str(f.relative_to(base)).replace("\\", "/")] = f.read_text(
                            encoding="utf-8", errors="replace"
                        )
                    except Exception:
                        pass
        return out

    fa, fb = files_for(a), files_for(b)
    all_paths = sorted(set(fa) | set(fb))
    changes = []
    for p in all_paths:
        if p not in fa:
            changes.append({"path": p, "status": "added", "diff": ""})
        elif p not in fb:
            changes.append({"path": p, "status": "removed", "diff": ""})
        elif fa[p] != fb[p]:
            diff = "\n".join(difflib.unified_diff(
                fa[p].splitlines(), fb[p].splitlines(),
                fromfile=f"{a}/{p}", tofile=f"{b}/{p}", lineterm=""
            ))
            changes.append({"path": p, "status": "modified", "diff": diff[:8000]})
    return {"a": a, "b": b, "changed": len(changes), "changes": changes[:200]}


def rollback(ctx: "ProjectContext", vid: str) -> dict[str, Any]:
    """Restore project state and generated files from a snapshot."""
    vdir = ctx.root / "versions" / vid
    snap_project = vdir / "project.json"
    if not snap_project.exists():
        raise FileNotFoundError(f"Version {vid} not found")

    # snapshot current before rollback
    create_snapshot(ctx, reason=f"pre-rollback-to-{vid}")

    data = json.loads(snap_project.read_text(encoding="utf-8"))
    # restore generated files
    snap_gen = vdir / "generated"
    if ctx.generated_dir.exists():
        shutil.rmtree(ctx.generated_dir)
    if snap_gen.exists():
        shutil.copytree(snap_gen, ctx.generated_dir)

    # restore key fields but keep id/root identity
    keep_id = ctx.id
    keep_name = ctx.name
    keep_req = ctx.requirement
    for k, v in data.items():
        if k in ("id", "root"):
            continue
        if hasattr(ctx, k):
            setattr(ctx, k, v)
    ctx.id = keep_id
    ctx.status = "generated"
    ctx.save()
    return {"rolled_back_to": vid, "status": ctx.status}
