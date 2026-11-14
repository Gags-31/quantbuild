"""Plugin / custom agent SDK (lightweight)."""
from __future__ import annotations

import importlib.util
import inspect
from pathlib import Path
from typing import Any, TYPE_CHECKING

from ..config import WORKSPACE_DIR

if TYPE_CHECKING:
    from .context import ProjectContext

PLUGINS_DIR = WORKSPACE_DIR.parent / "plugins"


def discover_plugins() -> list[dict[str, Any]]:
    """Discover plugin agents in the /plugins directory."""
    PLUGINS_DIR.mkdir(parents=True, exist_ok=True)
    found = []
    for path in sorted(PLUGINS_DIR.glob("*.py")):
        if path.name.startswith("_"):
            continue
        found.append({
            "name": path.stem,
            "path": str(path),
            "kind": "agent_plugin",
            "enabled": True,
        })
    # also ship example manifest
    manifest = PLUGINS_DIR / "README.md"
    if not manifest.exists():
        manifest.write_text(
            "# QuantBuild Plugins\n\n"
            "Drop a Python file here to extend the pipeline.\n\n"
            "Contract:\n"
            "- define `AGENT_NAME = \"My Agent\"`\n"
            "- define `STAGE = \"custom\"`\n"
            "- define `def run(ctx): ...` which receives ProjectContext and returns a dict/result\n\n"
            "Plugins are discovered automatically and can be invoked via the Plugins API.\n",
            encoding="utf-8",
        )
    return found


def run_plugin(ctx: "ProjectContext", plugin_name: str) -> dict[str, Any]:
    path = PLUGINS_DIR / f"{plugin_name}.py"
    if not path.exists():
        raise FileNotFoundError(f"Plugin '{plugin_name}' not found")
    spec = importlib.util.spec_from_file_location(f"qb_plugin_{plugin_name}", path)
    if spec is None or spec.loader is None:
        raise RuntimeError("Failed to load plugin module")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)  # type: ignore
    agent_name = getattr(mod, "AGENT_NAME", plugin_name)
    ctx.emit(agent_name, getattr(mod, "STAGE", "plugin"), "started", f"Running plugin {plugin_name}")
    if hasattr(mod, "run"):
        result = mod.run(ctx)
    else:
        result = {"status": "no_run_function"}
    ctx.plugins = [*(getattr(ctx, "plugins", None) or []), {"plugin": plugin_name, "agent": agent_name, "result": str(result)[:500]}][-50:]
    ctx.save()
    ctx.emit(agent_name, getattr(mod, "STAGE", "plugin"), "finished", f"Plugin {plugin_name} completed")
    return {"plugin": plugin_name, "agent": agent_name, "result": result}
