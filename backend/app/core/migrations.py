"""Natural-language schema migration helper (offline)."""
from __future__ import annotations

import re
from typing import Any, TYPE_CHECKING

if TYPE_CHECKING:
    from .context import ProjectContext


def _snake(s: str) -> str:
    s = re.sub(r"[^a-zA-Z0-9]+", "_", s.strip())
    s = re.sub(r"(?<!^)(?=[A-Z])", "_", s).lower().strip("_")
    return s or "field"


def analyze_migration(ctx: "ProjectContext", instruction: str) -> dict[str, Any]:
    """Parse a natural-language migration request into SQL/actions."""
    lower = instruction.lower().strip()
    spec = ctx.specification or {}
    entities = spec.get("entities") or []
    tables = {e.get("name", "").lower(): e for e in entities}
    tables.update({e.get("table", "").lower(): e for e in entities})

    actions: list[dict[str, Any]] = []
    sql_lines: list[str] = ["-- QuantBuild natural-language migration", f"-- Request: {instruction}", ""]

    # rename field: "rename X to Y in/on Entity"
    m = re.search(r"rename\s+([a-zA-Z0-9_ ]+?)\s+to\s+([a-zA-Z0-9_ ]+?)(?:\s+(?:in|on|for)\s+([a-zA-Z0-9_ ]+))?$", lower)
    if m:
        old, new, ent = _snake(m.group(1)), _snake(m.group(2)), (m.group(3) or "").strip()
        target = tables.get(ent.lower()) if ent else (entities[0] if entities else None)
        if target:
            tname = target.get("table") or _snake(target.get("name", "table"))
            sql_lines.append(f"ALTER TABLE {tname} RENAME COLUMN {old} TO {new};")
            actions.append({"type": "rename_column", "table": tname, "from": old, "to": new})
        else:
            actions.append({"type": "rename_column", "table": ent or "unknown_table", "from": old, "to": new, "note": "entity not found; review table name"})
            sql_lines.append(f"-- ALTER TABLE <table> RENAME COLUMN {old} TO {new};")

    # add field/column
    m = re.search(r"add\s+(?:a\s+)?(?:field|column)\s+([a-zA-Z0-9_ ]+?)(?:\s+(?:to|on|in)\s+([a-zA-Z0-9_ ]+))?(?:\s+as\s+([a-zA-Z]+))?$", lower)
    if m and not actions:
        col, ent, typ = _snake(m.group(1)), (m.group(2) or "").strip(), (m.group(3) or "text").upper()
        typ_map = {"STRING": "TEXT", "STR": "TEXT", "INT": "INTEGER", "INTEGER": "INTEGER", "FLOAT": "REAL", "BOOL": "BOOLEAN", "DATE": "DATE", "DATETIME": "TIMESTAMP", "TEXT": "TEXT"}
        sql_t = typ_map.get(typ, "TEXT")
        target = tables.get(ent.lower()) if ent else (entities[0] if entities else None)
        tname = (target.get("table") or _snake(target.get("name", "table"))) if target else (ent or "target_table")
        sql_lines.append(f"ALTER TABLE {tname} ADD COLUMN {col} {sql_t};")
        actions.append({"type": "add_column", "table": tname, "column": col, "sql_type": sql_t})

    # remove/drop field
    m = re.search(r"(?:remove|drop|delete)\s+(?:field|column)\s+([a-zA-Z0-9_ ]+?)(?:\s+(?:from|on|in)\s+([a-zA-Z0-9_ ]+))?$", lower)
    if m and not actions:
        col, ent = _snake(m.group(1)), (m.group(2) or "").strip()
        target = tables.get(ent.lower()) if ent else (entities[0] if entities else None)
        tname = (target.get("table") or _snake(target.get("name", "table"))) if target else (ent or "target_table")
        sql_lines.append(f"-- SQLite may require table rebuild to drop columns safely")
        sql_lines.append(f"ALTER TABLE {tname} DROP COLUMN {col};")
        actions.append({"type": "drop_column", "table": tname, "column": col, "note": "Dropping columns may require rebuild on some DBs"})

    # add entity/table
    m = re.search(r"add\s+(?:a\s+)?(?:table|entity)\s+([a-zA-Z0-9_ ]+)", lower)
    if m and not actions:
        tname = _snake(m.group(1))
        sql_lines.append(f"CREATE TABLE IF NOT EXISTS {tname} (")
        sql_lines.append("  id INTEGER PRIMARY KEY AUTOINCREMENT,")
        sql_lines.append("  owner_id INTEGER REFERENCES users(id),")
        sql_lines.append("  name TEXT NOT NULL,")
        sql_lines.append("  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP")
        sql_lines.append(");")
        actions.append({"type": "create_table", "table": tname})

    if not actions:
        sql_lines.append("-- Could not parse a specific schema change. Describe as: 'rename <old> to <new> in <Entity>' or 'add column <name> to <Entity>' or 'add entity <Name>'.")
        actions.append({"type": "unparsed", "instruction": instruction})

    result = {
        "instruction": instruction,
        "actions": actions,
        "sql": "\n".join(sql_lines),
        "safe": all(a.get("type") != "drop_column" for a in actions),
        "note": "Review and apply via a migration tool in production. QuantBuild can also re-run modification to regenerate schema+code.",
    }
    ctx.migrations = [*(getattr(ctx, "migrations", None) or []), result][-20:]
    ctx.save()
    return result
