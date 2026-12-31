/* Pillar dashboards: one dashboard per life area (finance, learning, body, faith, people, mind). */
"use strict";

const PMETA = {
  financial: ["💰", "Money & saving"], intellectual: ["📚", "Learning & skills"], physical: ["💪", "Body & health"],
  spiritual: ["🙏", "Faith & values"], social: ["🤝", "People & communication"], emotional: ["💜", "Mind & emotions"],
};
const hidden = () => { try { return localStorage.getItem("lp_hide") === "1"; } catch (e) { return false; } };
const mk = (n, cur) => (hidden() ? cur + "••••" : fmtMoney(n, cur));
const cap = s => s[0].toUpperCase() + s.slice(1);
const mform = { kind: "expense", cat: "Food" };
let FIN = null; // last finance payload (for goal pickers)

/* ---------- Pillars tab: overview grid ---------- */
async function renderPillarsTab() {
  if (state.pillar) return renderPillar(state.pillar);
  const rows = await api("/api/pillars");
  return `<div class="view"><h1>Your pillars</h1><p class="sub">Tap a pillar to open its dashboard.</p>
    <div class="ptiles">${rows.map(r => `<button class="ptile" style="--c:${PILLARS[r.pillar]}" data-act="openPillar" data-p="${r.pillar}">
      <span class="em">${PMETA[r.pillar][0]}</span><b>${r.pillar}</b><span class="meta">${esc(r.stat)}</span>
      <div class="pbar" style="--c:${PILLARS[r.pillar]}"><b style="width:${r.score}%"></b></div>
      <span class="pct">${r.score}% this week</span></button>`).join("")}</div></div>`;
}

/* ---------- one pillar ---------- */
async function renderPillar(p) {
  const d = await api("/api/pillar/" + p), c = PILLARS[p];
  const lessons = d.curriculum.filter(x => x.kind === "lesson"), weekly = d.curriculum.filter(x => x.kind === "weekly");
  FIN = d.finance || null;
  const cur = (list, title, sub) => list.length ? `<h2>${title}</h2><div class="card">
      <div class="meta">${sub(list.filter(x => x.done).length, list.length)}</div>
      <div class="pbar" style="--c:${c};margin-bottom:4px"><b style="width:${100 * list.filter(x => x.done).length / list.length}%"></b></div>
      ${list.map((x, i) => `<div class="item ${x.done ? "done" : ""}">${chk(x.done, c, "curToggle", x.id)}<div class="t grow">${x.kind === "lesson" ? `<span class="meta">${i + 1}.</span> ` : ""}${esc(x.label)}</div></div>`).join("")}</div>` : "";
  const maxA = Math.max(1, ...d.activity), now = new Date();
  const hero = `<div class="hero" style="--c:${c}" data-act="editGoal" data-p="${p}">
      <div class="grow"><div class="meta">${PMETA[p][0]} ${PMETA[p][1]}</div><div style="margin-top:4px">${esc(d.goal) || "Tap to set a goal"}</div><small>Tap to edit goal</small></div>
      <div class="ring" style="--p:${d.score}"><i>${d.score}%</i></div></div>`;

  return `<div class="view" style="--c:${c}">
    <div class="back"><button class="icon-btn" data-act="closePillar" aria-label="back">‹</button><h1>${p}</h1></div>
    ${p === "financial" ? financeTop(d.finance) : ""}
    ${hero}
    ${d.metrics.length ? `<div class="tiles">${d.metrics.map(m => metricTile(m, c)).join("")}</div>` : ""}
    ${p === "emotional" ? moodCard(d.mood) : ""}
    ${p === "financial" ? financeBottom(d.finance) : ""}
    ${p === "intellectual" ? subjectsCard(d.subjects, c) : ""}

    <h2>Habits</h2><div class="card">${d.habits.length ? d.habits.map(h => habitRow(h, false)).join("") : '<div class="empty">No habits in this pillar yet. Add one from the Habits tab.</div>'}
      <div class="act" style="--c:${c}">${d.activity.map((n, i) => { const dt = new Date(now); dt.setDate(now.getDate() - (6 - i)); return `<div><i style="height:${Math.round(44 * n / maxA)}px"></i>${"SMTWTFS"[dt.getDay()]}</div>`; }).join("")}</div>
      <div class="meta" style="text-align:center">Habit check-ins, last 7 days</div></div>

    ${cur(weekly, "This week's challenges", (a, b) => `${a} of ${b} done · resets every Monday`)}
    ${cur(lessons, "Learning path", (a, b) => `${a} of ${b} lessons completed. Take them in order.`)}

    <h2>Reflections</h2><div class="card">
      ${d.journal.map(j => `<div class="entry"><div class="meta">${fmtDay(j.day)}</div><p>${esc(j.body)}</p></div>`).join("") || '<div class="empty">No reflections for this pillar yet.</div>'}
      <button class="btn ghost block" data-act="pJournal" data-p="${p}">✍️ Write a reflection</button></div>
  </div>`;
}

function metricTile(m, c) {
  const mx = Math.max(m.goal, ...m.week, 1), pct = Math.min(100, 100 * m.today / m.goal);
  const unit = m.unit ? ` <small>${m.unit}</small>` : "";
  return `<div class="tile" style="--c:${c}"><div class="meta">${m.label}</div>
    <div class="v">${m.today}${unit}</div><div class="meta">Goal ${m.goal}${m.unit ? " " + m.unit : ""} · ${m.total} this week</div>
    <div class="mini">${m.week.map(v => `<i class="${v >= m.goal ? "on" : ""}" style="height:${Math.max(12, 100 * v / mx)}%"></i>`).join("")}</div>
    <div class="pbar"><b style="width:${pct}%"></b></div>
    <div class="ctl"><button data-act="metric" data-k="${m.key}" data-d="${-m.step}" aria-label="less">−</button>
      <button class="p" data-act="metric" data-k="${m.key}" data-d="${m.step}">+ ${m.step}</button></div></div>`;
}

function moodCard(m) {
  return `<div class="card"><h3>How are you feeling today?</h3>
    <div class="moods">${MOODS.map((e, i) => `<button class="${m.today === i + 1 ? "on" : ""}" data-act="mood" data-s="${i + 1}" aria-label="mood ${i + 1}">${e}</button>`).join("")}</div>
    ${spark(m.week)}<div class="meta">${m.avg ? `Weekly average ${m.avg}/5` : "Log your mood to see your trend."}</div></div>`;
}

function subjectsCard(subs, c) {
  const row = s => `<div class="subj" data-act="subjEdit" data-id="${s.id}" data-n="${esc(s.name)}" data-pr="${s.progress}">
      <div class="row"><div class="grow"><div class="t">${esc(s.name)}</div><div class="meta">${esc(s.resource)}</div></div><b>${s.progress}%</b></div>
      <div class="pbar" style="--c:${c}"><b style="width:${s.progress}%"></b></div></div>`;
  const now = subs.filter(s => s.stage === "now"), next = subs.filter(s => s.stage === "next");
  return `<h2>Subjects · learn now</h2><div class="card">${now.map(row).join("") || '<div class="empty">Nothing here yet.</div>'}</div>
    <h2>Next learning stage</h2><div class="card">${next.map(row).join("") || '<div class="empty">Nothing queued.</div>'}
    <button class="btn ghost block" style="margin-top:10px" data-act="subjAdd">+ Add subject</button></div>
    <div class="meta" style="margin:-4px 4px 12px">The order matters. Finish meaningful sections before switching resources.</div>`;
}

/* ---------- finance (fintech-style dashboard) ---------- */
function financeTop(f) {
  const cur = f.currency, last = f.tx[0];
  return `<div class="fin"><div class="row"><div><small>Total balance
      <button class="eye" data-act="toggleHide" aria-label="hide or show balance">${hidden() ? "🙈" : "👁"}</button></small>
      <div class="big">${mk(f.total, cur)}</div></div>
      <div style="text-align:right"><small style="justify-content:flex-end">Saved this month</small><b>${mk(f.month.saving, cur)}</b></div></div></div>
    <div class="acc"><div><small>Available</small><b>${mk(f.available, cur)}</b></div><div><small>Savings</small><b>${mk(f.savings, cur)}</b></div></div>
    <div class="qa"><button data-act="money" data-k="income"><i>＋</i>Income</button>
      <button data-act="money" data-k="expense"><i>−</i>Spend</button>
      <button data-act="money" data-k="saving"><i>🐷</i>Save</button>
      <button data-act="goalNew"><i>🎯</i>New goal</button></div>
    ${last ? `<button class="strip-tx" data-act="toggleTx"><span>${txIcon(last.kind)}</span><div class="grow"><div class="t">${esc(txName(last))}</div>
      <div class="meta">${fmtDay(last.day)}</div></div><b class="${txCls(last.kind)}">${txSign(last.kind)}${mk(last.amount, cur)}</b><span class="meta">${state.allTx ? "▲" : "▼"}</span></button>
      ${state.allTx ? `<div class="card">${f.tx.map(t => `<div class="item"><div class="grow"><div class="t">${esc(txName(t))}</div><div class="meta">${fmtDay(t.day)} · ${t.kind}${t.goal ? " → " + esc(t.goal) : ""}</div></div>
        <b class="${txCls(t.kind)}">${txSign(t.kind)}${mk(t.amount, cur)}</b><button class="icon-btn" data-act="delMoney" data-id="${t.id}" aria-label="delete">✕</button></div>`).join("")}</div>` : ""}`
      : '<div class="card empty">No transactions yet. Start with an <b>Income</b> entry (your allowance or opening balance), then record spending and savings.</div>'}`;
}
const txIcon = k => ({ income: "⬇️", expense: "⬆️", saving: "🐷" }[k]);
const txName = t => t.note || t.category || cap(t.kind);
const txSign = k => ({ income: "+", expense: "−", saving: "" }[k]);
const txCls = k => ({ income: "pos", expense: "neg", saving: "" }[k]);

function financeBottom(f) {
  const cur = f.currency, mx = Math.max(1, ...f.spending.map(s => s.amount));
  return `<h2>Save for your dreams</h2><div class="hscroll">
    ${f.goals.map(g => { const pc = Math.min(100, 100 * g.saved / g.target); return `<div class="gcard"><b>${esc(g.name)}</b>
      <div class="pbar" style="--c:#1fd1a1"><b style="width:${pc}%"></b></div>
      <div class="meta">${mk(g.saved, cur)} of ${mk(g.target, cur)} · ${Math.round(pc)}%</div>
      <div class="row"><button class="btn" style="flex:1;min-height:38px;padding:6px" data-act="money" data-k="saving" data-g="${g.id}">+ Add</button>
        <button class="icon-btn" data-act="goalDel" data-id="${g.id}" aria-label="delete goal">🗑</button></div></div>`; }).join("")}
    <button class="gcard new" data-act="goalNew"><span style="font-size:28px">🎯</span>Create a savings goal<span class="meta">Laptop, school fees, emergency fund…</span></button></div>
    <h2>Spending this month</h2><div class="card">${f.spending.length ? f.spending.map(s => `<div class="catrow"><span>${esc(s.name)}</span>
      <div class="bar"><b style="width:${100 * s.amount / mx}%"></b></div><em>${mk(s.amount, cur)}</em></div>`).join("")
      : '<div class="empty">No spending recorded this month.</div>'}
      <div class="meta">Income ${mk(f.month.income, cur)} · Spent ${mk(f.month.expense, cur)} · Savings rate ${f.month.rate === null ? "–" : f.month.rate + "%"}</div></div>`;
}

function moneySheet(kind, goal) {
  mform.kind = kind; mform.cat = "Food";
  const goals = (FIN && FIN.goals) || [];
  const cats = (FIN && FIN.categories) || ["Food", "Transport", "Data & airtime", "School", "Bills", "Personal", "Other"];
  openSheet(`<h3>New entry</h3>
    <div class="seg" id="mKind">${["expense", "income", "saving"].map(k => `<button class="${k === kind ? "on" : ""}" data-act="mKind" data-v="${k}">${cap(k)}</button>`).join("")}</div>
    <label>Amount</label><input id="mAmount" inputmode="decimal" placeholder="0.00">
    <div id="mCatWrap" style="display:${kind === "expense" ? "block" : "none"}"><label>Category</label>
      <div class="chips" id="mCats">${cats.map(x => `<button class="chip ${x === mform.cat ? "on" : ""}" data-act="mCat" data-v="${esc(x)}">${esc(x)}</button>`).join("")}</div></div>
    <div id="mGoalWrap" style="display:${kind === "saving" && goals.length ? "block" : "none"}"><label>Save towards</label>
      <select id="mGoal"><option value="">General savings</option>${goals.map(g => `<option value="${g.id}" ${g.id == goal ? "selected" : ""}>${esc(g.name)}</option>`).join("")}</select></div>
    <label>Note (optional)</label><input id="mNote" maxlength="80" placeholder="e.g. Allowance, Transport, Data bundle">
    <button class="btn block" style="margin-top:18px" data-act="saveMoney">Save</button>`);
}

/* ---------- actions ---------- */
const PILLAR_ACTIONS = {
  backup: async () => {
    const text = await Store.exportData(), name = `lifepilot-backup-${localDay()}.json`;
    if (window.Android && Android.saveFile) { window.lpSkip(); Android.saveFile(name, text); return; }
    const blob = new Blob([text], { type: "application/json" }), a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast("Encrypted backup saved");
  },
  lockNow: () => Lock.lockNow(),
  changePass: () => openSheet(`<h3>Change passcode</h3><label>Current passcode</label><input id="cpOld" type="password" autocomplete="off">
    <label>New passcode (6+ characters)</label><input id="cpNew" type="password" autocomplete="off">
    <label>Repeat new passcode</label><input id="cpNew2" type="password" autocomplete="off">
    <button class="btn block" style="margin-top:18px" data-act="savePass">Change passcode</button>`),
  savePass: async () => {
    const n = val("cpNew"); if (n.length < 6) return toast("Use at least 6 characters"); if (n !== val("cpNew2")) return toast("New passcodes don't match");
    await Store.changePass(val("cpOld"), n); closeSheet(); toast("Passcode changed");
  },
  restoreGo: async () => {
    try { await Store.importData(pendingBackup, val("rbPass")); pendingBackup = null; closeSheet(); toast("Backup restored"); show("plan"); }
    catch (e) { toast(e.message); }
  },
  restore: () => { const f = $("#restoreFile"); f.value = ""; window.lpSkip(); f.click(); },
  openPillar: el => { state.pillar = el.dataset.p; state.allTx = false; show("pillars"); },
  closePillar: () => { state.pillar = null; show("pillars"); },
  metric: async el => { await api("/api/metric", "POST", { key: el.dataset.k, delta: +el.dataset.d }); refresh(); },
  curToggle: async el => { await api(`/api/curriculum/${el.dataset.id}/toggle`, "POST"); refresh(); },
  pJournal: el => openSheet(`<h3 style="text-transform:capitalize">${el.dataset.p} reflection</h3>
    <textarea id="pjBody" maxlength="5000" placeholder="What happened, what did you learn, what will you do next?"></textarea>
    <button class="btn block" style="margin-top:14px" data-act="savePJournal" data-p="${el.dataset.p}">Save</button>`),
  savePJournal: async el => {
    const body = val("pjBody").trim(); if (!body) return toast("Write something first");
    await api("/api/journal", "POST", { body, pillar: el.dataset.p }); closeSheet(); toast("Saved"); refresh();
  },
  /* finance */
  toggleHide: () => { try { localStorage.setItem("lp_hide", hidden() ? "0" : "1"); } catch (e) { } refresh(); },
  toggleTx: () => { state.allTx = !state.allTx; refresh(); },
  money: el => moneySheet(el.dataset.k, el.dataset.g),
  mKind: el => {
    mform.kind = el.dataset.v; document.querySelectorAll("#mKind button").forEach(b => b.classList.toggle("on", b === el));
    $("#mCatWrap").style.display = mform.kind === "expense" ? "block" : "none";
    $("#mGoalWrap").style.display = mform.kind === "saving" && FIN && FIN.goals.length ? "block" : "none";
  },
  mCat: el => { mform.cat = el.dataset.v; document.querySelectorAll("#mCats .chip").forEach(b => b.classList.toggle("on", b === el)); },
  saveMoney: async () => {
    const amount = parseFloat(val("mAmount").replace(",", "."));
    if (!(amount > 0)) return toast("Enter an amount");
    await api("/api/money", "POST", { kind: mform.kind, amount, note: val("mNote"), category: mform.cat, goal_id: val("mGoal") || null });
    closeSheet(); toast("Recorded"); refresh();
  },
  delMoney: async el => { if (confirm("Delete this transaction?")) { await api(`/api/money/${el.dataset.id}`, "DELETE"); refresh(); } },
  goalNew: () => openSheet(`<h3>New savings goal</h3><label>What are you saving for?</label>
    <input id="gName" maxlength="60" placeholder="e.g. Laptop">
    <div class="chips">${["Laptop", "Emergency fund", "School fees", "Small business"].map(n => `<button class="chip" data-act="goalPick" data-v="${n}">${n}</button>`).join("")}</div>
    <label>Target amount</label><input id="gTarget" inputmode="decimal" placeholder="0.00">
    <button class="btn block" style="margin-top:18px" data-act="goalSave">Create goal</button>`),
  goalPick: el => { $("#gName").value = el.dataset.v; },
  goalSave: async () => {
    await api("/api/sgoals", "POST", { name: val("gName"), target: parseFloat(val("gTarget").replace(",", ".")) });
    closeSheet(); toast("Goal created"); refresh();
  },
  goalDel: async el => { if (confirm("Delete this goal? Money you saved stays in your savings.")) { await api(`/api/sgoals/${el.dataset.id}`, "DELETE"); refresh(); } },
  /* learning subjects */
  subjEdit: el => openSheet(`<h3>${esc(el.dataset.n)}</h3><label>Progress: <b id="prVal">${el.dataset.pr}%</b></label>
    <input id="prRange" type="range" min="0" max="100" step="5" value="${el.dataset.pr}" oninput="document.getElementById('prVal').textContent=this.value+'%'">
    <button class="btn block" style="margin-top:14px" data-act="subjSave" data-id="${el.dataset.id}">Save progress</button>
    <button class="btn ghost block" style="margin-top:10px" data-act="subjMove" data-id="${el.dataset.id}">Move to the other stage</button>
    <button class="btn danger block" style="margin-top:10px" data-act="subjDel" data-id="${el.dataset.id}">Remove subject</button>`),
  subjSave: async el => { await api(`/api/subjects/${el.dataset.id}`, "PUT", { progress: +val("prRange") }); closeSheet(); refresh(); },
  subjMove: async el => {
    const s = (await api("/api/pillar/intellectual")).subjects.find(x => x.id == el.dataset.id);
    await api(`/api/subjects/${el.dataset.id}`, "PUT", { stage: s.stage === "now" ? "next" : "now" }); closeSheet(); refresh();
  },
  subjDel: async el => { if (confirm("Remove this subject?")) { await api(`/api/subjects/${el.dataset.id}`, "DELETE"); closeSheet(); refresh(); } },
  subjAdd: () => openSheet(`<h3>Add a subject</h3><label>Subject</label><input id="sjName" maxlength="60" placeholder="e.g. Python">
    <label>Main resource</label><input id="sjRes" maxlength="80" placeholder="e.g. A course, book or website">
    <button class="btn block" style="margin-top:18px" data-act="subjCreate">Add subject</button>`),
  subjCreate: async () => {
    if (!val("sjName").trim()) return toast("Enter a subject");
    await api("/api/subjects", "POST", { name: val("sjName"), resource: val("sjRes"), stage: "next" }); closeSheet(); refresh();
  },
};

let pendingBackup = null;
document.addEventListener("change", async e => {
  if (e.target.id === "sLock") { try { localStorage.setItem("lp_autolock", e.target.value); } catch (err) { } return toast("Auto-lock updated"); }
  if (e.target.id !== "restoreFile") return;
  const file = e.target.files[0]; if (!file) return;
  try {
    const text = await file.text(), kind = Store.inspect(text);
    if (kind.enc) {
      pendingBackup = text;
      openSheet(`<h3>Restore backup</h3><p class="meta">This replaces everything in the app. Enter the passcode this backup was made with.</p>
        <input id="rbPass" type="password" autocomplete="off" placeholder="Backup passcode">
        <button class="btn block" style="margin-top:14px" data-act="restoreGo">Restore</button>`);
    } else if (confirm("Replace everything in the app with this backup?")) {
      await Store.importData(text); toast("Backup restored"); show("plan");
    }
  } catch (err) { toast(err.message); }
});
