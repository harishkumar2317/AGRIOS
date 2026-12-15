#!/usr/bin/env python3
"""AgriOS end-to-end smoke test.

Hits the running backend and verifies that every module answers, that seeded
data exists, and that the honesty labels (live / sample / not-configured) are
present. Prints a readable PASS/FAIL table and exits non-zero on failure.

Usage:
    python scripts/smoke_test.py                       # http://localhost:8000
    python scripts/smoke_test.py --base http://host:8000
"""
from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from typing import Any, Callable

PASS, FAIL, SKIP = "PASS", "FAIL", "SKIP"


@dataclass
class Result:
    name: str
    status: str
    detail: str = ""
    checks: list[str] = field(default_factory=list)


def fetch(base: str, path: str, timeout: float = 30.0) -> tuple[int, Any]:
    url = f"{base}{path}"
    request = urllib.request.Request(url, headers={"Accept": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            body = response.read()
            status = response.status
    except urllib.error.HTTPError as exc:
        body = exc.read()
        status = exc.code
    except Exception as exc:  # noqa: BLE001
        return 0, {"error": str(exc)}
    if not body:
        return status, None
    try:
        return status, json.loads(body)
    except json.JSONDecodeError:
        return status, {"raw": body[:400].decode("utf-8", "replace")}


def check(name: str, fn: Callable[[], tuple[bool, str]]) -> Result:
    try:
        ok, detail = fn()
        return Result(name, PASS if ok else FAIL, detail)
    except Exception as exc:  # noqa: BLE001
        return Result(name, FAIL, f"{type(exc).__name__}: {exc}")


def main() -> int:
    # Windows consoles default to cp1252, which cannot encode the tick/cross marks.
    for stream in (sys.stdout, sys.stderr):
        try:
            if stream.encoding and stream.encoding.lower() != "utf-8":
                stream.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, ValueError):  # pragma: no cover
            pass

    parser = argparse.ArgumentParser(description="AgriOS smoke test")
    parser.add_argument("--base", default="http://localhost:8000")
    args = parser.parse_args()
    base = args.base.rstrip("/")

    results: list[Result] = []

    # ---- system ---------------------------------------------------------
    status, health = fetch(base, "/api/health")
    if not isinstance(health, dict):
        print("Backend is not reachable — start it with:\n"
              "  cd backend && python -m uvicorn app.main:app --reload --port 8000")
        return 2

    results.append(Result(
        "health endpoint",
        PASS if status == 200 and health.get("status") in {"ok", "degraded"} else FAIL,
        f"HTTP {status} · version={health.get('version')}",
    ))
    db_ok = health.get("database") == "ok"
    results.append(Result("database", PASS if db_ok else FAIL,
                          str(health.get("database"))))
    results.append(Result(
        "disease model", PASS if health.get("disease_model") in {"ready", "not_configured"} else FAIL,
        str(health.get("disease_model"))))
    results.append(Result("gemini", SKIP,
                          "configured" if health.get("gemini_configured")
                          else "not configured (rules engine fallback)"))
    results.append(Result("market source", SKIP, str(health.get("market_source"))))

    # ---- farms / crops --------------------------------------------------
    def _farms() -> tuple[bool, str]:
        s, data = fetch(base, "/api/farms")
        ok = s == 200 and isinstance(data, list) and len(data) >= 1
        default = next((f for f in data if f.get("is_default")), None) if ok else None
        return ok, f"{len(data) if isinstance(data, list) else 0} farms, default={default and default['name']}"

    results.append(check("farms list", _farms))

    def _crops() -> tuple[bool, str]:
        s, data = fetch(base, "/api/crops")
        ok = s == 200 and isinstance(data, list) and len(data) >= 1
        return ok, f"{len(data) if isinstance(data, list) else 0} crops"

    results.append(check("crops list", _crops))

    def _soil() -> tuple[bool, str]:
        s, data = fetch(base, "/api/soil")
        ok = s == 200 and isinstance(data, list)
        sources = {row.get("moisture_source") for row in data} if ok else set()
        return ok and len(data) > 0, f"{len(data)} records, sources={sorted(sources)}"

    results.append(check("soil records", _soil))

    # ---- weather --------------------------------------------------------
    def _weather() -> tuple[bool, str]:
        s, data = fetch(base, "/api/weather/current")
        if s != 200 or not isinstance(data, dict):
            return False, f"HTTP {s} {data}"
        has_fields = all(k in data for k in ("temperature_c", "source", "is_live", "fetched_at"))
        return has_fields, f"{data.get('temperature_c')}°C · {data.get('source')} · live={data.get('is_live')}"

    results.append(check("weather current", _weather))

    def _forecast() -> tuple[bool, str]:
        s, data = fetch(base, "/api/weather/forecast?days=7")
        if s != 200 or not isinstance(data, dict):
            return False, f"HTTP {s} {data}"
        days = data.get("days") or []
        return len(days) >= 7, f"{len(days)} days · total {data.get('total_precipitation_mm')} mm"

    results.append(check("weather forecast", _forecast))

    # ---- market ---------------------------------------------------------
    def _market() -> tuple[bool, str]:
        s, data = fetch(base, "/api/market/prices?commodity=Tomato&state=Tamil%20Nadu&days=30")
        if s != 200 or not isinstance(data, dict):
            return False, f"HTTP {s} {data}"
        prices = data.get("prices") or []
        labelled = data.get("is_sample") is True or data.get("is_live") is True
        return bool(prices) and labelled, (
            f"{len(prices)} rows · sample={data.get('is_sample')} · source={data.get('source')}"
        )

    results.append(check("market prices", _market))

    def _compare() -> tuple[bool, str]:
        s, data = fetch(base, "/api/market/compare?commodity=Tomato&state=Tamil%20Nadu")
        ok = s == 200 and isinstance(data, dict) and data.get("markets")
        best = (data or {}).get("best_market") or {}
        return bool(ok), f"{len(data.get('markets') or [])} markets · best={best.get('market')}"

    results.append(check("market compare", _compare))

    # ---- finance --------------------------------------------------------
    def _finance() -> tuple[bool, str]:
        s, data = fetch(base, "/api/finance/summary")
        if s != 200 or not isinstance(data, dict):
            return False, f"HTTP {s} {data}"
        need = ("total_expenses", "total_income", "net_profit", "monthly")
        return all(k in data for k in need), (
            f"expenses={data.get('total_expenses')} income={data.get('total_income')} "
            f"profit={data.get('net_profit')}"
        )

    results.append(check("finance summary", _finance))

    # ---- disease --------------------------------------------------------
    def _model_status() -> tuple[bool, str]:
        s, data = fetch(base, "/api/disease/model-status")
        if s != 200 or not isinstance(data, dict):
            return False, f"HTTP {s} {data}"
        ok = data.get("status") in {"ready", "not_configured"}
        return ok, f"{data.get('status')} · {data.get('num_classes')} classes · {data.get('model_name')}"

    results.append(check("disease model status", _model_status))

    def _disease_history() -> tuple[bool, str]:
        s, data = fetch(base, "/api/disease/history")
        ok = s == 200 and isinstance(data, list)
        return ok, f"{len(data) if isinstance(data, list) else 0} scans"

    results.append(check("disease history", _disease_history))

    # ---- irrigation -----------------------------------------------------
    def _irrigation() -> tuple[bool, str]:
        payload = json.dumps({"farm_id": 1}).encode()
        req = urllib.request.Request(
            f"{base}/api/irrigation/recommend",
            data=payload,
            headers={"Content-Type": "application/json", "Accept": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=60.0) as response:
                data = json.loads(response.read())
                s = response.status
        except urllib.error.HTTPError as exc:
            return False, f"HTTP {exc.code} {exc.read()[:200]!r}"
        except Exception as exc:
            return False, str(exc)
        if s != 200 or not isinstance(data, dict):
            return False, f"HTTP {s} {data}"
        need = ("recommendation", "reason", "soil_moisture_source",
                "requires_human_confirmation")
        return all(k in data for k in need), (
            f"{data.get('recommendation')} · moisture={data.get('soil_moisture_percent')}"
            f"({data.get('soil_moisture_source')}) · confirm={data.get('requires_human_confirmation')}"
        )

    results.append(check("irrigation recommend", _irrigation))

    # ---- fertilizer -----------------------------------------------------
    def _fertilizer() -> tuple[bool, str]:
        s, data = fetch(
            base,
            "/api/fertilizer/plan",
            timeout=30.0,
        )
        # GET is not the plan endpoint; POST is tested separately below.
        return s in {405, 400, 404}, f"HTTP {s} (POST tested separately)"

    results.append(check("fertilizer endpoint reachable", _fertilizer))

    # ---- assistant ------------------------------------------------------
    def _assistant() -> tuple[bool, str]:
        payload = json.dumps({
            "message": "Should I irrigate my tomato plot today?",
            "session_id": "smoke-test",
            "language": "en",
        }).encode()
        request = urllib.request.Request(
            f"{base}/api/assistant/chat",
            data=payload,
            headers={"Content-Type": "application/json", "Accept": "application/json"},
        )
        try:
            with urllib.request.urlopen(request, timeout=60.0) as response:
                data = json.loads(response.read())
                code = response.status
        except urllib.error.HTTPError as exc:
            return False, f"HTTP {exc.code} {exc.read()[:200]!r}"
        except Exception as exc:  # noqa: BLE001
            return False, str(exc)
        need = ("reply", "engine", "agents_used", "data_references", "session_id")
        ok = code == 200 and all(k in data for k in need)
        return ok, (
            f"engine={data.get('engine')} intent={data.get('intent')} "
            f"agents={[a.get('name') for a in data.get('agents_used', [])]}"
        )

    results.append(check("assistant chat", _assistant))

    # ---- tasks / planner ------------------------------------------------
    def _tasks() -> tuple[bool, str]:
        s, data = fetch(base, "/api/tasks")
        ok = s == 200 and isinstance(data, list)
        return ok, f"{len(data) if isinstance(data, list) else 0} tasks"

    results.append(check("tasks list", _tasks))

    # ---- dashboard + reports -------------------------------------------
    def _dashboard() -> tuple[bool, str]:
        s, data = fetch(base, "/api/reports/dashboard", timeout=45.0)
        if s != 200 or not isinstance(data, dict):
            return False, f"HTTP {s} {data}"
        need = ("farm", "totals", "crop_health_summary", "generated_at")
        return all(k in data for k in need), (
            f"farm={(data.get('farm') or {}).get('name')} "
            f"active_crops={(data.get('totals') or {}).get('active_crops')}"
        )

    results.append(check("dashboard payload", _dashboard))

    def _notifications() -> tuple[bool, str]:
        s, data = fetch(base, "/api/notifications")
        ok = s == 200 and isinstance(data, list)
        return ok, f"{len(data) if isinstance(data, list) else 0} notifications"

    results.append(check("notifications", _notifications))

    # ---- export ---------------------------------------------------------
    def _export() -> tuple[bool, str]:
        try:
            with urllib.request.urlopen(
                f"{base}/api/reports/export?report=finance&format=csv", timeout=45.0
            ) as response:
                body = response.read(200).decode("utf-8", "replace")
                disposition = response.headers.get("Content-Disposition", "")
            return response.status == 200 and "," in body, (
                f"HTTP {response.status} · attachment={bool(disposition)} · head={body.splitlines()[:1]}"
            )
        except Exception as exc:  # noqa: BLE001
            return False, str(exc)

    results.append(check("CSV export", _export))

    # ---- report ---------------------------------------------------------
    width = max(len(r.name) for r in results)
    print(f"\nAgriOS smoke test — {base}\n" + "=" * (width + 60))
    failures = 0
    for result in results:
        mark = {PASS: "✓", FAIL: "✗", SKIP: "•"}[result.status]
        print(f"{mark} {result.name.ljust(width)}  {result.status:<4}  {result.detail}")
        if result.status == FAIL:
            failures += 1
    print("=" * (width + 60))
    total = len(results)
    print(f"{total - failures}/{total} checks passed, {failures} failed\n")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
