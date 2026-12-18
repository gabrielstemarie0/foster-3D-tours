(() => {
  const $ = (id) => document.getElementById(id);
  const ROUNDS = 3, MAX = 100;
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wait = (ms) => new Promise((r) => setTimeout(r, reduced ? Math.min(ms, 50) : ms));

  // ----- daily cards (same for everyone, picked by UTC date) -----
  const dayKey = () => new Date().toISOString().slice(0, 10);
  const hash = (s) => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  function rngFor(seed) {
    let a = hash(seed);
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function pickCards(day) {
    const r = rngFor("gibberdle-" + day), idx = WORDS.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    return idx.slice(0, ROUNDS).map((i) => { const [a, gib] = WORDS[i], accept = a.split("|"); return { answer: accept[0], accept, gib }; });
  }

  // ----- scoring: 100 points per card, minus 1 for every full second spent -----
  const pointsFor = (ms) => Math.max(0, MAX - Math.floor(ms / 1000));
  const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  const isRight = (card, guess) => { const g = norm(guess); return g !== "" && card.accept.some((a) => norm(a) === g); };

  const today = dayKey();
  const cards = pickCards(today);
  let state = store.get("gb-state");
  if (!state || state.day !== today) state = { day: today, rounds: [], startedAt: null };
  const save = () => store.set("gb-state", state);
  let timer = null, busy = false;

  // ----- playing -----
  function show(view) { for (const id of ["start", "play-view", "end"]) $(id).hidden = id !== view; }
  function tick() {
    const p = pointsFor(Date.now() - state.startedAt);
    $("pts").textContent = p;
    $("pts").classList.toggle("low", p <= 20);
  }
  function showCard() {
    const i = state.rounds.length;
    $("round").textContent = `Card ${i + 1} of ${ROUNDS}`;
    [...$("dots").children].forEach((d, n) => { d.className = n < i ? "done" : n === i ? "now" : ""; });
    $("gib").textContent = cards[i].gib;
    $("reveal").textContent = "";
    const inp = $("answer"); inp.value = ""; inp.disabled = false; inp.classList.remove("wrong");
    $("skip").disabled = false;
    show("play-view");
    tick(); clearInterval(timer); timer = setInterval(tick, 200);
    inp.focus();
  }
  function beginCard() {
    if (!state.startedAt) { state.startedAt = Date.now(); save(); }
    showCard();
  }
  async function finishCard(skipped) {
    if (busy || state.startedAt == null) return;
    busy = true;
    clearInterval(timer);
    const card = cards[state.rounds.length], ms = Date.now() - state.startedAt;
    const pts = skipped ? 0 : pointsFor(ms);
    state.rounds.push({ pts, ms, skipped });
    state.startedAt = null; save();
    $("answer").disabled = true; $("skip").disabled = true;
    $("pts").textContent = pts;
    $("reveal").textContent = skipped ? `It was “${card.answer}”` : `✓ ${card.answer}  +${pts}`;
    if (!skipped) document.body.classList.add("win");
    await wait(1500);
    document.body.classList.remove("win");
    busy = false;
    if (state.rounds.length < ROUNDS) beginCard(); else showEnd();
  }
  $("play").addEventListener("click", beginCard);
  $("skip").addEventListener("click", () => finishCard(true));
  $("answer-form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (busy) return;
    const inp = $("answer");
    if (!inp.value.trim()) return;
    if (isRight(cards[state.rounds.length], inp.value)) return finishCard(false);
    inp.classList.remove("wrong"); void inp.offsetWidth; inp.classList.add("wrong");
    inp.select();
  });
  if ("speechSynthesis" in window) {
    $("hear").hidden = false;
    $("hear").addEventListener("click", () => {
      const u = new SpeechSynthesisUtterance(cards[state.rounds.length].gib.toLowerCase());
      u.rate = 1.1; speechSynthesis.cancel(); speechSynthesis.speak(u);
      $("answer").focus();
    });
  }

  // ----- results -----
  const total = () => state.rounds.reduce((s, r) => s + r.pts, 0);
  function shareText() {
    const line = state.rounds.map((r) => (r.skipped ? "⬛" : r.pts >= 80 ? "🟩" : r.pts >= 50 ? "🟨" : "🟧") + " " + r.pts).join("  ");
    return `Gibberdle ${today}\n${total()}/${ROUNDS * MAX}\n${line}\n${location.origin}${location.pathname}`;
  }
  function showEnd() {
    clearInterval(timer);
    $("total").textContent = total();
    $("cards").innerHTML = "";
    state.rounds.forEach((r, i) => {
      const li = document.createElement("li"), w = document.createElement("div"), b = document.createElement("b"), s = document.createElement("span"), p = document.createElement("div");
      w.className = "w"; p.className = "p";
      b.textContent = cards[i].answer; s.textContent = cards[i].gib + (r.skipped ? " · skipped" : ` · ${(r.ms / 1000).toFixed(1)}s`);
      p.textContent = r.pts; w.append(b, s); li.append(w, p); $("cards").append(li);
    });
    show("end");
    countdown();
  }
  function countdown() {
    const el = $("countdown");
    const upd = () => {
      const n = new Date(), next = Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() + 1), s = Math.max(0, Math.floor((next - n) / 1000));
      el.textContent = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((x) => String(x).padStart(2, "0")).join(":");
      if (s === 0) location.reload();
    };
    upd(); setInterval(upd, 1000);
  }
  $("share").addEventListener("click", async () => {
    const t = shareText(), btn = $("share");
    try { await navigator.clipboard.writeText(t); btn.textContent = "Copied"; }
    catch { prompt("Copy your result:", t); }
    setTimeout(() => { btn.textContent = "Share"; }, 1600);
  });

  // ----- boot -----
  if (state.rounds.length >= ROUNDS) showEnd();
  else if (state.startedAt) showCard();          // resume mid-card after a refresh; the clock kept running
  else if (state.rounds.length > 0) { $("play").textContent = "Continue"; show("start"); }
})();
