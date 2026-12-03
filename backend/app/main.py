"""QuantBuild API — conversational UI backend.

Endpoints drive the whole lifecycle: create a project from natural language,
run the multi-agent generation pipeline, stream agent events over WebSocket,
inspect artifacts, apply natural-language modifications, preview the generated
app in the sandbox and download it as a zip.
"""
from __future__ import annotations

import asyncio
import io
import json
import zipfile
from dataclasses import asdict
from pathlib import Path
from typing import Any

import httpx
from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, Response, StreamingResponse
from pydantic import BaseModel, Field

from .agents.orchestrator import ProjectManagerAgent
from .config import settings
from .core.context import ProjectContext, list_projects, new_project
from .core.events import bus
from .core.llm import llm_client
from .core.sandbox import sandbox

app = FastAPI(title="QuantBuild", version="1.0.0",
              description="AI-Powered Full-Stack Architecture Designer and "
                          "Intelligent Web Application Builder")

app.add_middleware(CORSMiddleware, allow_origins=["*"],
                   allow_credentials=False, allow_methods=["*"], allow_headers=["*"])

_running: dict[str, asyncio.Task] = {}


# ---------------------------------------------------------------------------
# request models
# ---------------------------------------------------------------------------

class CreateProjectRequest(BaseModel):
    requirement: str = Field(min_length=10)
    name: str | None = None


class ModifyRequest(BaseModel):
    instruction: str = Field(min_length=3)


class RenameProjectRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    pinned: bool | None = None
    archived: bool | None = None
    tags: list[str] | None = None
    notes: str | None = Field(default=None, max_length=5000)


class BulkDeleteRequest(BaseModel):
    ids: list[str] = Field(min_length=1, max_length=100)


# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------

def get_ctx_or_404(project_id: str) -> ProjectContext:
    ctx = ProjectContext.load(project_id)
    if ctx is None:
        raise HTTPException(404, f"Project '{project_id}' not found")
    return ctx


def project_state(ctx: ProjectContext) -> dict[str, Any]:
    data = asdict(ctx)
    data["file_structure"] = ctx.file_structure
    return data


def _post_process(ctx: ProjectContext, reason: str) -> None:
    try:
        versions_mod.create_snapshot(ctx, reason=reason)
    except Exception:
        pass
    try:
        quality_mod.run_quality_gates(ctx)
    except Exception:
        pass
    try:
        obs_mod.build_trace(ctx)
    except Exception:
        pass


async def run_pipeline_async(ctx: ProjectContext) -> None:
    loop = asyncio.get_running_loop()

    def work() -> None:
        ProjectManagerAgent(ctx).run_full_pipeline()
        _post_process(ctx, "generation-complete")

    task = loop.run_in_executor(None, work)
    _running[ctx.id] = asyncio.ensure_future(task)
    try:
        await _running[ctx.id]
    finally:
        _running.pop(ctx.id, None)


async def run_modification_async(ctx: ProjectContext, instruction: str) -> None:
    loop = asyncio.get_running_loop()

    def work() -> None:
        ProjectManagerAgent(ctx).run_modification(instruction)
        _post_process(ctx, f"modification:{instruction[:40]}")

    task = loop.run_in_executor(None, work)
    _running[ctx.id] = asyncio.ensure_future(task)
    try:
        await _running[ctx.id]
    finally:
        _running.pop(ctx.id, None)


# ---------------------------------------------------------------------------
# meta
# ---------------------------------------------------------------------------

@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "QuantBuild"}


@app.get("/api/config")
def config() -> dict[str, Any]:
    return {
        "llm_provider": llm_client.provider,
        "llm_model": llm_client.model,
        "llm_online": llm_client.online,
        "max_debug_iterations": settings.max_debug_iterations,
    }


@app.get("/api/projects")
def projects() -> list[dict[str, Any]]:
    return list_projects()


@app.get("/api/stats")
def stats() -> dict[str, Any]:
    items = list_projects()
    by_status: dict[str, int] = {}
    for p in items:
        by_status[p["status"]] = by_status.get(p["status"], 0) + 1
    return {
        "total": len(items),
        "generated": by_status.get("generated", 0),
        "failed": by_status.get("failed", 0),
        "in_progress": sum(v for k, v in by_status.items() if k in {"generating", "modifying", "created"}),
        "pinned": sum(1 for p in items if p.get("pinned")),
        "archived": sum(1 for p in items if p.get("archived")),
        "by_status": by_status,
    }


@app.post("/api/projects/bulk-delete")
def bulk_delete(req: BulkDeleteRequest) -> dict[str, Any]:
    import shutil
    deleted = []
    for pid in req.ids:
        ctx = ProjectContext.load(pid)
        if not ctx:
            continue
        sandbox.stop(pid)
        shutil.rmtree(ctx.root, ignore_errors=True)
        deleted.append(pid)
    return {"deleted": deleted, "count": len(deleted)}


# ---------------------------------------------------------------------------
# project lifecycle
# ---------------------------------------------------------------------------

@app.post("/api/projects", status_code=201)
async def create_project(req: CreateProjectRequest) -> dict[str, Any]:
    name = req.name or "Untitled App"
    ctx = new_project(name, req.requirement)
    ctx.mode = llm_client.provider
    ctx.save()
    # kick off the pipeline in the background
    asyncio.create_task(run_pipeline_async(ctx))
    return {"id": ctx.id, "name": ctx.name, "status": ctx.status}


@app.get("/api/projects/{project_id}")
def project_detail(project_id: str) -> dict[str, Any]:
    ctx = get_ctx_or_404(project_id)
    return project_state(ctx)


@app.delete("/api/projects/{project_id}")
def delete_project(project_id: str) -> dict[str, str]:
    ctx = get_ctx_or_404(project_id)
    sandbox.stop(project_id)
    import shutil
    shutil.rmtree(ctx.root, ignore_errors=True)
    return {"status": "deleted"}


@app.patch("/api/projects/{project_id}")
def update_project(project_id: str, req: RenameProjectRequest) -> dict[str, Any]:
    ctx = get_ctx_or_404(project_id)
    if req.name is not None and req.name.strip():
        ctx.name = req.name.strip()
    if req.pinned is not None:
        ctx.pinned = bool(req.pinned)
    if req.archived is not None:
        ctx.archived = bool(req.archived)
    if req.tags is not None:
        clean = []
        for t in req.tags:
            t = str(t).strip().lower()
            if t and t not in clean:
                clean.append(t[:32])
        ctx.tags = clean[:12]
    if req.notes is not None:
        ctx.notes = req.notes[:5000]
    ctx.save()
    return {"id": ctx.id, "name": ctx.name, "status": ctx.status, "pinned": ctx.pinned, "archived": ctx.archived, "tags": ctx.tags, "notes": ctx.notes}


@app.post("/api/projects/{project_id}/duplicate", status_code=201)
def duplicate_project(project_id: str) -> dict[str, Any]:
    ctx = get_ctx_or_404(project_id)
    import shutil, time as _time, uuid as _uuid
    base = "".join(c if c.isalnum() else "-" for c in (ctx.name + "-copy").lower()).strip("-") or "app-copy"
    base = "-".join(p for p in base.split("-") if p)[:40]
    new_id = f"{base}-{_uuid.uuid4().hex[:8]}"
    new_root = ctx.root.parent / new_id
    shutil.copytree(ctx.root, new_root)
    new_ctx = ProjectContext.load(new_id)
    if new_ctx is None:
        # fallback: patch project.json directly
        pj = new_root / "project.json"
        data = json.loads(pj.read_text(encoding="utf-8"))
        data["id"] = new_id
        data["name"] = f"{ctx.name} (Copy)"
        data["created_at"] = _time.time()
        pj.write_text(json.dumps(data, indent=2), encoding="utf-8")
        new_ctx = ProjectContext.load(new_id)
    if new_ctx is None:
        raise HTTPException(500, "Failed to duplicate project")
    new_ctx.id = new_id
    new_ctx.name = f"{ctx.name} (Copy)"
    new_ctx.created_at = _time.time()
    new_ctx.save()
    return {"id": new_ctx.id, "name": new_ctx.name, "status": new_ctx.status}


@app.post("/api/projects/{project_id}/modify")
async def modify_project(project_id: str, req: ModifyRequest) -> dict[str, str]:
    ctx = get_ctx_or_404(project_id)
    if ctx.id in _running:
        raise HTTPException(409, "Pipeline already running for this project")
    asyncio.create_task(run_modification_async(ctx, req.instruction))
    return {"status": "modifying"}


# ---------------------------------------------------------------------------
# artifacts
# ---------------------------------------------------------------------------

@app.get("/api/projects/{project_id}/files")
def project_files(project_id: str) -> list[str]:
    ctx = get_ctx_or_404(project_id)
    return ctx.file_structure


@app.get("/api/projects/{project_id}/files/content")
def file_content(project_id: str, path: str) -> dict[str, str]:
    ctx = get_ctx_or_404(project_id)
    if ".." in Path(path).parts:
        raise HTTPException(400, "Invalid path")
    content = ctx.read_generated_file(path)
    if content is None:
        raise HTTPException(404, f"File '{path}' not found")
    return {"path": path, "content": content}


@app.get("/api/projects/{project_id}/download")
def download_zip(project_id: str) -> StreamingResponse:
    ctx = get_ctx_or_404(project_id)
    if not ctx.generated_dir.exists():
        raise HTTPException(409, "Project has not been generated yet")
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as zf:
        for path in sorted(ctx.generated_dir.rglob("*")):
            if path.is_file():
                zf.write(path, path.relative_to(ctx.generated_dir))
    buffer.seek(0)
    filename = f"{ctx.name.lower().replace(' ', '-')}.zip"
    return StreamingResponse(buffer, media_type="application/zip",
                             headers={"Content-Disposition":
                                      f'attachment; filename="{filename}"'})


@app.get("/api/projects/{project_id}/metadata")
def project_metadata(project_id: str) -> dict[str, Any]:
    ctx = get_ctx_or_404(project_id)
    return {
        "id": ctx.id, "name": ctx.name, "status": ctx.status, "requirement": ctx.requirement,
        "created_at": ctx.created_at, "updated_at": getattr(ctx, "updated_at", ctx.created_at),
        "pinned": getattr(ctx, "pinned", False), "archived": getattr(ctx, "archived", False),
        "tags": getattr(ctx, "tags", []), "notes": getattr(ctx, "notes", ""),
        "app_type": ctx.specification.get("app_type", ""), "file_count": len(ctx.file_structure),
    }


# ---------------------------------------------------------------------------
# sandbox preview + live website preview
# ---------------------------------------------------------------------------

PREVIEW_HTML = """<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>__APP_NAME__ — Live Preview · QuantBuild</title>
    <link rel="stylesheet" href="/static/preview/preview.css" />
  </head>
  <body>
    <div id="root"></div>
    <script>
      window.__QB_API_BASE__ = __API_BASE__;
      window.__QB_PREVIEW_CONFIG__ = __CONFIG_JSON__;
    </script>
    <script src="/static/preview/bundle.js"></script>
  </body>
</html>
"""

PREVIEW_NOT_RUNNING_HTML = """<!doctype html>
<html lang="en">
  <head><meta charset="UTF-8"><title>Preview not running · QuantBuild</title>
  <style>body{font-family:system-ui;background:#0c0e17;color:#e2e8f0;display:flex;
  align-items:center;justify-content:center;height:100vh;margin:0}
  .card{max-width:32rem;text-align:center;background:#181a26;border:1px solid #1e2130;
  border-radius:1rem;padding:2.5rem}
  a{color:#818cf8}</style></head>
  <body><div class="card">
    <h1>⏸ Preview not running</h1>
    <p>Start the sandbox from the QuantBuild project page
    (<strong>▶ Run in Sandbox</strong>) and then open the website preview again.</p>
    <p><a href="/">← Back to QuantBuild</a></p>
  </div></body>
</html>
"""


@app.get("/preview/{project_id}", response_class=HTMLResponse)
def preview_page(project_id: str) -> HTMLResponse:
    """Serve the generated application's website as a live preview.

    One shared bundle (built from the same templates that produced the
    generated frontend) is configured per project at render time. The website
    talks to the sandbox backend through the same-origin proxy
    (/sandbox/{id}/...) so it works from any browser, on localhost or Render.
    """
    ctx = get_ctx_or_404(project_id)
    status = sandbox.status(project_id)
    if not status.get("running"):
        return HTMLResponse(PREVIEW_NOT_RUNNING_HTML, status_code=409)
    from .generators.frontend_gen import entity_ui_configs

    spec = ctx.specification
    config = {
        "entityConfigs": entity_ui_configs(spec.get("entities", [])),
        "appInfo": {
            "name": spec.get("name", ctx.name),
            "appType": spec.get("app_type", "Web Application"),
            "features": spec.get("features", [])[:9],
        },
    }
    html = (PREVIEW_HTML
            .replace("__APP_NAME__", spec.get("name", ctx.name))
            .replace("__API_BASE__", json.dumps(f"/sandbox/{project_id}"))
            .replace("__CONFIG_JSON__", json.dumps(config)))
    return HTMLResponse(html)


# ---------------------------------------------------------------------------
# same-origin proxy: browser → main server → sandbox subprocess
# ---------------------------------------------------------------------------

_PROXY_CLIENT = httpx.AsyncClient(timeout=120.0)


@app.api_route("/sandbox/{project_id}/{path:path}", methods=[
    "GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS", "HEAD"])
async def sandbox_proxy(project_id: str, path: str, request: Request) -> Response:
    """Forward API calls from the preview website to the sandbox backend.

    The browser only ever talks to the QuantBuild origin — the proxy hides the
    sandbox's localhost port, which makes the preview work identically on a
    local machine and on a deployed host (Render, etc.).
    """
    inst = sandbox.instance(project_id)
    if inst is None or inst.process.poll() is not None:
        raise HTTPException(409, "Sandbox is not running — start it first")
    url = f"http://127.0.0.1:{inst.port}/{path}"
    body = await request.body()
    headers = {k: v for k, v in request.headers.items()
               if k.lower() not in ("host", "content-length", "connection")}
    resp = await _PROXY_CLIENT.request(
        request.method, url, params=request.query_params,
        content=body or None, headers=headers)
    return Response(
        content=resp.content, status_code=resp.status_code,
        headers={k: v for k, v in resp.headers.items()
                 if k.lower() not in ("content-encoding", "transfer-encoding",
                                      "content-length", "connection")})


@app.post("/api/projects/{project_id}/preview")
def start_preview(project_id: str) -> dict[str, Any]:
    ctx = get_ctx_or_404(project_id)
    backend_dir = ctx.generated_dir / "backend"
    if not backend_dir.exists():
        raise HTTPException(409, "Project has not been generated yet")
    try:
        inst = sandbox.start(project_id, backend_dir)
    except RuntimeError as exc:
        raise HTTPException(500, str(exc)) from exc
    return {"running": True, "url": inst.url, "docs": f"{inst.url}/docs",
            "health": f"{inst.url}/health"}


@app.get("/api/projects/{project_id}/preview")
def preview_status(project_id: str) -> dict[str, Any]:
    return sandbox.status(project_id)


@app.delete("/api/projects/{project_id}/preview")
def stop_preview(project_id: str) -> dict[str, bool]:
    return {"stopped": sandbox.stop(project_id)}


# ---------------------------------------------------------------------------
# v2 "extreme" features: versions, chat, quality, traces, migrations, eval,
# plugins, templates, export, deploy automation
# ---------------------------------------------------------------------------

from .core import versions as versions_mod
from .core import chat as chat_mod
from .core import quality as quality_mod
from .core import observability as obs_mod
from .core import migrations as migrations_mod
from .core import eval_harness as eval_mod
from .core import plugins as plugins_mod
from .core import templates_lib as templates_mod
from .core import export as export_mod


class ChatRequest(BaseModel):
    message: str = Field(min_length=1)


class MigrationRequest(BaseModel):
    instruction: str = Field(min_length=3)


class RollbackRequest(BaseModel):
    version_id: str


class ExportRequest(BaseModel):
    create_bundle: bool = True
    try_github: bool = False
    repo_name: str | None = None


class PluginRunRequest(BaseModel):
    plugin: str


class WizardComposeRequest(BaseModel):
    domain: str = "Web Application"
    roles: list[str] = Field(default_factory=list)
    entities: list[str] = Field(default_factory=list)
    features: list[str] = Field(default_factory=list)
    extra: str = ""


# --- versions/time-travel -------------------------------------------------

@app.get("/api/projects/{project_id}/versions")
def list_versions(project_id: str) -> list[dict[str, Any]]:
    ctx = get_ctx_or_404(project_id)
    return versions_mod.list_versions(ctx)


@app.post("/api/projects/{project_id}/versions")
def create_version(project_id: str) -> dict[str, Any]:
    ctx = get_ctx_or_404(project_id)
    snap = versions_mod.create_snapshot(ctx, reason="manual")
    ctx.save()
    return snap


@app.get("/api/projects/{project_id}/versions/diff")
def diff_versions(project_id: str, a: str = "current", b: str = "current") -> dict[str, Any]:
    ctx = get_ctx_or_404(project_id)
    return versions_mod.diff_versions(ctx, a, b)


@app.post("/api/projects/{project_id}/versions/rollback")
def rollback_version(project_id: str, req: RollbackRequest) -> dict[str, Any]:
    ctx = get_ctx_or_404(project_id)
    return versions_mod.rollback(ctx, req.version_id)


# --- chat (RAG over artifacts) --------------------------------------------

@app.post("/api/projects/{project_id}/chat")
def project_chat(project_id: str, req: ChatRequest) -> dict[str, Any]:
    ctx = get_ctx_or_404(project_id)
    result = chat_mod.chat(ctx, req.message, ctx.chat_history)
    ctx.chat_history = (ctx.chat_history + [
        {"role": "user", "content": req.message},
        {"role": "assistant", "content": result["answer"]},
    ])[-40:]
    ctx.save()
    return result


# --- quality gates --------------------------------------------------------

@app.get("/api/projects/{project_id}/quality")
def project_quality(project_id: str) -> dict[str, Any]:
    ctx = get_ctx_or_404(project_id)
    return quality_mod.run_quality_gates(ctx)


# --- observability / trace ------------------------------------------------

@app.get("/api/projects/{project_id}/trace")
def project_trace(project_id: str) -> dict[str, Any]:
    ctx = get_ctx_or_404(project_id)
    return obs_mod.build_trace(ctx)


# --- NL migrations --------------------------------------------------------

@app.post("/api/projects/{project_id}/migrate")
def project_migrate(project_id: str, req: MigrationRequest) -> dict[str, Any]:
    ctx = get_ctx_or_404(project_id)
    return migrations_mod.analyze_migration(ctx, req.instruction)


# --- eval harness ---------------------------------------------------------

@app.get("/api/eval")
def eval_harness() -> dict[str, Any]:
    return eval_mod.run_eval()


# --- plugins / agent SDK --------------------------------------------------

@app.get("/api/plugins")
def list_plugins() -> list[dict[str, Any]]:
    return plugins_mod.discover_plugins()


@app.post("/api/projects/{project_id}/plugins/run")
def run_plugin(project_id: str, req: PluginRunRequest) -> dict[str, Any]:
    ctx = get_ctx_or_404(project_id)
    return plugins_mod.run_plugin(ctx, req.plugin)


# --- template gallery & wizard --------------------------------------------

@app.get("/api/templates")
def list_templates() -> list[dict[str, Any]]:
    return templates_mod.list_templates()


@app.get("/api/templates/wizard")
def template_wizard() -> dict[str, Any]:
    return templates_mod.wizard()


@app.post("/api/templates/compose")
def compose_template(req: WizardComposeRequest) -> dict[str, str]:
    text = templates_mod.compose_requirement(req.domain, req.roles, req.entities, req.features, req.extra)
    return {"requirement": text}


# --- export / GitHub ------------------------------------------------------

@app.post("/api/projects/{project_id}/export")
def export_project(project_id: str, req: ExportRequest) -> dict[str, Any]:
    ctx = get_ctx_or_404(project_id)
    return export_mod.export_git(ctx, req.create_bundle, req.try_github, req.repo_name)


@app.get("/api/projects/{project_id}/export/bundle")
def download_bundle(project_id: str):
    ctx = get_ctx_or_404(project_id)
    bundle = ctx.root / f"{ctx.id}.bundle"
    if not bundle.exists():
        raise HTTPException(404, "No git bundle yet. Use Export first.")
    return StreamingResponse(open(bundle, "rb"), media_type="application/octet-stream",
                             headers={"Content-Disposition": f'attachment; filename="{bundle.name}"'})


# --- deploy automation (guided, free-tier friendly) -----------------------

@app.get("/api/projects/{project_id}/deploy/guide")
def deploy_guide(project_id: str) -> dict[str, Any]:
    ctx = get_ctx_or_404(project_id)
    name = ctx.name.lower().replace(" ", "-")
    return {
        "project": ctx.name,
        "targets": [
            {
                "name": "Render (free)",
                "steps": [
                    "Push QuantBuild repo or the generated app to GitHub",
                    "dashboard.render.com → New Web Service → connect repo",
                    "Build: pip install -r backend/requirements.txt && cd frontend && npm install && npm run build",
                    "Start: python run.py",
                    "Set env PYTHON_VERSION=3.12; deploy → https://<name>.onrender.com",
                ],
                "requires_api": False,
            },
            {
                "name": "Docker (local/VPS)",
                "steps": [
                    "cd generated project folder",
                    "docker compose up --build",
                    "API at :8000, Frontend at :5173 (or as configured)",
                ],
                "requires_api": False,
            },
            {
                "name": "Cloudflare Containers",
                "steps": [
                    "npm install (root) then npm run deploy",
                    "Requires Cloudflare account (free tier available) and wrangler login",
                ],
                "requires_api": False,
                "note": "Cloudflare account auth needed; no paid API keys.",
            },
        ],
        "generated_deploy_files": (ctx.deployment or {}).get("files", []),
    }


# ---------------------------------------------------------------------------
# websocket: live agent events
# ---------------------------------------------------------------------------

@app.websocket("/ws/projects/{project_id}")
async def project_events(ws: WebSocket, project_id: str) -> None:
    await ws.accept()
    queue = bus.subscribe(project_id)
    try:
        # replay history so late joiners see the full story
        for event in bus.history(project_id):
            await ws.send_text(json.dumps(event))
        while True:
            event = await queue.get()
            await ws.send_text(json.dumps(event))
    except WebSocketDisconnect:
        pass
    finally:
        bus.unsubscribe(project_id, queue)


# ---------------------------------------------------------------------------
# static assets (live-preview bundle) + optional built frontend
# ---------------------------------------------------------------------------

from fastapi.staticfiles import StaticFiles

STATIC_DIR = Path(__file__).resolve().parent / "static"
STATIC_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

FRONTEND_DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True), name="frontend")
