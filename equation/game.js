(() => {
  const $ = (id) => document.getElementById(id);
  const API = "/api/equation";
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };

  // ----- daily equation (same for everyone, picked by UTC date) -----
  const dayKey = () => new Date().toISOString().slice(0, 10);
  const dayNum = (k) => Math.round((Date.parse(k) - Date.parse("2026-12-01")) / 864e5) + 1;
  const hash = (s) => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  function rngFor(seed) {
    let a = hash(seed);
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const int = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  function makeEquation(day) {
    const r = rngFor("daily-equation-" + day), kind = int(r, 0, 2);
    const a = int(r, 2, 9);
    if (kind === 0) { const x = int(r, 3, 25), b = int(r, 2, 40); return { text: `${a}x + ${b} = ${a * x + b}`, answer: x }; }
    if (kind === 1) { const x = int(r, 4, 25), b = int(r, 2, Math.min(40, a * x - 1)); return { text: `${a}x − ${b} = ${a * x - b}`, answer: x }; }
    const k = int(r, 2, 14), b = int(r, 2, 40); return { text: `x ÷ ${a} + ${b} = ${k + b}`, answer: a * k };
  }

  // ----- helpers -----
  const fmt = (ms) => { const c = Math.floor(ms / 10), m = Math.floor(c / 6000), s = Math.floor((c % 6000) / 100); return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(c % 100).padStart(2, "0")}`; };
  const show = (id) => { for (const s of ["start", "play-view", "end"]) $(s).hidden = s !== id; };
  const today = dayKey();

  // ----- identity + saved state -----
  let pid = store.get("eq-pid");
  if (!pid) { pid = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now().toString(16)); store.set("eq-pid", pid); }
  let name = store.get("eq-name") || "Player" + Math.floor(1000 + Math.random() * 9000);
  let state = store.get("eq-state");
  if (!state || state.day !== today) state = { day: today };
  const save = () => store.set("eq-state", state);

  // ----- api -----
  async function api(method, body, query = "") {
    const res = await fetch(API + query, { method, headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
    if (!res.ok) throw new Error("api " + res.status);
    return res.json();
  }

  // ----- playing -----
  let eq, raf;
  function tick() { $("timer").textContent = fmt(Date.now() - state.startedAt); raf = requestAnimationFrame(tick); }
  function beginPlay() {
    eq = makeEquation(state.day);
    if (!state.startedAt) { state.startedAt = Date.now(); save(); }
    $("eq").textContent = eq.text;
    show("play-view");
    tick();
    $("answer").focus();
  }
  $("play").addEventListener("click", beginPlay);
  $("answer-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = $("answer").value.trim();
    if (!/^-?\d+$/.test(v)) return;
    if (Number(v) === eq.answer) {
      cancelAnimationFrame(raf);
      state.ms = Date.now() - state.startedAt; save();
      finish();
    } else {
      const f = document.querySelector(".field");
      f.classList.remove("wrong"); void f.offsetWidth; f.classList.add("wrong");
      $("msg").textContent = "Not quite. The clock is still running.";
      $("answer").select();
    }
  });

  // ----- result -----
  let result = null; // { total, me, top, best } from the server, or null if offline
  function renderLeaderboard() {
    const ol = $("lb"); ol.textContent = "";
    const add = (cls, r, n, t) => {
      const li = document.createElement("li"); li.className = cls;
      for (const [c, v] of [["r", r], ["n", n], ["t", t]]) { const s = document.createElement("span"); s.className = c; s.textContent = v; li.append(s); }
      ol.append(li);
    };
    if (!result) { add("you", "–", name + " (you)", fmt(state.ms)); $("lb-total").textContent = ""; return; }
    $("lb-total").textContent = result.total.toLocaleString() + " players";
    let youShown = false;
    result.top.forEach((row, i) => { if (row.you) youShown = true; add(row.you ? "you" : "", String(i + 1), row.you ? "You" : row.name, fmt(row.ms)); });
    if (!youShown && result.me) {
      const gap = document.createElement("li"); gap.className = "gap"; gap.textContent = "···"; ol.append(gap);
      add("you", String(result.me.rank), "You", fmt(result.me.ms));
    }
  }
  function renderBeat() {
    if (!result || !result.me) { $("beat").textContent = "Leaderboard unavailable right now, but your time is saved on this device."; return; }
    $("beat").textContent = `You beat ${result.me.beaten}% of players`;
    $("dist-wrap").hidden = false;
    requestAnimationFrame(() => { $("track-fill").style.width = result.me.beaten + "%"; });
  }
  async function finish() {
    show("end");
    $("final").textContent = fmt(state.ms);
    $("name").value = name;
    $("sub").textContent = `Equation ${dayNum(state.day)} · solved`;
    try {
      if (!state.submitted) { result = await api("POST", { day: state.day, pid, name, ms: state.ms }); state.submitted = true; save(); }
      else result = await api("GET", null, `?pid=${encodeURIComponent(pid)}`);
      if (!result.me) result = null;
    } catch { result = null; }
    renderBeat(); renderLeaderboard();
  }
  $("name-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const n = $("name").value.trim().slice(0, 16); if (!n) return;
    name = n; store.set("eq-name", n);
    try { result = await api("POST", { day: state.day, pid, name, rename: true }); } catch {}
    renderLeaderboard();
  });
  $("share").addEventListener("click", async () => {
    const pct = result && result.me ? ` · beat ${result.me.beaten}%` : "";
    const text = `Daily Equation #${dayNum(state.day)}: ${fmt(state.ms)}${pct}\n${location.origin}${location.pathname}`;
    try { await navigator.clipboard.writeText(text); $("share").textContent = "Copied!"; }
    catch { $("share").textContent = "Copy failed"; }
    setTimeout(() => { $("share").textContent = "Copy result"; }, 1800);
  });

  // ----- countdown to the next equation (midnight UTC) -----
  function countdown() {
    const n = new Date(), next = Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() + 1);
    const s = Math.max(0, Math.floor((next - n) / 1000)), p = (v) => String(v).padStart(2, "0");
    $("countdown").textContent = `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
    if (s === 0) location.reload();
  }
  setInterval(countdown, 1000); countdown();

  // ----- boot -----
  $("help-btn").addEventListener("click", () => $("help").showModal());
  $("num").textContent = "#" + dayNum(today);
  if (state.ms != null) finish();
  else if (state.startedAt) beginPlay(); // reloading never resets the clock
  else {
    show("start");
    api("GET").then((d) => {
      if (d.total) $("today-stats").textContent = `${d.total.toLocaleString()} played today · best ${fmt(d.best)}`;
    }).catch(() => {});
  }
})();
