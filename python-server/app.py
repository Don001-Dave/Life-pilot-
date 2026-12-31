"""LifePilot - your personal Life OS. Python (Flask) backend + SQLite.

Run:  python app.py        then open http://localhost:5000 and "Install app".
"""
import os
import random
import sqlite3
import sys
from datetime import date, datetime, timedelta

from flask import Flask, g, jsonify, request, send_from_directory

HERE = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.environ.get("LIFEPILOT_DB", os.path.join(HERE, "lifepilot.db"))

app = Flask(__name__, static_folder=os.path.join(HERE, "static"), static_url_path="/static")
app.config["JSON_SORT_KEYS"] = False

PILLARS = ["financial", "intellectual", "physical", "spiritual", "social", "emotional"]

SEED_GOALS = {
    "financial": "Become financially literate and develop a saving culture.",
    "intellectual": "Strengthen university results and grow programming skills.",
    "physical": "Build a sustainable, healthy lifestyle.",
    "spiritual": "Develop a consistent spiritual life and stronger personal values.",
    "social": "Communicate clearly and build meaningful relationships.",
    "emotional": "Understand yourself and respond to situations thoughtfully.",
}

# (name, pillar, kind, target per week)
SEED_HABITS = [
    ("Record expenses", "financial", "daily", 7),
    ("Learn a financial concept", "financial", "weekly", 2),
    ("Save money", "financial", "weekly", 1),
    ("Study university coursework", "intellectual", "daily", 7),
    ("Practise mathematics", "intellectual", "weekly", 3),
    ("Practise JavaScript", "intellectual", "weekly", 3),
    ("Read or practise English", "intellectual", "weekly", 2),
    ("Exercise or walk", "physical", "weekly", 3),
    ("Consistent sleep routine", "physical", "daily", 7),
    ("Daily prayer", "spiritual", "daily", 7),
    ("Read & reflect on spiritual material", "spiritual", "weekly", 3),
    ("Have a meaningful conversation", "social", "weekly", 3),
    ("Daily emotional check-in", "emotional", "daily", 7),
    ("Journal / reflect", "emotional", "weekly", 4),
]

CHECKLIST = [
    ("install", "Install LifePilot to your home screen"),
    ("habits", "Review your starter habits and adjust them"),
    ("goals", "Write your six pillar goals"),
    ("money", "Log your first financial entry"),
    ("study", "Add your study and programming habits"),
    ("streaks", "Check your first habit and start a streak"),
    ("mood", "Log your first mood check-in"),
    ("journal", "Write your first journal entry"),
    ("review", "Do your first Sunday weekly review"),
    ("priorities", "Write down January's first three priorities"),
]

LESSONS = {
    "financial": ["What is money?", "Budgeting", "Saving", "Banking", "Interest and compound interest",
                  "Inflation", "Debt and credit", "Investing fundamentals"],
    "emotional": ["Understanding emotions", "Emotional awareness", "Emotional intelligence", "Self-control and patience",
                  "Stress management", "Self-confidence", "Empathy", "Resilience"],
    "social": ["Active listening", "Speaking clearly", "Writing and expressing ideas", "Building friendships",
               "Respectful communication", "Networking in academic and professional circles",
               "Handling disagreements respectfully"],
}
WEEKLY = {
    "financial": ["Record every expense this week", "Save something, even a small amount", "Review your spending once"],
    "intellectual": ["Complete one JavaScript exercise set", "Solve 10 maths problems", "Read or listen to English for 30 minutes"],
    "physical": ["Take a 20-minute walk", "Do a short workout", "Keep a consistent sleep time for 5 nights"],
    "spiritual": ["Read and reflect on spiritual material", "Practise gratitude daily", "Make time for quiet reflection"],
    "social": ["Start one meaningful conversation", "Practise explaining an idea clearly", "Reach out to someone you value",
               "Take part in an academic discussion", "Reflect on how well you listened"],
    "emotional": ["Journal about a difficult moment", "Practise one stress-management technique", "Name your emotions each evening"],
}
SUBJECTS = [  # (name, resource, stage)
    ("Mathematics", "Khan Academy", "now"), ("JavaScript", "freeCodeCamp", "now"),
    ("Computer science fundamentals", "CS50x", "now"), ("English", "British Council LearnEnglish", "now"),
    ("University courses", "Lectures and course materials", "now"),
    ("Algorithms", "VisuAlgo", "next"), ("Discrete mathematics", "MIT OpenCourseWare", "next"),
    ("Databases", "SQLBolt", "next"), ("Computer networking", "Cisco Networking Academy", "next"),
    ("Statistics", "Khan Academy", "next"), ("Software engineering", "The Odin Project", "next"),
]
# pillar -> [(key, label, unit, step, daily goal)]
METRICS = {
    "physical": [("sleep", "Sleep", "hrs", 1, 8), ("exercise", "Exercise", "min", 15, 30), ("water", "Water", "glasses", 1, 8)],
    "intellectual": [("study", "Study time", "min", 15, 120)],
    "spiritual": [("quiet", "Quiet time", "min", 5, 15)],
    "social": [("talks", "Conversations", "", 1, 2)],
    "emotional": [("gratitude", "Gratitude", "", 1, 3)],
}
CATEGORIES = ["Food", "Transport", "Data & airtime", "School", "Bills", "Personal", "Other"]

QUOTES = [
    "Small steps, repeated daily, become a life.",
    "You don't rise to your goals. You fall to your systems.",
    "Start before you feel ready. Momentum will do the rest.",
    "A missed day is a reason to resume, not to abandon.",
    "Consistency beats intensity.",
    "Build. Learn. Discipline. Grow.",
    "Finish what matters before you start what's new.",
    "Progress you can measure is progress you can trust.",
]


# ---------------------------------------------------------------- database
def get_db():
    if "db" not in g:
        g.db = sqlite3.connect(DB_PATH)
        g.db.row_factory = sqlite3.Row
        g.db.execute("PRAGMA foreign_keys = ON")
    return g.db


@app.teardown_appcontext
def close_db(_exc):
    db = g.pop("db", None)
    if db is not None:
        db.close()


SCHEMA = """
CREATE TABLE IF NOT EXISTS habits(
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, pillar TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'daily', target INTEGER NOT NULL DEFAULT 7,
  archived INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS checkins(
  habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  day TEXT NOT NULL, PRIMARY KEY(habit_id, day));
CREATE TABLE IF NOT EXISTS tasks(
  id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, due TEXT,
  done INTEGER NOT NULL DEFAULT 0, done_at TEXT, created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS moods(day TEXT PRIMARY KEY, score INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS water(day TEXT PRIMARY KEY, glasses INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS journal(
  id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, pillar TEXT, body TEXT NOT NULL,
  created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS money(
  id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, kind TEXT NOT NULL,
  amount REAL NOT NULL, note TEXT, category TEXT, goal_id INTEGER);
CREATE TABLE IF NOT EXISTS checklist(key TEXT PRIMARY KEY, done INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS goals(pillar TEXT PRIMARY KEY, text TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS metrics(day TEXT NOT NULL, key TEXT NOT NULL, value REAL NOT NULL DEFAULT 0, PRIMARY KEY(day,key));
CREATE TABLE IF NOT EXISTS curriculum(
  id INTEGER PRIMARY KEY AUTOINCREMENT, pillar TEXT NOT NULL, kind TEXT NOT NULL, label TEXT NOT NULL,
  ord INTEGER NOT NULL DEFAULT 0, done_on TEXT);
CREATE TABLE IF NOT EXISTS subjects(
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, resource TEXT,
  progress INTEGER NOT NULL DEFAULT 0, stage TEXT NOT NULL DEFAULT 'now');
CREATE TABLE IF NOT EXISTS sgoals(
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, target REAL NOT NULL, created TEXT NOT NULL);
"""


def init_db():
    db = sqlite3.connect(DB_PATH)
    db.executescript(SCHEMA)
    cols = {r[1] for r in db.execute("PRAGMA table_info(money)")}
    for col, typ in (("category", "TEXT"), ("goal_id", "INTEGER")):
        if col not in cols:
            db.execute(f"ALTER TABLE money ADD COLUMN {col} {typ}")
    if not db.execute("SELECT 1 FROM meta WHERE key='seeded2'").fetchone():
        for p, items in LESSONS.items():
            db.executemany("INSERT INTO curriculum(pillar,kind,label,ord) VALUES(?,?,?,?)",
                           [(p, "lesson", t, i) for i, t in enumerate(items)])
        for p, items in WEEKLY.items():
            db.executemany("INSERT INTO curriculum(pillar,kind,label,ord) VALUES(?,?,?,?)",
                           [(p, "weekly", t, i) for i, t in enumerate(items)])
        db.executemany("INSERT INTO subjects(name,resource,stage) VALUES(?,?,?)", SUBJECTS)
        db.execute("INSERT INTO meta VALUES('seeded2','1')")
        db.commit()
    if not db.execute("SELECT 1 FROM meta WHERE key='seeded'").fetchone():
        now = datetime.now().isoformat(timespec="seconds")
        db.executemany(
            "INSERT INTO habits(name,pillar,kind,target,created) VALUES(?,?,?,?,?)",
            [(n, p, k, t, now) for n, p, k, t in SEED_HABITS],
        )
        db.executemany("INSERT INTO goals VALUES(?,?)", SEED_GOALS.items())
        db.executemany("INSERT INTO checklist VALUES(?,0)", [(k,) for k, _ in CHECKLIST])
        db.executemany("INSERT INTO meta VALUES(?,?)", [("currency", "₦"), ("water_goal", "8"), ("seeded", "1")])
        db.commit()
    db.close()


# ---------------------------------------------------------------- helpers
def parse_day(s):
    try:
        return date.fromisoformat(s)
    except (TypeError, ValueError):
        return date.today()


def req_day():
    return parse_day(request.args.get("day") or (request.get_json(silent=True) or {}).get("day"))


def week_start(d):
    return d - timedelta(days=d.weekday())  # Monday


def meta(key, default=""):
    row = get_db().execute("SELECT value FROM meta WHERE key=?", (key,)).fetchone()
    return row["value"] if row else default


def daily_streak(days, today):
    d = today if today in days else today - timedelta(days=1)
    n = 0
    while d in days:
        n += 1
        d -= timedelta(days=1)
    return n


def weekly_streak(days, target, today):
    counts = {}
    for d in days:
        counts[week_start(d)] = counts.get(week_start(d), 0) + 1
    w = week_start(today)
    if counts.get(w, 0) < target:
        w -= timedelta(days=7)
    n = 0
    while counts.get(w, 0) >= target:
        n += 1
        w -= timedelta(days=7)
    return n


def habit_rows(today):
    db = get_db()
    habits = db.execute("SELECT * FROM habits WHERE archived=0 ORDER BY id").fetchall()
    checks = {}
    for r in db.execute("SELECT habit_id, day FROM checkins"):
        checks.setdefault(r["habit_id"], set()).add(date.fromisoformat(r["day"]))
    out = []
    ws = week_start(today)
    for h in habits:
        days = checks.get(h["id"], set())
        daily = h["kind"] == "daily"
        streak = daily_streak(days, today) if daily else weekly_streak(days, h["target"], today)
        week_count = sum(1 for d in days if ws <= d <= ws + timedelta(days=6))
        out.append({
            "id": h["id"], "name": h["name"], "pillar": h["pillar"], "kind": h["kind"],
            "target": 7 if daily else h["target"],
            "done_today": today in days, "streak": streak, "week_count": week_count,
            "week_met": week_count >= (7 if daily else h["target"]),
            "last7": [(today - timedelta(days=i)) in days for i in range(6, -1, -1)],
            "total": len(days),
        })
    return out


def tips_for(today, habits, mood7, water, goal):
    tips = []
    now = datetime.now()
    pending_week = [h for h in habits if h["kind"] == "weekly" and not h["week_met"]]
    days_left = 6 - today.weekday()
    behind = [h for h in pending_week if h["target"] - h["week_count"] > days_left + 1 - (1 if h["done_today"] else 0)]
    if behind:
        h = behind[0]
        tips.append({"icon": "⏳", "title": f"“{h['name']}” needs attention",
                     "body": f"{h['week_count']}/{h['target']} this week with {days_left + 1} day(s) left. Do it today to stay on pace."})
    if water < goal // 2 and now.hour >= 12:
        tips.append({"icon": "💧", "title": "Hydration is low",
                     "body": f"{water}/{goal} glasses so far. Drink a glass now and keep a bottle nearby."})
    if len(mood7) >= 3 and sum(mood7) / len(mood7) < 3:
        tips.append({"icon": "💜", "title": "Rough few days",
                     "body": "Your mood has been low lately. Try a short walk, prayer or a journal entry, and talk to someone you trust."})
    best = max(habits, key=lambda h: h["streak"], default=None)
    if best and best["streak"] >= 3:
        tips.append({"icon": "🔥", "title": f"{best['streak']}-{'day' if best['kind'] == 'daily' else 'week'} streak!",
                     "body": f"“{best['name']}” is on a roll. A missed day is a reason to resume, not abandon."})
    if today.weekday() == 6:
        tips.append({"icon": "🗓️", "title": "It's Sunday: weekly review",
                     "body": "Open Plan → Weekly review. Look at your numbers, then choose three priorities for next week."})
    tips.append({"icon": "🍅", "title": "Try the Pomodoro technique",
                 "body": "Work for 25 minutes, then take a 5-minute break. After 4 cycles, take a longer 15–30 minute break."})
    return tips


# ---------------------------------------------------------------- pages
@app.route("/")
def index():
    return send_from_directory(app.static_folder, "index.html")


@app.route("/sw.js")
def sw():  # service worker must live at the root to control the whole app
    r = send_from_directory(app.static_folder, "sw.js")
    r.headers["Cache-Control"] = "no-cache"
    r.headers["Service-Worker-Allowed"] = "/"
    return r


@app.route("/manifest.webmanifest")
def manifest():
    return send_from_directory(app.static_folder, "manifest.webmanifest", mimetype="application/manifest+json")


# ---------------------------------------------------------------- today
@app.get("/api/today")
def api_today():
    db = get_db()
    today = req_day()
    d = today.isoformat()
    habits = habit_rows(today)
    due = [h for h in habits if h["kind"] == "daily" or not h["week_met"] or h["done_today"]]
    done = [h for h in due if h["done_today"]]
    tasks = [dict(r) for r in db.execute(
        "SELECT id,title,due,done FROM tasks WHERE done=0 OR done_at=? ORDER BY done, COALESCE(due,'9999'), id", (d,))]
    for t in tasks:
        t["overdue"] = bool(t["due"] and t["due"] < d and not t["done"])
    mood_rows = db.execute("SELECT day,score FROM moods WHERE day>? AND day<=? ORDER BY day",
                           ((today - timedelta(days=7)).isoformat(), d)).fetchall()
    mood_map = {r["day"]: r["score"] for r in mood_rows}
    mood7 = [mood_map.get((today - timedelta(days=i)).isoformat()) for i in range(6, -1, -1)]
    w = db.execute("SELECT glasses FROM water WHERE day=?", (d,)).fetchone()
    glasses = w["glasses"] if w else 0
    goal = int(meta("water_goal", "8"))
    random.seed(today.toordinal())
    return jsonify({
        "day": d, "quote": random.choice(QUOTES),
        "ring": {"done": len(done), "due": len(due)},
        "habits": due, "tasks": tasks,
        "mood": {"today": mood_map.get(d), "week": mood7,
                 "avg": round(sum(mood_map.values()) / len(mood_map), 1) if mood_map else None},
        "water": {"glasses": glasses, "goal": goal},
        "tips": tips_for(today, habits, [s for s in mood7 if s], glasses, goal),
        "currency": meta("currency", "₦"),
    })


# ---------------------------------------------------------------- habits
@app.get("/api/habits")
def api_habits():
    return jsonify(habit_rows(req_day()))


@app.post("/api/habits")
def api_habit_add():
    j = request.get_json(force=True)
    name = (j.get("name") or "").strip()[:80]
    pillar = j.get("pillar") if j.get("pillar") in PILLARS else "intellectual"
    kind = "weekly" if j.get("kind") == "weekly" else "daily"
    target = max(1, min(7, int(j.get("target") or 3))) if kind == "weekly" else 7
    if not name:
        return jsonify(error="Name required"), 400
    db = get_db()
    db.execute("INSERT INTO habits(name,pillar,kind,target,created) VALUES(?,?,?,?,?)",
               (name, pillar, kind, target, datetime.now().isoformat(timespec="seconds")))
    db.commit()
    return jsonify(ok=True)


@app.post("/api/habits/<int:hid>/toggle")
def api_habit_toggle(hid):
    db = get_db()
    d = req_day().isoformat()
    if db.execute("SELECT 1 FROM checkins WHERE habit_id=? AND day=?", (hid, d)).fetchone():
        db.execute("DELETE FROM checkins WHERE habit_id=? AND day=?", (hid, d))
    else:
        db.execute("INSERT INTO checkins VALUES(?,?)", (hid, d))
        db.execute("INSERT OR IGNORE INTO checklist VALUES('streaks',0)")
        db.execute("UPDATE checklist SET done=1 WHERE key='streaks'")
    db.commit()
    return jsonify(ok=True)


@app.delete("/api/habits/<int:hid>")
def api_habit_delete(hid):
    db = get_db()
    db.execute("UPDATE habits SET archived=1 WHERE id=?", (hid,))  # keep history
    db.commit()
    return jsonify(ok=True)


# ---------------------------------------------------------------- tasks
@app.post("/api/tasks")
def api_task_add():
    j = request.get_json(force=True)
    title = (j.get("title") or "").strip()[:140]
    if not title:
        return jsonify(error="Title required"), 400
    db = get_db()
    db.execute("INSERT INTO tasks(title,due,created) VALUES(?,?,?)",
               (title, j.get("due") or None, datetime.now().isoformat(timespec="seconds")))
    db.commit()
    return jsonify(ok=True)


@app.post("/api/tasks/<int:tid>/toggle")
def api_task_toggle(tid):
    db = get_db()
    row = db.execute("SELECT done FROM tasks WHERE id=?", (tid,)).fetchone()
    if not row:
        return jsonify(error="Not found"), 404
    if row["done"]:
        db.execute("UPDATE tasks SET done=0, done_at=NULL WHERE id=?", (tid,))
    else:
        db.execute("UPDATE tasks SET done=1, done_at=? WHERE id=?", (req_day().isoformat(), tid))
    db.commit()
    return jsonify(ok=True)


@app.delete("/api/tasks/<int:tid>")
def api_task_delete(tid):
    db = get_db()
    db.execute("DELETE FROM tasks WHERE id=?", (tid,))
    db.commit()
    return jsonify(ok=True)


# ---------------------------------------------------------------- mood & water
@app.post("/api/mood")
def api_mood():
    j = request.get_json(force=True)
    score = max(1, min(5, int(j.get("score", 3))))
    db = get_db()
    db.execute("INSERT INTO moods VALUES(?,?) ON CONFLICT(day) DO UPDATE SET score=excluded.score",
               (req_day().isoformat(), score))
    db.execute("UPDATE checklist SET done=1 WHERE key='mood'")
    db.commit()
    return jsonify(ok=True)


@app.post("/api/water")
def api_water():
    j = request.get_json(force=True)
    d = req_day().isoformat()
    db = get_db()
    db.execute("INSERT OR IGNORE INTO water VALUES(?,0)", (d,))
    db.execute("UPDATE water SET glasses=MAX(0, MIN(30, glasses+?)) WHERE day=?", (int(j.get("delta", 1)), d))
    db.commit()
    return jsonify(ok=True)


# ---------------------------------------------------------------- journal
@app.get("/api/journal")
def api_journal():
    rows = get_db().execute("SELECT id,day,pillar,body FROM journal ORDER BY day DESC, id DESC LIMIT 200")
    return jsonify([dict(r) for r in rows])


@app.post("/api/journal")
def api_journal_add():
    j = request.get_json(force=True)
    body = (j.get("body") or "").strip()[:5000]
    if not body:
        return jsonify(error="Write something first"), 400
    pillar = j.get("pillar") if j.get("pillar") in PILLARS else None
    db = get_db()
    db.execute("INSERT INTO journal(day,pillar,body,created) VALUES(?,?,?,?)",
               (req_day().isoformat(), pillar, body, datetime.now().isoformat(timespec="seconds")))
    db.execute("UPDATE checklist SET done=1 WHERE key='journal'")
    db.commit()
    return jsonify(ok=True)


@app.delete("/api/journal/<int:jid>")
def api_journal_delete(jid):
    db = get_db()
    db.execute("DELETE FROM journal WHERE id=?", (jid,))
    db.commit()
    return jsonify(ok=True)


# ---------------------------------------------------------------- money
@app.get("/api/money")
def api_money():
    db = get_db()
    today = req_day()
    month = today.strftime("%Y-%m")
    rows = db.execute("SELECT id,day,kind,amount,note FROM money ORDER BY day DESC, id DESC LIMIT 300").fetchall()

    def total(kind, prefix=""):
        r = db.execute("SELECT COALESCE(SUM(amount),0) s FROM money WHERE kind=? AND day LIKE ?", (kind, prefix + "%")).fetchone()
        return round(r["s"], 2)

    income, expense, saving = total("income", month), total("expense", month), total("saving", month)
    return jsonify({
        "currency": meta("currency", "₦"), "month": month,
        "income": income, "expense": expense, "saving": saving,
        "saved_total": total("saving"),
        "rate": round(100 * saving / income) if income else None,
        "entries": [dict(r) for r in rows],
    })


@app.post("/api/money")
def api_money_add():
    j = request.get_json(force=True)
    try:
        amount = round(float(j.get("amount")), 2)
    except (TypeError, ValueError):
        return jsonify(error="Enter a valid amount"), 400
    kind = j.get("kind") if j.get("kind") in ("income", "expense", "saving") else "expense"
    if amount <= 0:
        return jsonify(error="Amount must be above zero"), 400
    db = get_db()
    cat = j.get("category") if kind == "expense" and j.get("category") in CATEGORIES else None
    goal = None
    if kind == "saving" and j.get("goal_id"):
        g_ = db.execute("SELECT id FROM sgoals WHERE id=?", (int(j["goal_id"]),)).fetchone()
        goal = g_["id"] if g_ else None
    db.execute("INSERT INTO money(day,kind,amount,note,category,goal_id) VALUES(?,?,?,?,?,?)",
               (req_day().isoformat(), kind, amount, (j.get("note") or "").strip()[:80], cat, goal))
    db.execute("UPDATE checklist SET done=1 WHERE key='money'")
    db.commit()
    return jsonify(ok=True)


@app.delete("/api/money/<int:mid>")
def api_money_delete(mid):
    db = get_db()
    db.execute("DELETE FROM money WHERE id=?", (mid,))
    db.commit()
    return jsonify(ok=True)


# ---------------------------------------------------------------- plan, goals, review, settings
@app.get("/api/plan")
def api_plan():
    db = get_db()
    done = {r["key"]: bool(r["done"]) for r in db.execute("SELECT key,done FROM checklist")}
    goals = {r["pillar"]: r["text"] for r in db.execute("SELECT pillar,text FROM goals")}
    return jsonify({
        "checklist": [{"key": k, "label": l, "done": done.get(k, False)} for k, l in CHECKLIST],
        "goals": goals, "settings": {"currency": meta("currency", "₦"), "water_goal": int(meta("water_goal", "8"))},
    })


@app.post("/api/checklist/<key>")
def api_checklist(key):
    db = get_db()
    db.execute("UPDATE checklist SET done = 1 - done WHERE key=?", (key,))
    db.commit()
    return jsonify(ok=True)


@app.put("/api/goals/<pillar>")
def api_goal(pillar):
    if pillar not in PILLARS:
        return jsonify(error="Unknown pillar"), 404
    text = (request.get_json(force=True).get("text") or "").strip()[:240]
    db = get_db()
    db.execute("INSERT INTO goals VALUES(?,?) ON CONFLICT(pillar) DO UPDATE SET text=excluded.text", (pillar, text))
    if text:
        db.execute("UPDATE checklist SET done=1 WHERE key='goals'")
    db.commit()
    return jsonify(ok=True)


@app.put("/api/settings")
def api_settings():
    j = request.get_json(force=True)
    db = get_db()
    if "currency" in j:
        db.execute("UPDATE meta SET value=? WHERE key='currency'", ((j["currency"] or "₦")[:3],))
    if "water_goal" in j:
        db.execute("UPDATE meta SET value=? WHERE key='water_goal'", (str(max(1, min(20, int(j["water_goal"])))),))
    db.commit()
    return jsonify(ok=True)


@app.get("/api/review")
def api_review():
    db = get_db()
    today = req_day()
    start = (today - timedelta(days=6)).isoformat()
    end = today.isoformat()
    habits = habit_rows(today)
    expected = sum(7 if h["kind"] == "daily" else h["target"] for h in habits)
    actual = 0
    for h in habits:
        cap = 7 if h["kind"] == "daily" else h["target"]
        actual += min(sum(h["last7"]), cap)
    q = lambda sql, *a: db.execute(sql, a).fetchone()[0]
    avg_mood = db.execute("SELECT AVG(score) FROM moods WHERE day BETWEEN ? AND ?", (start, end)).fetchone()[0]
    avg_water = db.execute("SELECT AVG(glasses) FROM water WHERE day BETWEEN ? AND ?", (start, end)).fetchone()[0]
    best = max(habits, key=lambda h: h["streak"], default=None)
    return jsonify({
        "from": start, "to": end,
        "consistency": round(100 * actual / expected) if expected else 0,
        "checkins": sum(sum(h["last7"]) for h in habits),
        "tasks_done": q("SELECT COUNT(*) FROM tasks WHERE done=1 AND done_at BETWEEN ? AND ?", start, end),
        "avg_mood": round(avg_mood, 1) if avg_mood else None,
        "avg_water": round(avg_water, 1) if avg_water else None,
        "saved": q("SELECT COALESCE(SUM(amount),0) FROM money WHERE kind='saving' AND day BETWEEN ? AND ?", start, end),
        "journal": q("SELECT COUNT(*) FROM journal WHERE day BETWEEN ? AND ?", start, end),
        "best": {"name": best["name"], "streak": best["streak"], "kind": best["kind"]} if best and best["streak"] else None,
        "currency": meta("currency", "₦"),
    })


# ---------------------------------------------------------------- pillar dashboards
def consistency(habits):
    expected = sum(7 if h["kind"] == "daily" else h["target"] for h in habits)
    actual = sum(min(sum(h["last7"]), 7 if h["kind"] == "daily" else h["target"]) for h in habits)
    return round(100 * actual / expected) if expected else 0


def metric_week(db, key, today):
    days = [today - timedelta(days=i) for i in range(6, -1, -1)]
    table, col, kcol = ("water", "glasses", None) if key == "water" else ("metrics", "value", key)
    if key == "water":
        rows = db.execute("SELECT day, glasses v FROM water WHERE day BETWEEN ? AND ?",
                          (days[0].isoformat(), today.isoformat())).fetchall()
    else:
        rows = db.execute("SELECT day, value v FROM metrics WHERE key=? AND day BETWEEN ? AND ?",
                          (key, days[0].isoformat(), today.isoformat())).fetchall()
    m = {r["day"]: r["v"] for r in rows}
    return [m.get(d.isoformat(), 0) for d in days]


def mood_block(db, today):
    rows = db.execute("SELECT day,score FROM moods WHERE day>? AND day<=?",
                      ((today - timedelta(days=7)).isoformat(), today.isoformat())).fetchall()
    m = {r["day"]: r["score"] for r in rows}
    week = [m.get((today - timedelta(days=i)).isoformat()) for i in range(6, -1, -1)]
    return {"today": m.get(today.isoformat()), "week": week,
            "avg": round(sum(m.values()) / len(m), 1) if m else None}


def finance_summary(db, today):
    month = today.strftime("%Y-%m")

    def s(kind, pref=""):
        return db.execute("SELECT COALESCE(SUM(amount),0) FROM money WHERE kind=? AND day LIKE ?",
                          (kind, pref + "%")).fetchone()[0]

    inc, exp, sav = s("income"), s("expense"), s("saving")
    mi, me, ms = s("income", month), s("expense", month), s("saving", month)
    cats = db.execute("SELECT COALESCE(category,'Other') c, SUM(amount) a FROM money WHERE kind='expense' AND day LIKE ? "
                      "GROUP BY c ORDER BY a DESC", (month + "%",)).fetchall()
    goals = []
    for g in db.execute("SELECT id,name,target FROM sgoals ORDER BY id"):
        saved = db.execute("SELECT COALESCE(SUM(amount),0) FROM money WHERE goal_id=? AND kind='saving'", (g["id"],)).fetchone()[0]
        goals.append({"id": g["id"], "name": g["name"], "target": g["target"], "saved": round(saved, 2)})
    tx = db.execute("SELECT m.id,m.day,m.kind,m.amount,m.note,m.category,g.name goal FROM money m "
                    "LEFT JOIN sgoals g ON g.id=m.goal_id ORDER BY m.day DESC, m.id DESC LIMIT 100").fetchall()
    return {
        "currency": meta("currency", "₦"), "categories": CATEGORIES,
        "total": round(inc - exp, 2), "available": round(inc - exp - sav, 2), "savings": round(sav, 2),
        "month": {"income": round(mi, 2), "expense": round(me, 2), "saving": round(ms, 2),
                  "rate": round(100 * ms / mi) if mi else None},
        "spending": [{"name": r["c"], "amount": round(r["a"], 2)} for r in cats],
        "goals": goals, "tx": [dict(r) for r in tx],
    }


@app.get("/api/pillars")
def api_pillars():
    db = get_db()
    today = req_day()
    habits = habit_rows(today)
    cur = meta("currency", "₦")
    out = []
    for p in PILLARS:
        hp = [h for h in habits if h["pillar"] == p]
        wk = lambda k: sum(metric_week(db, k, today))
        if p == "financial":
            f = finance_summary(db, today)
            stat = f"Saved {cur}{f['month']['saving']:,.0f} this month"
        elif p == "intellectual":
            stat = f"{wk('study'):.0f} min studied this week"
        elif p == "physical":
            ws = metric_week(db, "sleep", today)
            logged = [x for x in ws if x]
            stat = f"Sleep avg {sum(logged) / len(logged):.1f}h" if logged else f"Exercise {wk('exercise'):.0f} min this week"
        elif p == "spiritual":
            stat = f"{wk('quiet'):.0f} min of quiet time this week"
        elif p == "social":
            stat = f"{wk('talks'):.0f} conversations this week"
        else:
            avg = mood_block(db, today)["avg"]
            stat = f"Mood average {avg}/5" if avg else "Log your mood to begin"
        out.append({"pillar": p, "score": consistency(hp), "habits": len(hp), "stat": stat})
    return jsonify(out)


@app.get("/api/pillar/<p>")
def api_pillar(p):
    if p not in PILLARS:
        return jsonify(error="Unknown pillar"), 404
    db = get_db()
    today = req_day()
    ws = week_start(today)
    habits = [h for h in habit_rows(today) if h["pillar"] == p]
    goal = db.execute("SELECT text FROM goals WHERE pillar=?", (p,)).fetchone()
    tiles = []
    for key, label, unit, step, g in METRICS.get(p, []):
        week = metric_week(db, key, today)
        tiles.append({"key": key, "label": label, "unit": unit, "step": step,
                      "goal": int(meta("water_goal", "8")) if key == "water" else g,
                      "today": week[-1], "week": week, "total": round(sum(week), 1)})
    cur = []
    for r in db.execute("SELECT id,kind,label,done_on FROM curriculum WHERE pillar=? ORDER BY kind DESC, ord, id", (p,)):
        d = r["done_on"]
        done = bool(d) if r["kind"] == "lesson" else bool(d and ws.isoformat() <= d <= (ws + timedelta(days=6)).isoformat())
        cur.append({"id": r["id"], "kind": r["kind"], "label": r["label"], "done": done})
    out = {
        "pillar": p, "goal": goal["text"] if goal else "", "score": consistency(habits), "habits": habits,
        "activity": [sum(h["last7"][i] for h in habits) for i in range(7)],
        "metrics": tiles, "curriculum": cur,
        "journal": [dict(r) for r in db.execute(
            "SELECT id,day,body FROM journal WHERE pillar=? ORDER BY day DESC, id DESC LIMIT 3", (p,))],
    }
    if p == "financial":
        out["finance"] = finance_summary(db, today)
    if p == "intellectual":
        out["subjects"] = [dict(r) for r in db.execute("SELECT id,name,resource,progress,stage FROM subjects ORDER BY id")]
    if p == "emotional":
        out["mood"] = mood_block(db, today)
    return jsonify(out)


@app.post("/api/metric")
def api_metric():
    j = request.get_json(force=True)
    key = j.get("key")
    valid = {m[0]: m for ms in METRICS.values() for m in ms}
    if key not in valid:
        return jsonify(error="Unknown metric"), 400
    delta = float(j.get("delta", 1))
    d = req_day().isoformat()
    db = get_db()
    if key == "water":
        db.execute("INSERT OR IGNORE INTO water VALUES(?,0)", (d,))
        db.execute("UPDATE water SET glasses=MAX(0, MIN(30, glasses+?)) WHERE day=?", (int(delta), d))
    else:
        db.execute("INSERT OR IGNORE INTO metrics VALUES(?,?,0)", (d, key))
        db.execute("UPDATE metrics SET value=MAX(0, MIN(1440, value+?)) WHERE day=? AND key=?", (delta, d, key))
    db.commit()
    return jsonify(ok=True)


@app.post("/api/curriculum/<int:cid>/toggle")
def api_curriculum_toggle(cid):
    db = get_db()
    row = db.execute("SELECT kind,done_on FROM curriculum WHERE id=?", (cid,)).fetchone()
    if not row:
        return jsonify(error="Not found"), 404
    today = req_day()
    d = row["done_on"]
    if row["kind"] == "weekly":
        ws = week_start(today)
        is_done = bool(d and ws.isoformat() <= d <= (ws + timedelta(days=6)).isoformat())
    else:
        is_done = bool(d)
    db.execute("UPDATE curriculum SET done_on=? WHERE id=?", (None if is_done else today.isoformat(), cid))
    db.commit()
    return jsonify(ok=True)


@app.post("/api/subjects")
def api_subject_add():
    j = request.get_json(force=True)
    name = (j.get("name") or "").strip()[:60]
    if not name:
        return jsonify(error="Name required"), 400
    db = get_db()
    db.execute("INSERT INTO subjects(name,resource,stage) VALUES(?,?,?)",
               (name, (j.get("resource") or "").strip()[:80], "next" if j.get("stage") == "next" else "now"))
    db.commit()
    return jsonify(ok=True)


@app.put("/api/subjects/<int:sid>")
def api_subject_update(sid):
    j = request.get_json(force=True)
    db = get_db()
    if "progress" in j:
        db.execute("UPDATE subjects SET progress=? WHERE id=?", (max(0, min(100, int(j["progress"]))), sid))
    if j.get("stage") in ("now", "next"):
        db.execute("UPDATE subjects SET stage=? WHERE id=?", (j["stage"], sid))
    db.commit()
    return jsonify(ok=True)


@app.delete("/api/subjects/<int:sid>")
def api_subject_delete(sid):
    db = get_db()
    db.execute("DELETE FROM subjects WHERE id=?", (sid,))
    db.commit()
    return jsonify(ok=True)


@app.post("/api/sgoals")
def api_sgoal_add():
    j = request.get_json(force=True)
    name = (j.get("name") or "").strip()[:60]
    try:
        target = float(j.get("target"))
    except (TypeError, ValueError):
        return jsonify(error="Enter a target amount"), 400
    if not name or target <= 0:
        return jsonify(error="Name and a target above zero are required"), 400
    db = get_db()
    db.execute("INSERT INTO sgoals(name,target,created) VALUES(?,?,?)", (name, target, datetime.now().isoformat(timespec="seconds")))
    db.commit()
    return jsonify(ok=True)


@app.delete("/api/sgoals/<int:gid>")
def api_sgoal_delete(gid):
    db = get_db()
    db.execute("UPDATE money SET goal_id=NULL WHERE goal_id=?", (gid,))  # savings stay in your savings
    db.execute("DELETE FROM sgoals WHERE id=?", (gid,))
    db.commit()
    return jsonify(ok=True)


init_db()

if __name__ == "__main__":
    host = "0.0.0.0" if "--lan" in sys.argv else "127.0.0.1"
    port = int(os.environ.get("PORT", 5000))
    print(f"\n  LifePilot running → http://localhost:{port}\n  Open it in Chrome and tap ⋮ → Install app\n")
    app.run(host=host, port=port, debug=False, threaded=True)
