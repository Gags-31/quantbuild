"""Offline RAG chat over project artifacts."""
from __future__ import annotations

import re
from pathlib import Path
from typing import Any, TYPE_CHECKING

if TYPE_CHECKING:
    from .context import ProjectContext


def _gather_corpus(ctx: "ProjectContext") -> list[tuple[str, str]]:
    """(source, text) chunks from all project knowledge."""
    chunks: list[tuple[str, str]] = []
    # spec
    spec = ctx.specification or {}
    chunks.append(("specification", f"App: {spec.get('name','')} type={spec.get('app_type','')} domain={spec.get('domain','')}. Summary: {spec.get('summary','')}"))
    chunks.append(("features", "Features: " + ", ".join(spec.get("features", []))))
    chunks.append(("entities", "Entities: " + ", ".join(e.get("name","") for e in spec.get("entities", []))))
    # architecture
    arch = ctx.architecture or {}
    if arch:
        chunks.append(("architecture", f"Style: {arch.get('style','')} Rationale: {arch.get('rationale','')}"))
    # api
    api = ctx.api_contract or {}
    for ep in (api.get("endpoints") or [])[:60]:
        chunks.append(("api", f"{ep.get('method','')} {ep.get('path','')} - {ep.get('summary','')} ({ep.get('resource','')})"))
    # db
    db = ctx.database_schema or {}
    for ent in (db.get("entities") or spec.get("entities") or []):
        fields = ", ".join(f.get("name","") + ":" + f.get("type","") for f in ent.get("fields", [])[:12])
        chunks.append(("database", f"Table {ent.get('table', ent.get('name',''))}: {fields}"))
    # tests/security/docs/validation
    tests = ctx.tests or {}
    if tests:
        res = tests.get("result") or {}
        chunks.append(("tests", f"Tests: {len(tests.get('files',[]))} files, passed={res.get('passed')} failed={res.get('failed')} ok={tests.get('passed')}"))
    sec = ctx.security or {}
    if sec:
        chunks.append(("security", f"Security score {sec.get('score')} grade {sec.get('grade')}. {sec.get('summary','')}"))
        for f in (sec.get("findings") or [])[:10]:
            chunks.append(("security", f"Finding [{f.get('severity')}] {f.get('category')}: {f.get('detail','')} Fix: {f.get('fix','')}"))
    val = ctx.validation or {}
    if val:
        chunks.append(("validation", f"Validation ok={val.get('ok')} iterations={val.get('iterations')}"))
    for name, content in (ctx.documentation or {}).items():
        for i in range(0, min(len(content), 6000), 1200):
            chunks.append((f"doc:{name}", content[i:i+1200]))
    # code files (key ones)
    for rel in (ctx.file_structure or []):
        if not any(rel.endswith(x) for x in (".py", ".ts", ".tsx", ".sql", ".md", ".yml", ".yaml", "Dockerfile")):
            continue
        text = ctx.read_generated_file(rel)
        if not text:
            continue
        chunks.append((f"file:{rel}", text[:2000]))
    return chunks


def _score(query: str, text: str) -> float:
    q = set(re.findall(r"[a-z0-9_]{3,}", query.lower()))
    if not q:
        return 0.0
    t = set(re.findall(r"[a-z0-9_]{3,}", text.lower()))
    overlap = len(q & t)
    return overlap / max(1, len(q)) + 0.1 * (1 if any(w in text.lower() for w in list(q)[:5]) else 0)


def chat(ctx: "ProjectContext", message: str, history: list[dict[str, str]] | None = None) -> dict[str, Any]:
    """Answer a question about the project using offline retrieval over artifacts."""
    corpus = _gather_corpus(ctx)
    scored = sorted(((s, src, txt) for src, txt in corpus for s in [_score(message, txt + " " + src)]), reverse=True)
    top = [(src, txt) for s, src, txt in scored if s > 0.05][:8]
    if not top:
        top = scored[:3] and [(src, txt) for s, src, txt in scored[:3]] or []

    lower = message.lower()
    answer_parts = []
    citations = []
    for src, txt in top:
        citations.append({"source": src, "excerpt": txt[:240]})

    # intent-aware synthesis
    spec = ctx.specification or {}
    if any(k in lower for k in ("what", "summary", "about", "build", "app")):
        answer_parts.append(f"This project is **{spec.get('name', ctx.name)}** — a {spec.get('app_type','web application')}. {spec.get('summary','')}")
        answer_parts.append(f"Entities: {', '.join(e.get('name','') for e in spec.get('entities',[])) or 'none'}. Features: {', '.join(spec.get('features',[])[:8])}.")
    if any(k in lower for k in ("endpoint", "api", "route", "auth", "login", "403", "401")):
        eps = (ctx.api_contract or {}).get("endpoints") or []
        auth_eps = [e for e in eps if "auth" in e.get("path","") or "login" in e.get("summary","").lower()]
        show = auth_eps[:6] or eps[:8]
        answer_parts.append("Relevant API endpoints: " + "; ".join(f"{e.get('method')} {e.get('path')}" for e in show))
        sec = spec.get("security", {})
        answer_parts.append(f"Auth: {sec.get('authentication','JWT')} with {sec.get('authorization','RBAC')}. 401/403 usually mean missing/invalid token or insufficient role.")
    if any(k in lower for k in ("database", "table", "schema", "entity", "field", "column", "foreign", "relation")):
        ents = (ctx.database_schema or {}).get("entities") or spec.get("entities") or []
        desc = [f"{e.get('name')}({', '.join(f.get('name','') for f in e.get('fields',[])[:6])})" for e in ents[:8]]
        answer_parts.append("Database schema: " + " | ".join(desc))
    if any(k in lower for k in ("test", "fail", "pass", "validation", "bug", "error", "debug")):
        t = ctx.tests or {}
        r = t.get("result") or {}
        v = ctx.validation or {}
        answer_parts.append(f"Tests: {r.get('passed',0)} passed, {r.get('failed',0)} failed (ok={t.get('passed')}). Validation ok={v.get('ok')} in {v.get('iterations',0)} iteration(s). Known issues: {ctx.known_issues or 'none'}.")
    if any(k in lower for k in ("security", "score", "vulnerab", "owasp")):
        s = ctx.security or {}
        answer_parts.append(f"Security: {s.get('score','?')}/100 grade {s.get('grade','?')}. {s.get('summary','')}")
    if any(k in lower for k in ("deploy", "docker", "render", "cloudflare", "run")):
        d = ctx.deployment or {}
        answer_parts.append(f"Deployment targets: {', '.join(d.get('targets',[])) or 'docker/local'}. Files: {', '.join(d.get('files',[])[:6])}. Run locally: `python run.py`. Docker: `docker compose up --build`.")

    # fallback: use top retrieved chunks
    if not answer_parts and top:
        answer_parts.append("Based on the project artifacts: " + " ".join(txt[:300] for _, txt in top[:3]))

    if not answer_parts:
        answer_parts.append(f"I searched the project artifacts but found limited matches. Try asking about the spec, API endpoints, database schema, tests, security, or deployment of '{ctx.name}'.")

    answer = "\n\n".join(answer_parts)
    return {"answer": answer, "citations": citations, "sources_searched": len(corpus)}
