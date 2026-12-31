/* LifePilot on-device data layer: the Python backend's logic, ported to run inside the app.
   Everything is stored privately on the phone (IndexedDB) so the app works fully offline. */
"use strict";
const Store = (() => {
  const PILLARS = ["financial", "intellectual", "physical", "spiritual", "social", "emotional"];
  const SEED_GOALS = {
    financial: "Become financially literate and develop a saving culture.",
    intellectual: "Strengthen university results and grow programming skills.",
    physical: "Build a sustainable, healthy lifestyle.",
    spiritual: "Develop a consistent spiritual life and stronger personal values.",
    social: "Communicate clearly and build meaningful relationships.",
    emotional: "Understand yourself and respond to situations thoughtfully.",
  };
  const SEED_HABITS = [
    ["Record expenses", "financial", "daily", 7], ["Learn a financial concept", "financial", "weekly", 2],
    ["Save money", "financial", "weekly", 1], ["Study university coursework", "intellectual", "daily", 7],
    ["Practise mathematics", "intellectual", "weekly", 3], ["Practise JavaScript", "intellectual", "weekly", 3],
    ["Read or practise English", "intellectual", "weekly", 2], ["Exercise or walk", "physical", "weekly", 3],
    ["Consistent sleep routine", "physical", "daily", 7], ["Daily prayer", "spiritual", "daily", 7],
    ["Read & reflect on spiritual material", "spiritual", "weekly", 3], ["Have a meaningful conversation", "social", "weekly", 3],
    ["Daily emotional check-in", "emotional", "daily", 7], ["Journal / reflect", "emotional", "weekly", 4],
  ];
  const CHECKLIST = ["install", "habits", "goals", "money", "study", "streaks", "mood", "journal", "review", "priorities"];
  const LESSONS = {
    financial: ["What is money?", "Budgeting", "Saving", "Banking", "Interest and compound interest", "Inflation", "Debt and credit", "Investing fundamentals"],
    emotional: ["Understanding emotions", "Emotional awareness", "Emotional intelligence", "Self-control and patience", "Stress management", "Self-confidence", "Empathy", "Resilience"],
    social: ["Active listening", "Speaking clearly", "Writing and expressing ideas", "Building friendships", "Respectful communication", "Networking in academic and professional circles", "Handling disagreements respectfully"],
  };
  const WEEKLY = {
    financial: ["Record every expense this week", "Save something, even a small amount", "Review your spending once"],
    intellectual: ["Complete one JavaScript exercise set", "Solve 10 maths problems", "Read or listen to English for 30 minutes"],
    physical: ["Take a 20-minute walk", "Do a short workout", "Keep a consistent sleep time for 5 nights"],
    spiritual: ["Read and reflect on spiritual material", "Practise gratitude daily", "Make time for quiet reflection"],
    social: ["Start one meaningful conversation", "Practise explaining an idea clearly", "Reach out to someone you value", "Take part in an academic discussion", "Reflect on how well you listened"],
    emotional: ["Journal about a difficult moment", "Practise one stress-management technique", "Name your emotions each evening"],
  };
  const SUBJECTS = [
    ["Mathematics", "Khan Academy", "now"], ["JavaScript", "freeCodeCamp", "now"], ["Computer science fundamentals", "CS50x", "now"],
    ["English", "British Council LearnEnglish", "now"], ["University courses", "Lectures and course materials", "now"],
    ["Algorithms", "VisuAlgo", "next"], ["Discrete mathematics", "MIT OpenCourseWare", "next"], ["Databases", "SQLBolt", "next"],
    ["Computer networking", "Cisco Networking Academy", "next"], ["Statistics", "Khan Academy", "next"], ["Software engineering", "The Odin Project", "next"],
  ];
  const METRICS = {
    physical: [["sleep", "Sleep", "hrs", 1, 8], ["exercise", "Exercise", "min", 15, 30], ["water", "Water", "glasses", 1, 8]],
    intellectual: [["study", "Study time", "min", 15, 120]], spiritual: [["quiet", "Quiet time", "min", 5, 15]],
    social: [["talks", "Conversations", "", 1, 2]], emotional: [["gratitude", "Gratitude", "", 1, 3]],
  };
  const CATEGORIES = ["Food", "Transport", "Data & airtime", "School", "Bills", "Personal", "Other"];
  const QUOTES = ["Small steps, repeated daily, become a life.", "You don't rise to your goals. You fall to your systems.",
    "Start before you feel ready. Momentum will do the rest.", "A missed day is a reason to resume, not to abandon.",
    "Consistency beats intensity.", "Build. Learn. Discipline. Grow.", "Finish what matters before you start what's new.",
    "Progress you can measure is progress you can trust."];

  /* ---------- tiny date helpers (all local time) ---------- */
  const p2 = n => String(n).padStart(2, "0");
  const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const parse = s => (/^\d{4}-\d{2}-\d{2}$/.test(s || "") ? new Date(s + "T12:00:00") : new Date(new Date().setHours(12, 0, 0, 0)));
  const add = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const wstart = d => add(d, -((d.getDay() + 6) % 7));
  const r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;
  const nowIso = () => new Date().toISOString().slice(0, 19);
  const bad = m => { throw new Error(m); };

  /* ---------- persistence: AES-GCM encrypted with a key derived from your passcode ---------- */
  let db = null, rec = null, key = null, legacy = null, release;
  let ready = new Promise(r => (release = r));
  const te = new TextEncoder(), td = new TextDecoder(), ITER = 200000;
  const b64 = u => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const derive = async (pass, salt, iter) => {
    const base = await crypto.subtle.importKey("raw", te.encode(pass), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  };
  const seal = async (k, obj, head) => {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, te.encode(JSON.stringify(obj)));
    return { ...head, iv: b64(iv), data: b64(new Uint8Array(ct)) };
  };
  const unseal = async (k, r) => JSON.parse(td.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(r.iv) }, k, unb64(r.data))));
  const idb = () => new Promise((res, rej) => {
    const r = indexedDB.open("lifepilot", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  async function idbGet() {
    try {
      const h = await idb();
      const v = await new Promise((res, rej) => { const q = h.transaction("kv").objectStore("kv").get("db"); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
      h.close(); return v || null;
    } catch (e) { try { return JSON.parse(localStorage.getItem("lp_db")); } catch (e2) { return null; } }
  }
  async function idbPut(v) {
    try {
      const h = await idb();
      await new Promise((res, rej) => { const t = h.transaction("kv", "readwrite"); t.objectStore("kv").put(v, "db"); t.oncomplete = res; t.onerror = () => rej(t.error); });
      h.close();
    } catch (e) { try { localStorage.setItem("lp_db", JSON.stringify(v)); } catch (e2) { } }
  }
  function fresh() {
    const d = { v: 1, seq: {}, habits: [], checkins: [], tasks: [], moods: {}, water: {}, journal: [], money: [], checklist: {}, goals: { ...SEED_GOALS },
      meta: { currency: "₦", water_goal: 8 }, metrics: {}, curriculum: [], subjects: [], sgoals: [] };
    db = d;
    SEED_HABITS.forEach(([name, pillar, kind, target]) => d.habits.push({ id: nid("habits"), name, pillar, kind, target, archived: 0, created: nowIso() }));
    CHECKLIST.forEach(k => d.checklist[k] = 0);
    for (const [p, items] of Object.entries(LESSONS)) items.forEach((label, ord) => d.curriculum.push({ id: nid("cur"), pillar: p, kind: "lesson", label, ord, done_on: null }));
    for (const [p, items] of Object.entries(WEEKLY)) items.forEach((label, ord) => d.curriculum.push({ id: nid("cur"), pillar: p, kind: "weekly", label, ord, done_on: null }));
    SUBJECTS.forEach(([name, resource, stage]) => d.subjects.push({ id: nid("subj"), name, resource, progress: 0, stage }));
    return d;
  }
  const nid = k => { db.seq[k] = (db.seq[k] || 0) + 1; return db.seq[k]; };
  let queue = Promise.resolve();
  const save = () => (queue = queue.then(async () => {
    if (!key || !db) return;
    rec = await seal(key, db, { lp: 1, enc: true, salt: rec.salt, iter: rec.iter }); await idbPut(rec);
  }));
  async function init() { const v = await idbGet(); if (!v) return "setup"; if (v.enc) { rec = v; return "locked"; } legacy = v; return "setup"; }
  async function setup(pass) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    key = await derive(pass, salt, ITER);
    db = legacy && legacy.habits && legacy.seq ? legacy : fresh(); legacy = null;
    rec = { lp: 1, enc: true, salt: b64(salt), iter: ITER }; await save(); release();
    try { navigator.storage?.persist?.(); } catch (e) { }
  }
  async function unlock(pass) {
    const k = await derive(pass, unb64(rec.salt), rec.iter);
    try { db = await unseal(k, rec); } catch (e) { throw new Error("Wrong passcode"); }
    key = k; release();
  }
  function lock() { db = null; key = null; ready = new Promise(r => (release = r)); }
  async function changePass(oldp, newp) {
    const ok = await derive(oldp, unb64(rec.salt), rec.iter);
    try { await unseal(ok, rec); } catch (e) { throw new Error("Current passcode is wrong"); }
    const salt = crypto.getRandomValues(new Uint8Array(16));
    key = await derive(newp, salt, ITER); rec = { ...rec, salt: b64(salt), iter: ITER }; await save();
  }

  /* ---------- logic (mirrors app.py) ---------- */
  const meta = k => db.meta[k];
  const maxBy = (arr, f) => arr.reduce((a, x) => (a === null || f(x) > f(a) ? x : a), null);

  function dailyStreak(days, today) {
    let d = days.has(iso(today)) ? today : add(today, -1), n = 0;
    while (days.has(iso(d))) { n++; d = add(d, -1); }
    return n;
  }
  function weeklyStreak(days, target, today) {
    const counts = {};
    for (const s of days) { const k = iso(wstart(parse(s))); counts[k] = (counts[k] || 0) + 1; }
    let w = wstart(today);
    if ((counts[iso(w)] || 0) < target) w = add(w, -7);
    let n = 0;
    while ((counts[iso(w)] || 0) >= target) { n++; w = add(w, -7); }
    return n;
  }
  function habitRows(today) {
    const ts = iso(today), ws = wstart(today), a = iso(ws), b = iso(add(ws, 6)), by = {};
    for (const c of db.checkins) (by[c.habit_id] ||= new Set()).add(c.day);
    return db.habits.filter(h => !h.archived).map(h => {
      const days = by[h.id] || new Set(), daily = h.kind === "daily";
      let wc = 0; for (const d of days) if (d >= a && d <= b) wc++;
      const target = daily ? 7 : h.target;
      return { id: h.id, name: h.name, pillar: h.pillar, kind: h.kind, target, done_today: days.has(ts),
        streak: daily ? dailyStreak(days, today) : weeklyStreak(days, h.target, today), week_count: wc, week_met: wc >= target,
        last7: [6, 5, 4, 3, 2, 1, 0].map(i => days.has(iso(add(today, -i)))), total: days.size };
    });
  }
  const consistency = hs => {
    const exp = hs.reduce((s, h) => s + (h.kind === "daily" ? 7 : h.target), 0);
    const act = hs.reduce((s, h) => s + Math.min(h.last7.filter(Boolean).length, h.kind === "daily" ? 7 : h.target), 0);
    return exp ? Math.round(100 * act / exp) : 0;
  };
  function tips(today, habits, mood7, water, goal) {
    const t = [], hour = new Date().getHours(), left = 6 - ((today.getDay() + 6) % 7);
    const behind = habits.filter(h => h.kind === "weekly" && !h.week_met).filter(h => h.target - h.week_count > left + 1 - (h.done_today ? 1 : 0));
    if (behind.length) { const h = behind[0]; t.push({ icon: "⏳", title: `“${h.name}” needs attention`, body: `${h.week_count}/${h.target} this week with ${left + 1} day(s) left. Do it today to stay on pace.` }); }
    if (water < Math.floor(goal / 2) && hour >= 12) t.push({ icon: "💧", title: "Hydration is low", body: `${water}/${goal} glasses so far. Drink a glass now and keep a bottle nearby.` });
    if (mood7.length >= 3 && mood7.reduce((a, b) => a + b, 0) / mood7.length < 3) t.push({ icon: "💜", title: "Rough few days", body: "Your mood has been low lately. Try a short walk, prayer or a journal entry, and talk to someone you trust." });
    const best = maxBy(habits, h => h.streak);
    if (best && best.streak >= 3) t.push({ icon: "🔥", title: `${best.streak}-${best.kind === "daily" ? "day" : "week"} streak!`, body: `“${best.name}” is on a roll. A missed day is a reason to resume, not abandon.` });
    if (today.getDay() === 0) t.push({ icon: "🗓️", title: "It's Sunday: weekly review", body: "Open Plan → Weekly review. Look at your numbers, then choose three priorities for next week." });
    t.push({ icon: "🍅", title: "Try the Pomodoro technique", body: "Work for 25 minutes, then take a 5-minute break. After 4 cycles, take a longer 15–30 minute break." });
    return t;
  }
  function moodBlock(today) {
    const lo = iso(add(today, -7)), hi = iso(today), vals = Object.entries(db.moods).filter(([d]) => d > lo && d <= hi);
    const m = Object.fromEntries(vals);
    return { today: m[hi] ?? null, week: [6, 5, 4, 3, 2, 1, 0].map(i => m[iso(add(today, -i))] ?? null),
      avg: vals.length ? r1(vals.reduce((s, [, v]) => s + v, 0) / vals.length) : null };
  }
  function metricWeek(key, today) {
    return [6, 5, 4, 3, 2, 1, 0].map(i => { const d = iso(add(today, -i)); return key === "water" ? (db.water[d] || 0) : (db.metrics[d + "|" + key] || 0); });
  }
  const sumKind = (kind, pref = "", goal = undefined) => db.money.filter(m => m.kind === kind && m.day.startsWith(pref) && (goal === undefined || m.goal_id === goal)).reduce((s, m) => s + m.amount, 0);
  function finance(today) {
    const month = iso(today).slice(0, 7);
    const inc = sumKind("income"), exp = sumKind("expense"), sav = sumKind("saving");
    const mi = sumKind("income", month), me = sumKind("expense", month), ms = sumKind("saving", month);
    const cats = {};
    db.money.filter(m => m.kind === "expense" && m.day.startsWith(month)).forEach(m => { const c = m.category || "Other"; cats[c] = (cats[c] || 0) + m.amount; });
    const gname = Object.fromEntries(db.sgoals.map(g => [g.id, g.name]));
    return {
      currency: meta("currency"), categories: CATEGORIES, total: r2(inc - exp), available: r2(inc - exp - sav), savings: r2(sav),
      month: { income: r2(mi), expense: r2(me), saving: r2(ms), rate: mi ? Math.round(100 * ms / mi) : null },
      spending: Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([name, a]) => ({ name, amount: r2(a) })),
      goals: db.sgoals.map(g => ({ id: g.id, name: g.name, target: g.target, saved: r2(sumKind("saving", "", g.id)) })),
      tx: [...db.money].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : b.id - a.id)).slice(0, 100)
        .map(m => ({ id: m.id, day: m.day, kind: m.kind, amount: m.amount, note: m.note, category: m.category, goal: m.goal_id ? gname[m.goal_id] ?? null : null })),
    };
  }
  const curDone = (c, today) => {
    if (c.kind === "lesson") return !!c.done_on;
    const ws = wstart(today); return !!(c.done_on && c.done_on >= iso(ws) && c.done_on <= iso(add(ws, 6)));
  };
  const check = k => { if (k in db.checklist) db.checklist[k] = 1; };

  /* ---------- the "API" ---------- */
  const R = [];
  const route = (method, re, fn) => R.push([method, new RegExp("^" + re + "$"), fn]);

  route("GET", "/api/today", (_m, c) => {
    const today = c.today, d = iso(today), habits = habitRows(today);
    const due = habits.filter(h => h.kind === "daily" || !h.week_met || h.done_today);
    const tasks = db.tasks.filter(t => !t.done || t.done_at === d)
      .sort((a, b) => a.done - b.done || (a.due || "9999").localeCompare(b.due || "9999") || a.id - b.id)
      .map(t => ({ id: t.id, title: t.title, due: t.due, done: t.done, overdue: !!(t.due && t.due < d && !t.done) }));
    const mood = moodBlock(today), glasses = db.water[d] || 0, goal = +meta("water_goal");
    const ord = Math.floor(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / 864e5);
    return { day: d, quote: QUOTES[ord % QUOTES.length], ring: { done: due.filter(h => h.done_today).length, due: due.length },
      habits: due, tasks, mood, water: { glasses, goal }, tips: tips(today, habits, mood.week.filter(Boolean), glasses, goal), currency: meta("currency") };
  });
  route("GET", "/api/habits", (_m, c) => habitRows(c.today));
  route("POST", "/api/habits", (_m, c, b) => {
    const name = (b.name || "").trim().slice(0, 80); if (!name) bad("Name required");
    const kind = b.kind === "weekly" ? "weekly" : "daily";
    db.habits.push({ id: nid("habits"), name, pillar: PILLARS.includes(b.pillar) ? b.pillar : "intellectual", kind,
      target: kind === "weekly" ? Math.max(1, Math.min(7, parseInt(b.target) || 3)) : 7, archived: 0, created: nowIso() });
    return { ok: true };
  });
  route("POST", "/api/habits/(\\d+)/toggle", (m, c) => {
    const id = +m[1], d = iso(c.today), i = db.checkins.findIndex(x => x.habit_id === id && x.day === d);
    if (i >= 0) db.checkins.splice(i, 1); else { db.checkins.push({ habit_id: id, day: d }); check("streaks"); }
    return { ok: true };
  });
  route("DELETE", "/api/habits/(\\d+)", m => { const h = db.habits.find(x => x.id === +m[1]); if (h) h.archived = 1; return { ok: true }; });

  route("POST", "/api/tasks", (_m, _c, b) => {
    const title = (b.title || "").trim().slice(0, 140); if (!title) bad("Title required");
    db.tasks.push({ id: nid("tasks"), title, due: b.due || null, done: 0, done_at: null, created: nowIso() }); return { ok: true };
  });
  route("POST", "/api/tasks/(\\d+)/toggle", (m, c) => {
    const t = db.tasks.find(x => x.id === +m[1]); if (!t) bad("Not found");
    if (t.done) { t.done = 0; t.done_at = null; } else { t.done = 1; t.done_at = iso(c.today); } return { ok: true };
  });
  route("DELETE", "/api/tasks/(\\d+)", m => { db.tasks = db.tasks.filter(t => t.id !== +m[1]); return { ok: true }; });

  route("POST", "/api/mood", (_m, c, b) => { db.moods[iso(c.today)] = Math.max(1, Math.min(5, parseInt(b.score) || 3)); check("mood"); return { ok: true }; });
  route("POST", "/api/water", (_m, c, b) => { const d = iso(c.today); db.water[d] = Math.max(0, Math.min(30, (db.water[d] || 0) + (parseInt(b.delta) || 0))); return { ok: true }; });

  route("GET", "/api/journal", () => [...db.journal].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : b.id - a.id)).slice(0, 200).map(({ id, day, pillar, body }) => ({ id, day, pillar, body })));
  route("POST", "/api/journal", (_m, c, b) => {
    const body = (b.body || "").trim().slice(0, 5000); if (!body) bad("Write something first");
    db.journal.push({ id: nid("journal"), day: iso(c.today), pillar: PILLARS.includes(b.pillar) ? b.pillar : null, body, created: nowIso() });
    check("journal"); return { ok: true };
  });
  route("DELETE", "/api/journal/(\\d+)", m => { db.journal = db.journal.filter(j => j.id !== +m[1]); return { ok: true }; });

  route("POST", "/api/money", (_m, c, b) => {
    const amount = r2(Number(b.amount)); if (!isFinite(amount) || b.amount === null || b.amount === "") bad("Enter a valid amount");
    if (amount <= 0) bad("Amount must be above zero");
    const kind = ["income", "expense", "saving"].includes(b.kind) ? b.kind : "expense";
    const goal = kind === "saving" && b.goal_id && db.sgoals.some(g => g.id === +b.goal_id) ? +b.goal_id : null;
    db.money.push({ id: nid("money"), day: iso(c.today), kind, amount, note: (b.note || "").trim().slice(0, 80),
      category: kind === "expense" && CATEGORIES.includes(b.category) ? b.category : null, goal_id: goal });
    check("money"); return { ok: true };
  });
  route("DELETE", "/api/money/(\\d+)", m => { db.money = db.money.filter(x => x.id !== +m[1]); return { ok: true }; });

  route("GET", "/api/plan", () => ({
    checklist: CHECKLIST.map(k => ({ key: k, label: LABELS[k], done: !!db.checklist[k] })),
    goals: { ...db.goals }, settings: { currency: meta("currency"), water_goal: +meta("water_goal") } }));
  route("POST", "/api/checklist/(\\w+)", m => { if (m[1] in db.checklist) db.checklist[m[1]] = 1 - db.checklist[m[1]]; return { ok: true }; });
  route("PUT", "/api/goals/(\\w+)", (m, _c, b) => {
    if (!PILLARS.includes(m[1])) bad("Unknown pillar");
    const t = (b.text || "").trim().slice(0, 240); db.goals[m[1]] = t; if (t) check("goals"); return { ok: true };
  });
  route("PUT", "/api/settings", (_m, _c, b) => {
    if ("currency" in b) db.meta.currency = (b.currency || "₦").slice(0, 3);
    if ("water_goal" in b) db.meta.water_goal = Math.max(1, Math.min(20, parseInt(b.water_goal) || 8)); return { ok: true };
  });
  route("GET", "/api/review", (_m, c) => {
    const today = c.today, a = iso(add(today, -6)), z = iso(today), habits = habitRows(today);
    const exp = habits.reduce((s, h) => s + (h.kind === "daily" ? 7 : h.target), 0);
    const inW = d => d >= a && d <= z;
    const moods = Object.entries(db.moods).filter(([d]) => inW(d)).map(x => x[1]), waters = Object.entries(db.water).filter(([d]) => inW(d)).map(x => x[1]);
    const best = maxBy(habits, h => h.streak);
    return { from: a, to: z, consistency: consistency(habits), checkins: habits.reduce((s, h) => s + h.last7.filter(Boolean).length, 0),
      tasks_done: db.tasks.filter(t => t.done && t.done_at && inW(t.done_at)).length,
      avg_mood: moods.length ? r1(moods.reduce((s, v) => s + v, 0) / moods.length) : null,
      avg_water: waters.length ? r1(waters.reduce((s, v) => s + v, 0) / waters.length) : null,
      saved: r2(db.money.filter(m => m.kind === "saving" && inW(m.day)).reduce((s, m) => s + m.amount, 0)),
      journal: db.journal.filter(j => inW(j.day)).length,
      best: best && best.streak ? { name: best.name, streak: best.streak, kind: best.kind } : null, currency: meta("currency") };
  });

  route("GET", "/api/pillars", (_m, c) => {
    const today = c.today, habits = habitRows(today), cur = meta("currency"), wk = k => metricWeek(k, today).reduce((s, v) => s + v, 0);
    return PILLARS.map(p => {
      let stat;
      if (p === "financial") stat = `Saved ${cur}${Math.round(finance(today).month.saving).toLocaleString("en-US")} this month`;
      else if (p === "intellectual") stat = `${wk("study").toFixed(0)} min studied this week`;
      else if (p === "physical") { const l = metricWeek("sleep", today).filter(Boolean); stat = l.length ? `Sleep avg ${(l.reduce((a, b) => a + b, 0) / l.length).toFixed(1)}h` : `Exercise ${wk("exercise").toFixed(0)} min this week`; }
      else if (p === "spiritual") stat = `${wk("quiet").toFixed(0)} min of quiet time this week`;
      else if (p === "social") stat = `${wk("talks").toFixed(0)} conversations this week`;
      else { const a = moodBlock(today).avg; stat = a ? `Mood average ${a}/5` : "Log your mood to begin"; }
      const hp = habits.filter(h => h.pillar === p);
      return { pillar: p, score: consistency(hp), habits: hp.length, stat };
    });
  });
  route("GET", "/api/pillar/(\\w+)", (m, c) => {
    const p = m[1]; if (!PILLARS.includes(p)) bad("Unknown pillar");
    const today = c.today, habits = habitRows(today).filter(h => h.pillar === p);
    const tiles = (METRICS[p] || []).map(([key, label, unit, step, g]) => {
      const week = metricWeek(key, today);
      return { key, label, unit, step, goal: key === "water" ? +meta("water_goal") : g, today: week[6], week, total: r1(week.reduce((a, b) => a + b, 0)) };
    });
    const out = { pillar: p, goal: db.goals[p] || "", score: consistency(habits), habits,
      activity: [0, 1, 2, 3, 4, 5, 6].map(i => habits.reduce((s, h) => s + (h.last7[i] ? 1 : 0), 0)), metrics: tiles,
      curriculum: db.curriculum.filter(x => x.pillar === p).sort((a, b) => (a.kind < b.kind ? 1 : a.kind > b.kind ? -1 : a.ord - b.ord || a.id - b.id))
        .map(x => ({ id: x.id, kind: x.kind, label: x.label, done: curDone(x, today) })),
      journal: db.journal.filter(j => j.pillar === p).sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : b.id - a.id)).slice(0, 3).map(j => ({ id: j.id, day: j.day, body: j.body })) };
    if (p === "financial") out.finance = finance(today);
    if (p === "intellectual") out.subjects = db.subjects.map(s => ({ id: s.id, name: s.name, resource: s.resource, progress: s.progress, stage: s.stage }));
    if (p === "emotional") out.mood = moodBlock(today);
    return out;
  });
  route("POST", "/api/metric", (_m, c, b) => {
    const key = b.key, ok = Object.values(METRICS).flat().some(x => x[0] === key); if (!ok) bad("Unknown metric");
    const delta = Number(b.delta ?? 1), d = iso(c.today);
    if (key === "water") db.water[d] = Math.max(0, Math.min(30, (db.water[d] || 0) + Math.trunc(delta)));
    else { const k = d + "|" + key; db.metrics[k] = Math.max(0, Math.min(1440, (db.metrics[k] || 0) + delta)); }
    return { ok: true };
  });
  route("POST", "/api/curriculum/(\\d+)/toggle", (m, c) => {
    const x = db.curriculum.find(i => i.id === +m[1]); if (!x) bad("Not found");
    x.done_on = curDone(x, c.today) ? null : iso(c.today); return { ok: true };
  });
  route("POST", "/api/subjects", (_m, _c, b) => {
    const name = (b.name || "").trim().slice(0, 60); if (!name) bad("Name required");
    db.subjects.push({ id: nid("subj"), name, resource: (b.resource || "").trim().slice(0, 80), progress: 0, stage: b.stage === "next" ? "next" : "now" }); return { ok: true };
  });
  route("PUT", "/api/subjects/(\\d+)", (m, _c, b) => {
    const s = db.subjects.find(x => x.id === +m[1]); if (!s) return { ok: true };
    if ("progress" in b) s.progress = Math.max(0, Math.min(100, parseInt(b.progress) || 0));
    if (b.stage === "now" || b.stage === "next") s.stage = b.stage; return { ok: true };
  });
  route("DELETE", "/api/subjects/(\\d+)", m => { db.subjects = db.subjects.filter(s => s.id !== +m[1]); return { ok: true }; });
  route("POST", "/api/sgoals", (_m, _c, b) => {
    const name = (b.name || "").trim().slice(0, 60), target = Number(b.target);
    if (!isFinite(target) || b.target === null || b.target === "") bad("Enter a target amount");
    if (!name || target <= 0) bad("Name and a target above zero are required");
    db.sgoals.push({ id: nid("sgoals"), name, target, created: nowIso() }); return { ok: true };
  });
  route("DELETE", "/api/sgoals/(\\d+)", m => {
    db.money.forEach(x => { if (x.goal_id === +m[1]) x.goal_id = null; }); db.sgoals = db.sgoals.filter(g => g.id !== +m[1]); return { ok: true };
  });

  const LABELS = { install: "Install LifePilot to your home screen", habits: "Review your starter habits and adjust them",
    goals: "Write your six pillar goals", money: "Log your first financial entry", study: "Add your study and programming habits",
    streaks: "Check your first habit and start a streak", mood: "Log your first mood check-in", journal: "Write your first journal entry",
    review: "Do your first Sunday weekly review", priorities: "Write down January's first three priorities" };

  async function call(path, method = "GET", body = {}) {
    await ready;
    const [p, qs] = path.split("?"), q = Object.fromEntries(new URLSearchParams(qs || ""));
    for (const [mth, re, fn] of R) {
      const m = mth === method && re.exec(p);
      if (m) {
        const out = fn(m, { today: parse(body.day || q.day) }, body);
        if (method !== "GET") await save();
        return JSON.parse(JSON.stringify(out));
      }
    }
    throw new Error("Not found");
  }
  /* backup / restore: backups are the same encrypted record, so they need your passcode too */
  const exportData = async () => { await ready; await queue; return JSON.stringify(rec); };
  const inspect = text => {
    let r; try { r = JSON.parse(text); } catch (e) { throw new Error("That file isn't a LifePilot backup"); }
    if (r && r.enc && r.data) return { enc: true };
    if (r && Array.isArray(r.habits) && r.meta && r.seq) return { enc: false };
    throw new Error("That file isn't a LifePilot backup");
  };
  async function importData(text, pass) {
    if (!key) throw new Error("Unlock the app first");
    const r = JSON.parse(text); let obj = r;
    if (inspect(text).enc) {
      try { obj = await unseal(await derive(pass || "", unb64(r.salt), r.iter || ITER), r); } catch (e) { throw new Error("Wrong passcode for this backup"); }
    }
    if (!obj || !Array.isArray(obj.habits) || !obj.seq) throw new Error("That file isn't a LifePilot backup");
    db = obj; await save();
  }
  return { init, setup, unlock, lock, changePass, call, exportData, importData, inspect, get ready() { return ready; }, get locked() { return !key; } };
})();
