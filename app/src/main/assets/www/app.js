/* LifePilot front end: a single-page, offline-capable mobile app talking to the Python API. */
"use strict";

const PILLARS = {
  financial: "#1fd1a1", intellectual: "#60a5fa", physical: "#fb923c",
  spiritual: "#a78bfa", social: "#f472b6", emotional: "#fb7185",
};
const MOODS = ["😞", "😕", "😐", "🙂", "😄"];
const ICONS = {
  today: '<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  habits: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
  journal: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M9 9h6M9 13h4"/>',
  pillars: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  money: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M16 15h2"/>',
  plan: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
};
const TABS = [["today", "Today"], ["pillars", "Pillars"], ["habits", "Habits"], ["journal", "Journal"], ["plan", "Plan"]];
const CHECK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
const PROMPTS = [
  "What went well today?", "What did I learn today?", "What drained me, and why?",
  "Did I communicate effectively?", "Was I consistent with movement and sleep?",
  "Did I handle a difficult moment well?", "What am I grateful for?",
];

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const p2 = n => String(n).padStart(2, "0");
const localDay = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const fmtDay = s => new Date(s + "T12:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
const fmtMoney = (n, cur) => cur + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

const state = { pillar: null, tab: "today", tip: 0, jp: null, day: localDay(), deferred: null };
const view = $("#view");

async function api(path, method = "GET", body) {
  return Store.call(path, method, { day: localDay(), ...(body || {}) });
}

let toastT;
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("on");
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 2200);
}
function openSheet(html) { $("#sheet").innerHTML = html; $("#sheet").classList.add("on"); $("#scrim").classList.add("on"); }
function closeSheet() { $("#sheet").classList.remove("on"); $("#scrim").classList.remove("on"); }
$("#scrim").addEventListener("click", closeSheet);

/* ---------- shared pieces ---------- */
const chk = (on, color, act, id) =>
  `<button class="chk ${on ? "on" : ""}" style="--c:${color}" data-act="${act}" data-id="${id}" aria-label="toggle">${CHECK}</button>`;

function spark(vals) {
  const W = 280, H = 70, xs = vals.map((_, i) => 14 + i * ((W - 28) / 6));
  const y = v => H - 12 - ((v - 1) / 4) * (H - 26);
  let line = "", dots = "", seg = [];
  vals.forEach((v, i) => {
    if (v) { seg.push(`${xs[i]},${y(v)}`); dots += `<circle cx="${xs[i]}" cy="${y(v)}" r="4" fill="#7c5cff"/>`; }
    else { if (seg.length > 1) line += `<polyline points="${seg.join(" ")}" fill="none" stroke="#7c5cff" stroke-width="2.5" stroke-linejoin="round"/>`; seg = []; }
  });
  if (seg.length > 1) line += `<polyline points="${seg.join(" ")}" fill="none" stroke="#7c5cff" stroke-width="2.5" stroke-linejoin="round"/>`;
  const now = new Date(), labels = vals.map((_, i) => {
    const d = new Date(now); d.setDate(now.getDate() - (6 - i));
    return `<text x="${xs[i]}" y="${H}" text-anchor="middle" font-size="9" fill="#8b93b8">${"SMTWTFS"[d.getDay()]}</text>`;
  }).join("");
  return `<svg class="spark" viewBox="0 0 ${W} ${H}">${line}${dots}${labels}</svg>`;
}

/* ---------- TODAY ---------- */
async function renderToday() {
  const d = await api("/api/today");
  const hr = new Date().getHours();
  const greet = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening";
  const pct = d.ring.due ? Math.round(100 * d.ring.done / d.ring.due) : 0;
  const tip = d.tips[state.tip % d.tips.length];
  return `<div class="view">
    <h1>${greet} 👋</h1><p class="sub">Build. Learn. Discipline. Grow.</p>
    <div class="card quote">“${esc(d.quote)}”<small>Daily quote</small></div>

    <div class="card row">
      <div class="ring" style="--p:${pct}"><i>${pct}%</i></div>
      <div class="grow"><h3>Today's progress</h3>
        <div class="meta">${d.ring.done} of ${d.ring.due} habits done</div>
        <div class="bar" style="margin-top:8px"><b style="width:${pct}%"></b></div></div>
    </div>

    <h2>Tasks</h2>
    <div class="card">
      ${d.tasks.length ? d.tasks.map(t => `<div class="item ${t.done ? "done" : ""}">
        ${chk(t.done, "var(--ok)", "toggleTask", t.id)}
        <div class="grow"><div class="t">${esc(t.title)}</div>${t.overdue ? '<div class="meta neg">Overdue</div>' : t.due ? `<div class="meta">${fmtDay(t.due)}</div>` : ""}</div>
        <button class="icon-btn" data-act="delTask" data-id="${t.id}" aria-label="delete">✕</button></div>`).join("")
        : '<div class="empty">Nothing on your list. Add your first task.</div>'}
      <div class="add"><input id="taskInput" placeholder="Add a task…" maxlength="140" enterkeyhint="done">
        <button class="btn" data-act="addTask">Add</button></div>
    </div>

    <h2>Habits today</h2>
    <div class="card">${d.habits.length ? d.habits.map(h => habitRow(h, false)).join("") : '<div class="empty">No habits yet. Add some in the Habits tab.</div>'}</div>

    <h2>Hydration</h2>
    <div class="card">
      <div class="row"><div class="grow"><b>${d.water.glasses}</b> <span class="meta">of ${d.water.goal} glasses</span></div>
        <button class="btn ghost" data-act="water" data-d="-1">−</button><button class="btn" data-act="water" data-d="1">+ Glass</button></div>
      <div class="glasses">${Array.from({ length: Math.max(d.water.goal, d.water.glasses) }, (_, i) => `<div class="glass ${i < d.water.glasses ? "on" : ""}"></div>`).join("")}</div>
    </div>

    <h2>Mood</h2>
    <div class="card"><h3>How are you feeling today?</h3>
      <div class="moods">${MOODS.map((m, i) => `<button class="${d.mood.today === i + 1 ? "on" : ""}" data-act="mood" data-s="${i + 1}" aria-label="mood ${i + 1}">${m}</button>`).join("")}</div>
      ${spark(d.mood.week)}
      <div class="meta">${d.mood.avg ? `Weekly average ${d.mood.avg}/5` : "Log your mood to see your trend."}</div></div>

    <h2>Smart tips</h2>
    <div class="card"><div class="tip"><div class="ic">${tip.icon}</div><div><b>${esc(tip.title)}</b><span class="meta" style="font-size:14px">${esc(tip.body)}</span></div></div>
      <div class="row" style="justify-content:space-between;margin-top:8px">
        <button class="icon-btn" data-act="tip" data-d="-1">‹</button>
        <div class="dots">${d.tips.map((_, i) => `<i class="${i === state.tip % d.tips.length ? "on" : ""}"></i>`).join("")}</div>
        <button class="icon-btn" data-act="tip" data-d="1">›</button></div></div>
  </div>`;
}

function habitRow(h, full) {
  const c = PILLARS[h.pillar] || "#7c5cff";
  const wk = h.kind === "weekly" ? `${h.week_count}/${h.target} this week` : "Daily";
  return `<div class="item ${h.done_today ? "done" : ""}">
    ${chk(h.done_today, c, "toggleHabit", h.id)}
    <div class="grow" ${full ? `data-act="habitInfo" data-id="${h.id}"` : ""}>
      <div class="t">${esc(h.name)}</div>
      <div class="meta"><span class="dot" style="--c:${c}"></span>${h.pillar} · ${wk}</div>
      ${full ? `<div class="strip" style="--c:${c}">${h.last7.map(x => `<i class="${x ? "on" : ""}"></i>`).join("")}</div>` : ""}
    </div>
    <div class="streak ${h.streak ? "" : "zero"}">${h.streak ? "🔥 " + h.streak + (h.kind === "daily" ? "d" : "w") : "–"}</div></div>`;
}

/* ---------- HABITS ---------- */
async function renderHabits() {
  const hs = await api("/api/habits");
  const best = hs.reduce((a, h) => (h.streak > (a?.streak || 0) ? h : a), null);
  const groups = Object.keys(PILLARS).map(p => {
    const items = hs.filter(h => h.pillar === p);
    return items.length ? `<div class="pillar-title" style="--c:${PILLARS[p]}">● ${p}</div><div class="card">${items.map(h => habitRow(h, true)).join("")}</div>` : "";
  }).join("");
  return `<div class="view"><h1>Habits & streaks</h1>
    <p class="sub">${best ? `Longest active streak: <b>${esc(best.name)}</b> (${best.streak} ${best.kind === "daily" ? "day" : "week"}${best.streak === 1 ? "" : "s"})` : "Check a habit to start your first streak."}</p>
    ${groups || '<div class="empty">No habits yet. Tap + to add one.</div>'}
    <div class="card meta">Only tick a habit when you actually did it. A missed day is a reason to resume, not to abandon the system. Tap a habit for details.</div>
  </div><button class="fab" data-act="addHabit" aria-label="add habit">+</button>`;
}

const form = { pillar: "intellectual", kind: "daily" };
function addHabitSheet() {
  Object.assign(form, { pillar: "intellectual", kind: "daily" });
  openSheet(`<h3>New habit</h3>
    <label>Name</label><input id="hName" maxlength="80" placeholder="e.g. Read 10 pages">
    <label>Pillar</label><div class="chips" id="hPillars">${Object.entries(PILLARS).map(([p, c]) =>
      `<button class="chip ${p === form.pillar ? "on" : ""}" style="--c:${c}" data-act="fPillar" data-v="${p}">${p}</button>`).join("")}</div>
    <label>How often?</label><div class="seg" id="hKind"><button class="on" data-act="fKind" data-v="daily">Every day</button><button data-act="fKind" data-v="weekly">Times per week</button></div>
    <div id="hTargetWrap" style="display:none"><label>Times per week</label>
      <select id="hTarget">${[1, 2, 3, 4, 5, 6].map(n => `<option ${n === 3 ? "selected" : ""}>${n}</option>`).join("")}</select></div>
    <button class="btn block" style="margin-top:18px" data-act="saveHabit">Add habit</button>`);
}

/* ---------- JOURNAL ---------- */
async function renderJournal() {
  const rows = await api("/api/journal");
  const prompt = PROMPTS[new Date().getDate() % PROMPTS.length];
  let last = "";
  const list = rows.map(r => {
    const head = r.day !== last ? `<h2>${fmtDay(r.day)}</h2>` : ""; last = r.day;
    const c = PILLARS[r.pillar];
    return `${head}<div class="card entry"><div class="row"><div class="grow meta">${c ? `<span class="dot" style="--c:${c}"></span>${r.pillar}` : "General"}</div>
      <button class="icon-btn" data-act="delJournal" data-id="${r.id}" aria-label="delete">✕</button></div><p>${esc(r.body)}</p></div>`;
  }).join("");
  return `<div class="view"><h1>Journal</h1><p class="sub">Reflection turns experience into growth.</p>
    <div class="card"><div class="chips" id="jPillars"><button class="chip ${state.jp ? "" : "on"}" data-act="jPillar" data-v="">General</button>
      ${Object.entries(PILLARS).map(([p, c]) => `<button class="chip ${state.jp === p ? "on" : ""}" style="--c:${c}" data-act="jPillar" data-v="${p}">${p}</button>`).join("")}</div>
      <textarea id="jBody" maxlength="5000" placeholder="${esc(prompt)}"></textarea>
      <button class="btn block" style="margin-top:10px" data-act="saveJournal">Save entry</button></div>
    ${list || '<div class="empty">Your entries will appear here.</div>'}</div>`;
}

/* ---------- PLAN ---------- */
const ROADMAP = [
  ["Q1 · Jan–Mar", "Foundation", "#34d399", ["Set up and personalise your habits", "Establish daily and weekly streaks", "Start recording savings and expenses", "Strengthen maths and university foundations", "Build consistent JavaScript practice", "Establish prayer, reflection and exercise routines"]],
  ["Q2 · Apr–Jun", "Development", "#60a5fa", ["Improve academic understanding", "Complete meaningful JavaScript modules", "Practise small programming exercises on your phone", "Study budgeting, banking and compound interest", "Improve communication and emotional awareness", "Review your first three months of savings"]],
  ["Q3 · Jul–Sep", "Acceleration", "#a78bfa", ["Build and deploy a real project", "Raise your savings consistency", "Deepen a skill you've been avoiding", "Strengthen two or three key relationships", "Mid-year review: adjust your habits"]],
  ["Q4 · Oct–Dec", "Consolidation", "#fbbf24", ["Evaluate university performance", "Review your programming progress", "Calculate total savings", "Review your longest and most consistent streaks", "Identify remaining weaknesses", "Prepare your 2028 development plan"]],
];
const WEEK1 = ["Install LifePilot and review your starter habits", "Write your six pillar goals", "Set up your financial records", "Configure your study and programming habits", "Set your physical and spiritual routines", "Do a trial run of your streaks", "Do your first weekly review and pick three priorities"];
const RULES = ["Only mark a habit complete when you actually did it.", "Set weekly habits to their real weekly frequency.", "Don't create a streak for every tiny action.", "A missed day is a reason to resume, not abandon.", "Review your streaks every Sunday.", "Measure monthly consistency, not just your longest streak."];

async function renderPlan() {
  const [p, r] = await Promise.all([api("/api/plan"), api("/api/review")]);
  const done = p.checklist.filter(c => c.done).length, cur = r.currency;
  if (window.Android || window.matchMedia("(display-mode: standalone)").matches) {
    const inst = p.checklist.find(c => c.key === "install");
    if (inst && !inst.done) { await api("/api/checklist/install", "POST"); inst.done = true; }
  }
  return `<div class="view"><h1>Your 2027 plan</h1><p class="sub">Your life operating system, one week at a time.</p>
    ${state.deferred ? '<button class="btn block" data-act="install" style="margin-bottom:12px">⬇ Install LifePilot as an app</button>' : ""}
    <div class="card"><div class="row"><h3 class="grow">Setup progress</h3><b>${Math.round(100 * done / p.checklist.length)}%</b></div>
      <div class="bar" style="margin-bottom:6px"><b style="width:${100 * done / p.checklist.length}%"></b></div><div class="meta">${done} of ${p.checklist.length} completed</div>
      ${p.checklist.map(c => `<div class="item ${c.done ? "done" : ""}">${chk(c.done, "var(--accent)", "toggleCheck", c.key)}<div class="t grow">${esc(c.label)}</div></div>`).join("")}</div>

    <h2>Weekly review · last 7 days</h2>
    <div class="grid">
      <div class="stat"><span>Consistency</span><b>${r.consistency}%</b></div>
      <div class="stat"><span>Check-ins</span><b>${r.checkins}</b></div>
      <div class="stat"><span>Tasks done</span><b>${r.tasks_done}</b></div>
      <div class="stat"><span>Avg mood</span><b>${r.avg_mood ?? "–"}</b></div>
      <div class="stat"><span>Avg water</span><b>${r.avg_water ?? "–"}</b></div>
      <div class="stat"><span>Saved</span><b>${fmtMoney(r.saved, cur)}</b></div></div>
    <div class="card" style="margin-top:10px"><div class="meta">${r.best ? `Best streak: <b>${esc(r.best.name)}</b> (${r.best.streak}${r.best.kind === "daily" ? "d" : "w"}) · ` : ""}${r.journal} journal entr${r.journal === 1 ? "y" : "ies"}</div>
      <div style="margin-top:8px">Then ask: <i class="meta">Was I consistent with movement and sleep? Did I communicate well? Which habits are becoming part of my lifestyle?</i> Choose three priorities for next week.</div></div>

    <h2>Six pillars</h2>
    ${Object.entries(PILLARS).map(([k, c]) => `<div class="card" data-act="openPillar" data-p="${k}" style="border-left:4px solid ${c}">
      <div class="pillar-title" style="--c:${c};margin:0 0 4px">${k}</div><div>${esc(p.goals[k]) || '<span class="meta">Tap to set a goal</span>'}</div></div>`).join("")}

    <h2>2027 roadmap</h2><div class="card timeline">${ROADMAP.map(([q, n, c, it]) => `<div class="q" style="--c:${c}"><small class="meta">${q}</small><b>${n}</b><ul>${it.map(i => `<li>${esc(i)}</li>`).join("")}</ul></div>`).join("")}</div>

    <h2>Your first seven days</h2><div class="card">${WEEK1.map((t, i) => `<div class="item"><b style="color:var(--accent);width:44px">Day ${i + 1}</b><div class="t grow">${esc(t)}</div></div>`).join("")}</div>

    <h2>Rules for your streaks</h2><div class="card">${RULES.map((t, i) => `<div class="item"><b style="color:var(--accent);width:20px">${i + 1}</b><div class="t grow">${esc(t)}</div></div>`).join("")}
      <div class="meta" style="margin-top:8px">A 100-day streak is not necessarily better than 80 days of meaningful, sustainable work.</div></div>

    <h2>Settings</h2><div class="card">
      <label class="meta">Currency symbol</label><input id="sCur" maxlength="3" value="${esc(p.settings.currency)}">
      <label class="meta" style="display:block;margin-top:10px">Daily water goal (glasses)</label><input id="sWater" inputmode="numeric" value="${p.settings.water_goal}">
      <button class="btn ghost block" style="margin-top:12px" data-act="saveSettings">Save settings</button></div>

    <h2>Security</h2><div class="card"><div class="meta" style="margin-bottom:10px">🔒 Your data is encrypted on this phone with your passcode. If you forget it, it can't be recovered, so keep a backup.</div>
      <label class="meta">Auto-lock after leaving the app</label>
      <select id="sLock">${[[0, "Immediately"], [30, "30 seconds"], [300, "5 minutes"], [1800, "30 minutes"]].map(([v, l]) => `<option value="${v}" ${v === autolock() ? "selected" : ""}>${l}</option>`).join("")}</select>
      <button class="btn ghost block" style="margin-top:12px" data-act="lockNow">🔒 Lock now</button>
      <button class="btn ghost block" style="margin-top:10px" data-act="changePass">Change passcode</button></div>

    <h2>Your data</h2><div class="card"><div class="meta" style="margin-bottom:10px">Everything stays on this phone and works offline. Backups are encrypted with your passcode. Export one now and then, and before changing phones.</div>
      <button class="btn ghost block" data-act="backup">⬆ Export backup</button>
      <button class="btn ghost block" style="margin-top:10px" data-act="restore">⬇ Restore from backup</button>
      <input type="file" id="restoreFile" accept=".json,application/json" hidden></div>
  </div>`;
}

/* ---------- router ---------- */
const RENDER = { today: renderToday, habits: renderHabits, journal: renderJournal, pillars: renderPillarsTab, plan: renderPlan };

function drawTabs() {
  $("#tabs").innerHTML = TABS.map(([k, l]) => `<button class="${k === state.tab ? "on" : ""}" data-act="tab" data-v="${k}" aria-label="${l}">
    <svg viewBox="0 0 24 24">${ICONS[k]}</svg>${l}</button>`).join("");
}
async function show(tab, keepScroll) {
  if (tab) state.tab = tab;
  const y = keepScroll ? view.scrollTop : 0;
  drawTabs();
  $("#dateLabel").textContent = new Date().toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  try { view.innerHTML = await RENDER[state.tab](); }
  catch (e) { console.error(e); view.innerHTML = `<div class="view"><div class="card empty">Something went wrong loading this screen.<br><br><button class="btn" data-act="retry">Try again</button></div></div>`; }
  view.scrollTop = y;
}
const refresh = () => show(null, true);

/* ---------- actions ---------- */
const val = id => $("#" + id)?.value ?? "";
const ACTIONS = {
  tab: el => { state.pillar = null; show(el.dataset.v); },
  retry: () => show(),
  toggleHabit: async el => { await api(`/api/habits/${el.dataset.id}/toggle`, "POST"); refresh(); },
  toggleTask: async el => { await api(`/api/tasks/${el.dataset.id}/toggle`, "POST"); refresh(); },
  delTask: async el => { await api(`/api/tasks/${el.dataset.id}`, "DELETE"); refresh(); },
  addTask: async () => {
    const t = val("taskInput").trim(); if (!t) return toast("Type a task first");
    await api("/api/tasks", "POST", { title: t }); refresh();
  },
  water: async el => { await api("/api/water", "POST", { delta: +el.dataset.d }); refresh(); },
  mood: async el => { await api("/api/mood", "POST", { score: +el.dataset.s }); refresh(); },
  tip: el => { state.tip = Math.max(0, state.tip + +el.dataset.d); refresh(); },
  addHabit: addHabitSheet,
  fPillar: el => { form.pillar = el.dataset.v; document.querySelectorAll("#hPillars .chip").forEach(b => b.classList.toggle("on", b === el)); },
  fKind: el => {
    form.kind = el.dataset.v; document.querySelectorAll("#hKind button").forEach(b => b.classList.toggle("on", b === el));
    $("#hTargetWrap").style.display = form.kind === "weekly" ? "block" : "none";
  },
  saveHabit: async () => {
    const name = val("hName").trim(); if (!name) return toast("Give your habit a name");
    await api("/api/habits", "POST", { name, pillar: form.pillar, kind: form.kind, target: +val("hTarget") || 3 });
    closeSheet(); toast("Habit added"); refresh();
  },
  habitInfo: async el => {
    const h = (await api("/api/habits")).find(x => x.id == el.dataset.id); if (!h) return;
    openSheet(`<h3>${esc(h.name)}</h3><p class="meta">${h.pillar} · ${h.kind === "daily" ? "every day" : h.target + "× per week"}</p>
      <div class="grid"><div class="stat"><span>Current streak</span><b>🔥 ${h.streak}${h.kind === "daily" ? " days" : " wks"}</b></div>
      <div class="stat"><span>Total check-ins</span><b>${h.total}</b></div></div>
      <button class="btn danger block" style="margin-top:16px" data-act="delHabit" data-id="${h.id}">Remove habit</button>`);
  },
  delHabit: async el => {
    if (!confirm("Remove this habit? Your history is kept.")) return;
    await api(`/api/habits/${el.dataset.id}`, "DELETE"); closeSheet(); refresh();
  },
  jPillar: el => { state.jp = el.dataset.v || null; document.querySelectorAll("#jPillars .chip").forEach(b => b.classList.toggle("on", b === el)); },
  saveJournal: async () => {
    const body = val("jBody").trim(); if (!body) return toast("Write something first");
    await api("/api/journal", "POST", { body, pillar: state.jp }); toast("Saved"); refresh();
  },
  delJournal: async el => { if (confirm("Delete this entry?")) { await api(`/api/journal/${el.dataset.id}`, "DELETE"); refresh(); } },
  toggleCheck: async el => { await api(`/api/checklist/${el.dataset.id}`, "POST"); refresh(); },
  editGoal: async el => {
    const k = el.dataset.p, g = (await api("/api/plan")).goals[k] || "";
    openSheet(`<h3 style="text-transform:capitalize">${k} goal</h3><label>What do you want to achieve?</label>
      <textarea id="gText" maxlength="240">${esc(g)}</textarea>
      <button class="btn block" style="margin-top:14px" data-act="saveGoal" data-p="${k}">Save</button>`);
  },
  saveGoal: async el => { await api(`/api/goals/${el.dataset.p}`, "PUT", { text: val("gText") }); closeSheet(); refresh(); },
  saveSettings: async () => {
    await api("/api/settings", "PUT", { currency: val("sCur"), water_goal: +val("sWater") || 8 }); toast("Settings saved"); refresh();
  },
  install: async () => { state.deferred.prompt(); await state.deferred.userChoice; state.deferred = null; refresh(); },
};
Object.assign(ACTIONS, PILLAR_ACTIONS);
document.addEventListener("click", async e => {
  const el = e.target.closest("[data-act]"); if (!el) return;
  try { await ACTIONS[el.dataset.act]?.(el, e); } catch (err) { toast(err.message || "Error"); }
});
document.addEventListener("keydown", e => {
  if (e.key === "Enter" && e.target.id === "taskInput") ACTIONS.addTask();
});

/* ---------- PWA plumbing ---------- */
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); state.deferred = e; if (state.tab === "plan") refresh(); });
/* auto-lock + Android back button, called by the native shell (and by the page-visibility event in a browser) */
let hiddenAt = 0, skipUntil = 0;
const autolock = () => { try { const v = localStorage.getItem("lp_autolock"); return v === null ? 30 : +v; } catch (e) { return 30; } };
window.lpSkip = () => { skipUntil = Date.now() + 120000; };      // don't lock while a file picker or save dialog is open
window.lpHide = () => { if (!hiddenAt) hiddenAt = Date.now(); };
window.lpShow = () => {
  if (!hiddenAt) return;
  const away = (Date.now() - hiddenAt) / 1000; hiddenAt = 0;
  if (Date.now() < skipUntil || Lock.isLocked) return;
  if (away >= autolock()) Lock.lockNow();
  else if (localDay() !== state.day) { state.day = localDay(); show(); }
};
window.lpBack = () => {
  if ($("#sheet").classList.contains("on")) { closeSheet(); return true; }
  if (Lock.isLocked) return false;
  if (state.tab === "pillars" && state.pillar) { state.pillar = null; show("pillars"); return true; }
  if (state.tab !== "today") { state.pillar = null; show("today"); return true; }
  return false;
};
document.addEventListener("visibilitychange", () => (document.hidden ? window.lpHide() : window.lpShow()));
if ("serviceWorker" in navigator && location.hostname !== "appassets.androidplatform.net") navigator.serviceWorker.register("sw.js").catch(() => {});
Lock.start().then(() => show("today"));
