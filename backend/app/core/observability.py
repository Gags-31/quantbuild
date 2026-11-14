"""Pipeline observability: agent timings, event traces, token estimates."""
from __future__ import annotations

import re
from typing import Any, TYPE_CHECKING

if TYPE_CHECKING:
    from .context import ProjectContext


def build_trace(ctx: "ProjectContext") -> dict[str, Any]:
    """Derive a trace/timing report from event history."""
    from .events import bus
    events = bus.history(ctx.id)
    agents: dict[str, dict[str, Any]] = {}
    timeline = []
    for ev in events:
        agent = ev.get("agent", "unknown")
        status = ev.get("status")
        ts = ev.get("ts", 0)
        rec = agents.setdefault(agent, {"agent": agent, "started": None, "finished": None, "events": 0, "errors": 0})
        rec["events"] += 1
        if status == "started":
            rec["started"] = rec["started"] or ts
        if status in ("finished", "failed"):
            rec["finished"] = ts
        if status == "failed":
            rec["errors"] += 1
        timeline.append({"ts": ts, "agent": agent, "status": status, "message": ev.get("message", "")})

    spans = []
    for a, rec in agents.items():
        dur = None
        if rec["started"] and rec["finished"]:
            dur = round(max(0.0, rec["finished"] - rec["started"]), 3)
        spans.append({**rec, "duration_s": dur})

    spans.sort(key=lambda x: x.get("started") or 0)

    # rough token/cost estimate if text is around (offline = 0)
    total_chars = sum(len(str(ev.get("message", ""))) + len(str(ev.get("detail", ""))) for ev in events)
    est_tokens = total_chars // 4
    # assume free/local: $0, but show estimate for transparency
    trace = {
        "project_id": ctx.id,
        "event_count": len(events),
        "agent_count": len(spans),
        "spans": spans,
        "timeline": timeline[-200:],
        "est_tokens": est_tokens,
        "est_cost_usd": 0.0,
        "mode": ctx.mode,
        "note": "Cost is $0 in offline/local mode. With external LLMs, tokens drive cost.",
    }
    ctx.observability = trace
    ctx.save()
    return trace
