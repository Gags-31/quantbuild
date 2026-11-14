"""Evaluation harness: benchmark generation quality over canonical prompts."""
from __future__ import annotations

import time
from typing import Any, TYPE_CHECKING

if TYPE_CHECKING:
    pass

CANONICAL = [
    {"name": "ShopBench", "requirement": "Build an e-commerce platform where customers can browse products, add to cart, checkout, and track orders. Admins manage products and view orders."},
    {"name": "ClinicBench", "requirement": "Build a healthcare appointment app where patients book appointments with doctors, doctors manage availability, and admins oversee the system."},
    {"name": "TaskBench", "requirement": "Build a project management tool where teams create projects, assign tasks, track progress, and receive notifications."},
]


def score_project(ctx) -> dict[str, Any]:
    spec = ctx.specification or {}
    files = ctx.file_structure or []
    tests = ctx.tests or {}
    sec = ctx.security or {}
    val = ctx.validation or {}
    checks = {
        "has_spec": bool(spec.get("entities")),
        "has_entities": len(spec.get("entities", [])) >= 2,
        "has_api": bool((ctx.api_contract or {}).get("endpoints")),
        "has_db": bool((ctx.database_schema or {}).get("entities")),
        "has_frontend": any(f.startswith("frontend/") for f in files),
        "has_backend": any(f.startswith("backend/") for f in files),
        "has_tests": len(tests.get("files", [])) > 0,
        "tests_passed": bool(tests.get("passed")),
        "validation_ok": bool(val.get("ok")),
        "security_ok": int(sec.get("score", 0) or 0) >= 70,
    }
    passed = sum(1 for v in checks.values() if v)
    total = len(checks)
    return {
        "project_id": ctx.id,
        "name": ctx.name,
        "status": ctx.status,
        "score": round(100 * passed / total, 1),
        "passed": passed,
        "total": total,
        "checks": checks,
        "file_count": len(files),
        "entity_count": len(spec.get("entities", [])),
    }


def run_eval(project_ids: list[str] | None = None) -> dict[str, Any]:
    """Evaluate existing projects (or all). Does not generate new ones to stay fast/free."""
    from .context import ProjectContext, list_projects
    if project_ids:
        ids = project_ids
    else:
        ids = [p["id"] for p in list_projects()]
    results = []
    for pid in ids:
        ctx = ProjectContext.load(pid)
        if not ctx:
            continue
        results.append(score_project(ctx))
    avg = round(sum(r["score"] for r in results) / len(results), 1) if results else 0.0
    return {
        "ran_at": time.time(),
        "projects_evaluated": len(results),
        "average_score": avg,
        "canonical_prompts": CANONICAL,
        "results": results,
        "summary": f"Evaluated {len(results)} project(s), average quality score {avg}/100.",
    }
