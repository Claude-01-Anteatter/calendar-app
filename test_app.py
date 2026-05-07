import os
import pytest


@pytest.fixture
def client(tmp_path):
    db_file = str(tmp_path / "test.db")
    os.environ["CALENDAR_DB"] = db_file
    # reimport so DB_PATH picks up env var
    import importlib
    import app as app_module
    importlib.reload(app_module)
    app_module.init_db()
    with app_module.app.test_client() as c:
        yield c
    os.environ.pop("CALENDAR_DB", None)


def post_event(client, **kwargs):
    data = {
        "title": "Meeting",
        "date": "2026-06-15",
        "start_time": "09:00",
        "end_time": "10:00",
        **kwargs,
    }
    return client.post("/api/events", json=data)


def test_create_event(client):
    r = post_event(client)
    assert r.status_code == 201
    body = r.get_json()
    assert "id" in body
    assert body["title"] == "Meeting"


def test_get_events_range(client):
    post_event(client, date="2026-06-10", title="A")
    post_event(client, date="2026-06-15", title="B")
    post_event(client, date="2026-06-20", title="C")

    r = client.get("/api/events?start=2026-06-12&end=2026-06-18")
    assert r.status_code == 200
    events = r.get_json()
    titles = [e["title"] for e in events]
    assert "B" in titles
    assert "A" not in titles
    assert "C" not in titles


def test_delete_event(client):
    r = post_event(client)
    event_id = r.get_json()["id"]

    r = client.delete(f"/api/events/{event_id}")
    assert r.status_code == 204

    r = client.get(f"/api/events/{event_id}")
    assert r.status_code == 404


def test_overlapping_allowed(client):
    r1 = post_event(client, title="Overlap1", start_time="09:00", end_time="10:00")
    r2 = post_event(client, title="Overlap2", start_time="09:30", end_time="10:30")
    assert r1.status_code == 201
    assert r2.status_code == 201


def test_missing_fields(client):
    r = client.post("/api/events", json={"date": "2026-06-15", "start_time": "09:00", "end_time": "10:00"})
    assert r.status_code == 400


def test_invalid_date_post(client):
    r = post_event(client, date="2026-13-40")
    assert r.status_code == 400


def test_invalid_date_get(client):
    r = client.get("/api/events?start=not-a-date&end=2026-06-30")
    assert r.status_code == 400
