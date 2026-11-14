"""Quality gates: accessibility, i18n, performance hints, and overall gate report."""
from __future__ import annotations

import re
from typing import Any, TYPE_CHECKING

if TYPE_CHECKING:
    from .context import ProjectContext


def run_quality_gates(ctx: "ProjectContext") -> dict[str, Any]:
    findings: list[dict[str, Any]] = []
    checks: list[dict[str, Any]] = []
    score = 100

    def add_check(name: str, passed: bool, detail: str, severity: str = "info", deduct: int = 0):
        checks.append({"name": name, "passed": passed, "detail": detail, "severity": severity})
        nonlocal score
        if not passed:
            findings.append({"gate": name, "severity": severity, "detail": detail})
            score -= deduct

    files = ctx.file_structure or []
    frontend_files = [f for f in files if f.startswith("frontend/") and f.endswith((".tsx", ".ts", ".html"))]
    backend_files = [f for f in files if f.startswith("backend/") and f.endswith(".py")]

    # Accessibility heuristics
    img_alt_missing = 0
    buttons_without_type = 0
    aria_count = 0
    for rel in frontend_files:
        content = ctx.read_generated_file(rel) or ""
        img_alt_missing += len(re.findall(r"<img(?![^>]*\balt=)[^>]*>", content, re.I))
        buttons_without_type += len(re.findall(r"<button(?![^>]*\btype=)[^>]*>", content, re.I))
        aria_count += len(re.findall(r"\baria-|\brole=", content))
    add_check("Accessibility: img alt", img_alt_missing == 0,
              f"{img_alt_missing} <img> tag(s) missing alt attributes" if img_alt_missing else "All images have alt text",
              "warning" if img_alt_missing else "info", min(10, img_alt_missing * 2))
    add_check("Accessibility: ARIA/roles", aria_count > 0 or not frontend_files,
              f"Found {aria_count} ARIA/role attributes across UI",
              "info", 0)
    add_check("Accessibility: button types", buttons_without_type <= 2,
              f"{buttons_without_type} <button> elements without explicit type",
              "warning" if buttons_without_type > 2 else "info", 3 if buttons_without_type > 2 else 0)

    # i18n scan
    hardcoded = 0
    for rel in frontend_files:
        content = ctx.read_generated_file(rel) or ""
        # rough: JSX text nodes with words (very heuristic)
        hardcoded += len(re.findall(r">[A-Z][a-z]{2,}(?:\s+[a-zA-Z]+){1,}<", content))
    add_check("i18n readiness", hardcoded < 200,
              f"~{hardcoded} hardcoded UI text segments detected (consider i18n extraction for production)",
              "info", 0)

    # Performance hints
    large_files = []
    for rel in files:
        content = ctx.read_generated_file(rel) or ""
        if len(content) > 40000:
            large_files.append(rel)
    add_check("Performance: bundle/file size", len(large_files) == 0,
              f"{len(large_files)} large source files (>40KB): {', '.join(large_files[:3])}" if large_files else "No oversized source files",
              "warning" if large_files else "info", min(8, len(large_files) * 2))

    has_pagination = any("page" in (ctx.read_generated_file(f) or "").lower() or "PAGE_SIZE" in (ctx.read_generated_file(f) or "")
                         for f in frontend_files)
    add_check("Performance: list pagination", has_pagination,
              "Pagination detected in frontend" if has_pagination else "Consider pagination for large entity lists",
              "info" if has_pagination else "warning", 0 if has_pagination else 2)

    # API/backend quality
    has_validation = any("pydantic" in (ctx.read_generated_file(f) or "").lower() or "Field" in (ctx.read_generated_file(f) or "")
                         for f in backend_files)
    add_check("Backend: input validation", has_validation,
              "Pydantic/validation usage detected" if has_validation else "Add request validation schemas",
              "warning" if not has_validation else "info", 5 if not has_validation else 0)

    has_error_handling = any("HTTPException" in (ctx.read_generated_file(f) or "") or "try" in (ctx.read_generated_file(f) or "")
                             for f in backend_files)
    add_check("Backend: error handling", has_error_handling,
              "Error handling patterns found" if has_error_handling else "Add structured error handling",
              "warning" if not has_error_handling else "info", 4 if not has_error_handling else 0)

    # Tests gate
    tests_ok = bool((ctx.tests or {}).get("passed"))
    add_check("Tests passing", tests_ok,
              "Generated test suite passed" if tests_ok else "Some tests failed or not run",
              "error" if not tests_ok else "info", 15 if not tests_ok else 0)

    sec_score = int((ctx.security or {}).get("score", 0) or 0)
    add_check("Security baseline", sec_score >= 70,
              f"Security score {sec_score}/100" + (" meets baseline" if sec_score >= 70 else " below 70 baseline"),
              "warning" if sec_score < 70 else "info", 10 if sec_score < 70 else 0)

    score = max(0, min(100, score))
    grade = "A" if score >= 90 else "B" if score >= 80 else "C" if score >= 70 else "D" if score >= 60 else "F"
    gates_passed = all(c["passed"] or c["severity"] == "info" for c in checks)
    report = {
        "score": score,
        "grade": grade,
        "gates_passed": gates_passed,
        "checks": checks,
        "findings": findings,
        "summary": f"Quality score {score}/100 (grade {grade}). {'All critical gates passed.' if gates_passed else 'Some gates need attention.'}",
    }
    ctx.quality = report
    ctx.save()
    return report
