import os
import sqlite3
from datetime import datetime
from flask import Flask, g, jsonify, render_template, request

app = Flask(__name__)
DB_PATH = os.environ.get("CALENDAR_DB", "calendar.db")


def get_db():
    db = sqlite3.connect(DB_PATH)
    db.row_factory = sqlite3.Row
    return db


def init_db():
    db = get_db()
    db.execute("""
        CREATE TABLE IF NOT EXISTS events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            date TEXT NOT NULL,
            start_time TEXT NOT NULL,
            end_time TEXT NOT NULL,
            description TEXT
        )
    """)
    db.commit()
    db.close()


def parse_date(s):
    return datetime.strptime(s, "%Y-%m-%d")


def parse_time(s):
    return datetime.strptime(s, "%H:%M")


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/events", methods=["POST"])
def create_event():
    data = request.get_json(silent=True) or {}
    for field in ("title", "date", "start_time", "end_time"):
        if not data.get(field):
            return jsonify({"error": f"missing field: {field}"}), 400
    try:
        parse_date(data["date"])
    except ValueError:
        return jsonify({"error": "invalid date"}), 400
    try:
        st = parse_time(data["start_time"])
        et = parse_time(data["end_time"])
    except ValueError:
        return jsonify({"error": "invalid time"}), 400
    if et <= st:
        return jsonify({"error": "end_time must be after start_time"}), 400

    db = get_db()
    cur = db.execute(
        "INSERT INTO events (title, date, start_time, end_time, description) VALUES (?,?,?,?,?)",
        (data["title"], data["date"], data["start_time"], data["end_time"], data.get("description", "")),
    )
    db.commit()
    event_id = cur.lastrowid
    row = db.execute("SELECT * FROM events WHERE id=?", (event_id,)).fetchone()
    db.close()
    return jsonify(dict(row)), 201


@app.route("/api/events", methods=["GET"])
def list_events():
    start = request.args.get("start")
    end = request.args.get("end")
    if not start or not end:
        return jsonify({"error": "start and end required"}), 400
    try:
        parse_date(start)
        parse_date(end)
    except ValueError:
        return jsonify({"error": "invalid date"}), 400
    db = get_db()
    rows = db.execute(
        "SELECT * FROM events WHERE date >= ? AND date <= ? ORDER BY date, start_time",
        (start, end),
    ).fetchall()
    db.close()
    return jsonify([dict(r) for r in rows])


@app.route("/api/events/<int:event_id>", methods=["GET"])
def get_event(event_id):
    db = get_db()
    row = db.execute("SELECT * FROM events WHERE id=?", (event_id,)).fetchone()
    db.close()
    if row is None:
        return jsonify({"error": "not found"}), 404
    return jsonify(dict(row))


@app.route("/api/events/<int:event_id>", methods=["DELETE"])
def delete_event(event_id):
    db = get_db()
    row = db.execute("SELECT id FROM events WHERE id=?", (event_id,)).fetchone()
    if row is None:
        db.close()
        return jsonify({"error": "not found"}), 404
    db.execute("DELETE FROM events WHERE id=?", (event_id,))
    db.commit()
    db.close()
    return "", 204


init_db()

if __name__ == "__main__":
    app.run(debug=True)
