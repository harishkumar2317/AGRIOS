"""Tests for farm, crop and soil endpoints (contract §2 and §3).

Runs against the real PostgreSQL database; every test creates its own farm
via the API and removes it afterwards, so no seeded data is touched.
"""
from __future__ import annotations

import random
import uuid
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def client() -> TestClient:
    # A unique client IP per test keeps the sliding-window rate limiter happy
    # even when the whole suite runs in one process.
    ip = "10.%d.%d.%d" % (
        random.randint(1, 254),
        random.randint(0, 255),
        random.randint(0, 255),
    )
    return TestClient(app, headers={"X-Forwarded-For": ip})


@pytest.fixture()
def farm(client):
    response = client.post(
        "/api/farms",
        json={
            "name": f"API Test Farm {uuid.uuid4().hex[:8]}",
            "location": "Test Valley",
            "village": "Testpatti",
            "district": "Testdistrict",
            "state": "Test State",
            "area_acres": 3.5,
            "soil_type": "Red loam",
            "irrigation_method": "Drip",
            "latitude": 11.0,
            "longitude": 78.0,
            "notes": "created by tests/test_farms.py",
        },
    )
    assert response.status_code == 200, response.text
    data = response.json()
    yield data
    client.delete(f"/api/farms/{data['id']}")


# --- Farm CRUD -------------------------------------------------------------
def test_farm_crud_happy_path(client, farm):
    assert farm["name"].startswith("API Test Farm")
    assert farm["area_acres"] == 3.5
    assert farm["soil_type"] == "Red loam"
    assert farm["crop_count"] == 0
    assert farm["active_crop_count"] == 0
    assert farm["total_expenses"] == 0.0
    assert farm["total_income"] == 0.0
    assert farm["net_profit"] == 0.0
    assert "created_at" in farm and "updated_at" in farm

    fetched = client.get(f"/api/farms/{farm['id']}")
    assert fetched.status_code == 200
    body = fetched.json()
    assert body["id"] == farm["id"]
    assert body["latitude"] == 11.0
    assert body["longitude"] == 78.0

    listed = client.get("/api/farms")
    assert listed.status_code == 200
    assert isinstance(listed.json(), list)
    assert any(f["id"] == farm["id"] for f in listed.json())

    updated = client.put(
        f"/api/farms/{farm['id']}",
        json={"name": "Renamed Test Farm", "area_acres": 4.0},
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "Renamed Test Farm"
    assert updated.json()["area_acres"] == 4.0

    deleted = client.delete(f"/api/farms/{farm['id']}")
    assert deleted.status_code == 200
    assert deleted.json() == {"ok": True}
    assert client.get(f"/api/farms/{farm['id']}").status_code == 404


def test_farm_validation_failures(client):
    r = client.post("/api/farms", json={"name": "A"})
    assert r.status_code == 400
    assert "detail" in r.json()

    r = client.post("/api/farms", json={"name": "Valid Name", "latitude": 100})
    assert r.status_code == 400

    r = client.post("/api/farms", json={"name": "Valid Name", "longitude": -200})
    assert r.status_code == 400

    r = client.post("/api/farms", json={"name": "Valid Name", "area_acres": -5})
    assert r.status_code == 400

    r = client.post("/api/farms", json={"name": "Valid Name", "area_acres": 0})
    assert r.status_code == 400


def test_farm_404s(client):
    assert client.get("/api/farms/99999999").status_code == 404
    r = client.put("/api/farms/99999999", json={"name": "Nope Farm"})
    assert r.status_code == 404
    assert client.delete("/api/farms/99999999").status_code == 404
    assert client.get("/api/farms/99999999/history").status_code == 404


def test_farm_aggregates_computed_in_backend(client, farm):
    fid = farm["id"]
    for name in ("TestCrop Alpha", "TestCrop Beta"):
        r = client.post(
            "/api/crops",
            json={
                "farm_id": fid,
                "name": name,
                "planting_date": "2026-10-01",
                "expected_harvest_date": "2027-01-15",
                "growth_stage": "vegetative",
                "area_acres": 1.0,
            },
        )
        assert r.status_code == 200, r.text

    r = client.post(
        "/api/finance/expenses",
        json={
            "farm_id": fid,
            "category": "seeds",
            "amount": 1000,
            "expense_date": "2026-11-01",
        },
    )
    assert r.status_code == 200, r.text
    client.post(
        "/api/finance/expenses",
        json={
            "farm_id": fid,
            "category": "fertilizer",
            "amount": 500,
            "expense_date": "2026-11-05",
        },
    )
    r = client.post(
        "/api/finance/income",
        json={
            "farm_id": fid,
            "commodity": "TestCrop",
            "quantity": 100,
            "unit": "kg",
            "price_per_unit": 25,
            "sale_date": "2026-12-01",
        },
    )
    assert r.status_code == 200, r.text

    detail = client.get(f"/api/farms/{fid}").json()
    assert detail["crop_count"] == 2
    assert detail["active_crop_count"] == 2
    assert detail["total_expenses"] == 1500.0
    assert detail["total_income"] == 2500.0
    assert detail["net_profit"] == 1000.0

    listed = client.get("/api/farms").json()
    mine = next(f for f in listed if f["id"] == fid)
    assert mine["crop_count"] == 2
    assert mine["total_expenses"] == 1500.0


# --- Farm history ----------------------------------------------------------
def test_farm_history_empty_then_populated(client, farm):
    fid = farm["id"]

    r = client.get(f"/api/farms/{fid}/history")
    assert r.status_code == 200
    body = r.json()
    assert body["farm"]["id"] == fid
    assert body["crops"] == []
    assert body["soil_records"] == []
    assert body["expenses_by_month"] == []
    assert body["events"] == []

    r = client.post(
        "/api/crops",
        json={
            "farm_id": fid,
            "name": "History Tomato",
            "variety": "PKM 1",
            "planting_date": "2026-11-01",
            "expected_harvest_date": "2027-02-01",
        },
    )
    assert r.status_code == 200, r.text
    r = client.post(
        "/api/soil",
        json={
            "farm_id": fid,
            "recorded_on": "2026-11-02",
            "ph": 6.5,
            "moisture_percent": 34.0,
            "moisture_source": "manual",
            "source_label": "Lab test",
        },
    )
    assert r.status_code == 200, r.text
    r = client.post(
        "/api/finance/expenses",
        json={
            "farm_id": fid,
            "category": "seeds",
            "amount": 4200,
            "expense_date": "2026-11-10",
        },
    )
    assert r.status_code == 200, r.text

    body = client.get(f"/api/farms/{fid}/history").json()
    assert len(body["crops"]) == 1
    assert body["crops"][0]["name"] == "History Tomato"
    assert len(body["soil_records"]) == 1
    assert body["soil_records"][0]["moisture_source"] == "manual"
    assert body["expenses_by_month"] == [{"month": "2026-11", "amount": 4200.0}]

    event_types = {e["type"] for e in body["events"]}
    assert "crop_planted" in event_types
    assert "soil_test" in event_types
    planted = next(e for e in body["events"] if e["type"] == "crop_planted")
    assert planted["title"] == "History Tomato planted"
    assert planted["detail"] == "PKM 1"
    assert planted["date"] == "2026-11-01"


# --- Crops -----------------------------------------------------------------
def test_crops_crud_and_filters(client, farm):
    fid = farm["id"]
    today = date.today()
    planting = (today - timedelta(days=30)).isoformat()
    harvest = (today + timedelta(days=30)).isoformat()

    r = client.post(
        "/api/crops",
        json={
            "farm_id": fid,
            "name": "CRUD Tomato",
            "variety": "PKM 1",
            "planting_date": planting,
            "expected_harvest_date": harvest,
            "growth_stage": "flowering",
            "area_acres": 1.5,
            "health_status": "good",
        },
    )
    assert r.status_code == 200, r.text
    crop = r.json()
    assert crop["farm_name"] == farm["name"]
    assert crop["days_since_planting"] == 30
    assert crop["days_to_harvest"] == 30
    assert crop["progress_percent"] == 50

    listed = client.get("/api/crops", params={"farm_id": fid}).json()
    assert [c["id"] for c in listed] == [crop["id"]]

    # search matches variety
    assert len(client.get("/api/crops", params={"farm_id": fid, "search": "PKM"}).json()) == 1
    assert client.get("/api/crops", params={"farm_id": fid, "search": "NoSuchXYZ"}).json() == []

    # status filter + validation
    assert len(client.get("/api/crops", params={"farm_id": fid, "status": "active"}).json()) == 1
    assert client.get("/api/crops", params={"farm_id": fid, "status": "bogus"}).status_code == 400

    updated = client.put(
        f"/api/crops/{crop['id']}",
        json={"growth_stage": "fruiting", "health_status": "attention"},
    )
    assert updated.status_code == 200
    assert updated.json()["growth_stage"] == "fruiting"
    assert updated.json()["health_status"] == "attention"

    fetched = client.get(f"/api/crops/{crop['id']}")
    assert fetched.status_code == 200
    assert fetched.json()["name"] == "CRUD Tomato"

    deleted = client.delete(f"/api/crops/{crop['id']}")
    assert deleted.status_code == 200
    assert deleted.json() == {"ok": True}
    assert client.get(f"/api/crops/{crop['id']}").status_code == 404
    assert client.get(f"/api/crops/{crop['id']}/history").status_code == 404


def test_crop_validation_failures(client, farm):
    fid = farm["id"]

    r = client.post(
        "/api/crops",
        json={
            "farm_id": fid,
            "name": "Bad Dates",
            "planting_date": "2026-12-01",
            "expected_harvest_date": "2026-11-01",
        },
    )
    assert r.status_code == 400
    assert "expected_harvest_date" in r.json()["detail"]

    assert (
        client.post(
            "/api/crops", json={"farm_id": fid, "name": "Bad Health", "health_status": "zombie"}
        ).status_code
        == 400
    )
    assert (
        client.post(
            "/api/crops", json={"farm_id": fid, "name": "Bad Status", "status": "exploded"}
        ).status_code
        == 400
    )
    assert (
        client.post(
            "/api/crops", json={"farm_id": fid, "name": "Bad Stage", "growth_stage": "floating"}
        ).status_code
        == 400
    )
    # nonexistent farm -> 404 (never a 500)
    assert (
        client.post("/api/crops", json={"farm_id": 99999999, "name": "Orphan"}).status_code
        == 404
    )


def test_crop_history(client, farm):
    fid = farm["id"]
    r = client.post(
        "/api/crops",
        json={
            "farm_id": fid,
            "name": "History Crop",
            "planting_date": "2026-11-01",
            "expected_harvest_date": "2027-02-01",
        },
    )
    assert r.status_code == 200, r.text
    crop = r.json()

    body = client.get(f"/api/crops/{crop['id']}/history")
    assert body.status_code == 200
    data = body.json()
    assert data["crop"]["id"] == crop["id"]
    assert data["cycles"] == []
    assert data["scans"] == []
    assert data["irrigations"] == []
    assert data["fertilizer_plans"] == []
    assert data["harvests"] == []
    assert data["tasks"] == []

    r = client.post(
        "/api/finance/harvests",
        json={
            "farm_id": fid,
            "crop_id": crop["id"],
            "harvest_date": "2027-02-02",
            "quantity": 1200,
            "unit": "kg",
        },
    )
    assert r.status_code == 200, r.text

    data = client.get(f"/api/crops/{crop['id']}/history").json()
    assert len(data["harvests"]) == 1
    assert data["harvests"][0]["quantity"] == 1200


def test_crop_meta(client):
    r = client.get("/api/crops/meta")
    assert r.status_code == 200
    body = r.json()
    names = [c["name"] for c in body["common_crops"]]
    assert "Tomato" in names
    assert body["stages"] == [
        "seedling",
        "vegetative",
        "flowering",
        "fruiting",
        "maturity",
        "harvested",
    ]
    assert body["health_statuses"] == ["good", "attention", "critical", "unknown"]
    tomato = next(c for c in body["common_crops"] if c["name"] == "Tomato")
    assert "flowering" in tomato["stages"]
    assert tomato["default_variety"]

    r = client.get("/api/crops/meta/stages", params={"crop": "Tomato"})
    assert r.status_code == 200
    assert "flowering" in r.json()["stages"]
    r = client.get("/api/crops/meta/stages", params={"crop": "UnknownCrop"})
    assert r.json()["stages"] == body["stages"]


# --- Soil ------------------------------------------------------------------
def test_soil_records(client, farm):
    fid = farm["id"]
    assert client.get("/api/soil", params={"farm_id": fid}).json() == []

    r = client.post(
        "/api/soil",
        json={
            "farm_id": fid,
            "recorded_on": "2026-12-01",
            "ph": 6.5,
            "nitrogen": 280,
            "phosphorus": 18,
            "potassium": 210,
            "moisture_percent": 34.0,
            "moisture_source": "manual",
            "source_label": "Lab test (Krishi Vigyan Kendra)",
        },
    )
    assert r.status_code == 200, r.text
    record = r.json()
    assert record["ph"] == 6.5
    assert record["moisture_percent"] == 34.0
    assert record["moisture_source"] == "manual"
    assert record["source_label"].startswith("Lab test")

    rows = client.get("/api/soil", params={"farm_id": fid}).json()
    assert len(rows) == 1
    assert rows[0]["id"] == record["id"]

    # validation failures -> 400, never 500
    assert (
        client.post(
            "/api/soil", json={"farm_id": fid, "moisture_source": "guessing"}
        ).status_code
        == 400
    )
    assert client.post("/api/soil", json={"farm_id": fid, "ph": 20}).status_code == 400
    assert (
        client.post("/api/soil", json={"farm_id": fid, "moisture_percent": 150}).status_code
        == 400
    )
    assert (
        client.post("/api/soil", json={"farm_id": fid, "recorded_on": "not-a-date"}).status_code
        == 400
    )


def test_empty_lists_and_unknown_farm(client, farm):
    fid = farm["id"]
    assert client.get("/api/crops", params={"farm_id": fid}).json() == []
    assert client.get("/api/soil", params={"farm_id": fid}).json() == []
    history = client.get(f"/api/farms/{fid}/history").json()
    assert history["crops"] == []
    assert history["events"] == []

    assert client.get("/api/crops", params={"farm_id": 99999999}).status_code == 404
    assert client.get("/api/soil", params={"farm_id": 99999999}).status_code == 404
    assert client.get("/api/farms/99999999/history").status_code == 404
