"""Export projects to git / GitHub (local-first, free)."""
from __future__ import annotations

import io
import os
import shutil
import subprocess
import zipfile
from pathlib import Path
from typing import Any, TYPE_CHECKING

if TYPE_CHECKING:
    from .context import ProjectContext


def _run(cmd: list[str], cwd: Path, timeout: int = 60) -> tuple[int, str]:
    try:
        r = subprocess.run(cmd, cwd=str(cwd), capture_output=True, text=True, timeout=timeout)
        out = (r.stdout or "") + (r.stderr or "")
        return r.returncode, out.strip()
    except Exception as e:
        return 1, str(e)


def export_git(ctx: "ProjectContext", create_bundle: bool = True, try_github: bool = False, repo_name: str | None = None) -> dict[str, Any]:
    """Initialize a git repo in the generated project and optionally bundle/push."""
    gen = ctx.generated_dir
    if not gen.exists():
        return {"ok": False, "error": "Project not generated yet"}
    git_dir = gen / ".git"
    steps = []
    if not git_dir.exists():
        code, out = _run(["git", "init"], gen)
        steps.append({"step": "git init", "code": code, "out": out[:400]})
        _run(["git", "config", "user.email", "quantbuild@local"], gen)
        _run(["git", "config", "user.name", "QuantBuild"], gen)
    else:
        steps.append({"step": "git init", "code": 0, "out": "already initialized"})

    # ensure .gitignore
    gi = gen / ".gitignore"
    if not gi.exists():
        gi.write_text("__pycache__/\n*.pyc\n.env\nnode_modules/\ndist/\n*.db\n.pytest_cache/\n", encoding="utf-8")

    _run(["git", "add", "-A"], gen)
    code_c, out_c = _run(["git", "commit", "-m", f"QuantBuild export: {ctx.name}", "--allow-empty"], gen)
    steps.append({"step": "git commit", "code": code_c, "out": out_c[:400]})

    bundle_path = None
    if create_bundle:
        bname = f"{ctx.id}.bundle"
        bundle_path = str(ctx.root / bname)
        code_b, out_b = _run(["git", "bundle", "create", bundle_path, "--all"], gen)
        steps.append({"step": "git bundle", "code": code_b, "out": out_b[:300], "path": bundle_path if code_b == 0 else None})
        if code_b != 0:
            bundle_path = None

    remote = None
    pushed = False
    if try_github and shutil.which("gh"):
        name = repo_name or ctx.name.lower().replace(" ", "-")
        # try create; if exists, just add remote/push
        code_gh, out_gh = _run(["gh", "repo", "create", name, "--private", "--source=.", "--push"], gen, timeout=120)
        steps.append({"step": "gh repo create/push", "code": code_gh, "out": out_gh[:500]})
        pushed = code_gh == 0
        if pushed:
            remote = out_gh.splitlines()[-1] if out_gh else name
    elif try_github:
        steps.append({"step": "gh", "code": 1, "out": "GitHub CLI (gh) not installed; bundle created for manual push."})

    result = {"ok": True, "steps": steps, "bundle": bundle_path, "remote": remote, "pushed": pushed}
    ctx.export_info = result
    ctx.save()
    return result
