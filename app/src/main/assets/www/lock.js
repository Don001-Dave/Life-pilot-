/* Passcode lock screen: create a passcode, unlock, auto-lock. The passcode never leaves the phone. */
"use strict";
const Lock = (() => {
  const root = document.createElement("div");
  root.id = "lock"; document.body.appendChild(root); document.body.classList.add("locked");
  const MIN = 6;
  let state = "unlock", buf = "", first = "", alpha = false, msg = "", busy = false, onDone = null, timer = null;
  const fails = () => { try { return JSON.parse(localStorage.getItem("lp_fail")) || { n: 0, until: 0 }; } catch (e) { return { n: 0, until: 0 }; } };
  const setFails = f => { try { localStorage.setItem("lp_fail", JSON.stringify(f)); } catch (e) { } };
  const TITLES = { setup1: ["Create a passcode", `Protects and encrypts your data. At least ${MIN} characters.`],
    setup2: ["Confirm your passcode", "Enter it once more. If you forget it, your data can't be recovered, so keep a backup."],
    unlock: ["Welcome back", "Enter your passcode to unlock LifePilot."] };

  function draw() {
    const [t, sub] = TITLES[state];
    const dots = Array.from({ length: Math.max(MIN, buf.length) }, (_, i) => `<i class="${i < buf.length ? "on" : ""}"></i>`).join("");
    const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "✓"].map(k => `<button data-lk="${k}" aria-label="${k}">${k}</button>`).join("");
    root.innerHTML = `<div class="lk"><div class="logo big"></div><h2>${t}</h2><p class="sub">${sub}</p>
      ${alpha ? '<input id="lkPass" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Passcode">' : `<div class="lkdots">${dots}</div>`}
      <div class="lkmsg" id="lkMsg">${msg}</div>
      ${alpha ? '<button class="btn block" data-lk="go">Continue</button>' : `<div class="keypad">${keys}</div>`}
      <button class="link" data-lk="mode">${alpha ? "Use a numeric PIN" : "Use letters instead (stronger)"}</button></div>`;
    const inp = $("#lkPass"); if (inp) { inp.focus(); inp.addEventListener("keydown", e => { if (e.key === "Enter") submit(inp.value); }); }
  }
  const say = m => { msg = m; const el = $("#lkMsg"); if (el) el.textContent = m; };

  async function submit(pass) {
    if (busy) return;
    if (state === "setup1") {
      if (pass.length < MIN) return say(`Use at least ${MIN} characters`);
      first = pass; state = "setup2"; buf = ""; msg = ""; return draw();
    }
    if (state === "setup2") {
      if (pass !== first) { first = ""; state = "setup1"; buf = ""; msg = "Those didn't match. Try again."; return draw(); }
      busy = true; say("Securing your data…");
      try { await Store.setup(pass); finish(); } catch (e) { say("Couldn't set up: " + e.message); } busy = false; return;
    }
    const f = fails(), wait = Math.ceil((f.until - Date.now()) / 1000);
    if (wait > 0) { buf = ""; draw(); return say(`Too many attempts. Try again in ${wait}s.`); }
    busy = true; say("Unlocking…");
    try { await Store.unlock(pass); setFails({ n: 0, until: 0 }); finish(); }
    catch (e) {
      const n = f.n + 1; setFails({ n, until: n >= 5 ? Date.now() + Math.min(3600, 30 * 2 ** (n - 5)) * 1000 : 0 });
      buf = ""; msg = n >= 5 ? "Too many attempts. Please wait before trying again." : `Wrong passcode (${n}/5)`; draw();
    }
    busy = false;
  }
  function finish() {
    buf = ""; first = ""; msg = ""; root.classList.remove("on"); document.body.classList.remove("locked");
    root.innerHTML = ""; const cb = onDone; onDone = null; if (cb) cb();
  }
  function showLock() { document.body.classList.add("locked"); root.classList.add("on"); draw(); }

  root.addEventListener("click", e => {
    const k = e.target.closest("[data-lk]")?.dataset.lk; if (!k || busy) return;
    if (k === "mode") { alpha = !alpha; buf = ""; msg = ""; return draw(); }
    if (k === "go") return submit($("#lkPass").value);
    if (k === "⌫") { buf = buf.slice(0, -1); return draw(); }
    if (k === "✓") return submit(buf);
    if (buf.length < 16) { buf += k; draw(); }
  });
  return {
    async start() {
      const s = await Store.init(); state = s === "locked" ? "unlock" : "setup1";
      return new Promise(res => { onDone = res; showLock(); });
    },
    lockNow(cb) {
      if (Store.locked) return;
      Store.lock(); state = "unlock"; buf = ""; msg = "";
      closeSheet(); $("#view").innerHTML = ""; onDone = cb || (() => show(null, true)); showLock();
    },
    get isLocked() { return Store.locked; },
  };
})();
