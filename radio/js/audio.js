// VHF Radio Audio Engine for Squawk School Radio Trainer (v2 — Natural Multi-Voice).
// Ranks browser voices to prefer Neural / Natural / Premium / Enhanced / Google / Apple Siri voices
// and filters out robotic/novelty legacy voices. Spreads distinct voices across ATIS, Ground, Tower,
// and multiple pattern traffic pilots (traffic1 / traffic2 / traffic3).
// Still keeps the clean speak({ text, role, audioUrl }) hook for future AI-generated audio clips.

const ROBOTIC_BLACKLIST =
  /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|eddy|flo|fred|good news|grandma|grandpa|hysterical|jester|junior|kathy|organ|pipe|princess|ralph|reed|rocko|sandy|shelley|superstar|trinoids|whisper|wobble|zarvox|espeak)\b/i;

const NATURAL_BONUS = /\b(natural|neural|premium|enhanced|siri|online|wavenet|studio)\b/i;
const GOOGLE_BONUS = /\bgoogle\b/i;
const GOOD_BUILTIN =
  /\b(samantha|alex|ava|allison|aaron|nicky|evan|zoe|daniel|karen|moira|tessa|tom|serena|martha|arthur|aria|guy|jenny|christopher|steffan|eric|andrew|emma|brian|ryan|sonia|natasha)\b/i;

function scoreVoice(v) {
  const name = v.name || "";
  if (ROBOTIC_BLACKLIST.test(name)) return -100;
  let s = 0;
  if (NATURAL_BONUS.test(name)) s += 110;
  if (GOOGLE_BONUS.test(name)) s += 90;
  if (GOOD_BUILTIN.test(name)) s += 55;
  if (/^en[-_]US$/i.test(v.lang)) s += 25;
  else if (/^en[-_](CA|GB|AU|IE)$/i.test(v.lang)) s += 14;
  else if (/^en/i.test(v.lang)) s += 5;
  // Slightly prefer remote/cloud neural voices when available
  if (v.localService === false && (NATURAL_BONUS.test(name) || GOOGLE_BONUS.test(name))) s += 20;
  return s;
}

export function createRadioAudio() {
  let ctx = null;
  let noiseBuf = null;
  let staticNode = null;
  let staticGain = null;
  let muted = false;
  let transmitting = false;
  let activeTimer = null;
  let rankedVoices = [];
  let preferredVoiceName = "auto";
  let onVoicesReadyCbs = [];

  const ROLE_PROFILES = {
    atis:     { rateClean: 0.96, rateReal: 1.09, pitch: 0.95, staticVol: 0.042, slot: 0 },
    awos:     { rateClean: 0.94, rateReal: 1.04, pitch: 0.91, staticVol: 0.046, slot: 0 },
    ground:   { rateClean: 0.99, rateReal: 1.15, pitch: 0.98, staticVol: 0.032, slot: 1 },
    tower:    { rateClean: 1.01, rateReal: 1.19, pitch: 1.03, staticVol: 0.034, slot: 2 },
    approach: { rateClean: 1.00, rateReal: 1.16, pitch: 0.94, staticVol: 0.036, slot: 3 },
    traffic1: { rateClean: 0.99, rateReal: 1.12, pitch: 1.06, staticVol: 0.040, slot: 4 },
    traffic2: { rateClean: 0.96, rateReal: 1.08, pitch: 0.92, staticVol: 0.043, slot: 5 },
    traffic3: { rateClean: 1.02, rateReal: 1.14, pitch: 1.09, staticVol: 0.042, slot: 6 },
  };

  function loadVoices() {
    if (!("speechSynthesis" in window)) return;
    const raw = window.speechSynthesis.getVoices() || [];
    if (!raw.length) return;
    const en = raw.filter((v) => /^en/i.test(v.lang));
    const scored = en
      .map((v) => ({ v, score: scoreVoice(v) }))
      .filter((x) => x.score > -50)
      .sort((a, b) => b.score - a.score);
    // Fallback to any English voice if all were filtered
    rankedVoices = (scored.length ? scored.map((x) => x.v) : en);
    onVoicesReadyCbs.forEach((cb) => { try { cb(rankedVoices); } catch (e) {} });
  }
  loadVoices();
  if ("speechSynthesis" in window && typeof window.speechSynthesis.addEventListener === "function") {
    window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
  }

  function ensureCtx() {
    if (ctx) {
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      return ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    const len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return ctx;
  }

  function unlock() {
    ensureCtx();
  }

  function makeBandpass(c, freq = 1350, q = 1.1) {
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = freq;
    bp.Q.value = q;
    return bp;
  }

  function playKeyDown() {
    if (muted) return;
    const c = ensureCtx();
    if (!c || !noiseBuf) return;
    const now = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const bp = makeBandpass(c, 1900, 2.2);
    const g = c.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
    src.connect(bp); bp.connect(g); g.connect(c.destination);
    src.start(now, Math.random() * 0.5, 0.035);
  }

  function playSquelchTail(level = 0.13) {
    if (muted) return;
    const c = ensureCtx();
    if (!c || !noiseBuf) return;
    const now = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const bp = makeBandpass(c, 1550, 0.9);
    const g = c.createGain();
    g.gain.setValueAtTime(level, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    src.connect(bp); bp.connect(g); g.connect(c.destination);
    src.start(now, Math.random() * 0.8, 0.11);
  }

  function startStaticBed(vol = 0.034) {
    stopStaticBed();
    if (muted) return;
    const c = ensureCtx();
    if (!c || !noiseBuf) return;
    const now = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const bp = makeBandpass(c, 1250, 0.78);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.04);
    src.connect(bp); bp.connect(g); g.connect(c.destination);
    src.start(now);
    staticNode = src;
    staticGain = g;
  }

  function stopStaticBed() {
    if (staticNode && staticGain && ctx) {
      try {
        const now = ctx.currentTime;
        staticGain.gain.cancelScheduledValues(now);
        staticGain.gain.setValueAtTime(staticGain.gain.value || 0.02, now);
        staticGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
        staticNode.stop(now + 0.06);
      } catch (e) {}
    }
    staticNode = null;
    staticGain = null;
  }

  function playAlert(kind = "warn") {
    if (muted) return;
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const freqs = kind === "incursion" ? [520, 380] : kind === "ok" ? [660, 880] : [440];
    freqs.forEach((f, idx) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = kind === "incursion" ? "sawtooth" : "sine";
      osc.frequency.value = f;
      const t0 = now + idx * 0.12;
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(kind === "incursion" ? 0.09 : 0.06, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
      osc.connect(g); g.connect(c.destination);
      osc.start(t0); osc.stop(t0 + 0.12);
    });
  }

  function pickVoice(role) {
    if (!rankedVoices.length) loadVoices();
    if (!rankedVoices.length) return null;

    // If the user explicitly picked a voice for ATC, use it for ATC roles while still varying traffic roles!
    if (preferredVoiceName && preferredVoiceName !== "auto") {
      const chosen = rankedVoices.find((v) => v.name === preferredVoiceName);
      if (chosen && !role.startsWith("traffic")) return chosen;
    }

    // Spread top-tier natural voices cleanly across ATIS, Ground, Tower, and 3 distinct traffic pilots
    const topPool = rankedVoices.slice(0, Math.min(8, rankedVoices.length));
    const prof = ROLE_PROFILES[role] || ROLE_PROFILES.ground;
    return topPool[prof.slot % topPool.length];
  }

  function stop() {
    if (activeTimer) { clearTimeout(activeTimer); activeTimer = null; }
    stopStaticBed();
    transmitting = false;
    if ("speechSynthesis" in window) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
  }

  function speak({ text, role = "ground", realism = "guided", audioUrl = null, onStart = null, onEnd = null } = {}) {
    stop();
    const prof = ROLE_PROFILES[role] || ROLE_PROFILES.ground;

    if (audioUrl && !muted) {
      return playFilteredClip(audioUrl, prof, onStart, onEnd);
    }

    return new Promise((resolve) => {
      transmitting = true;
      if (onStart) onStart();
      playKeyDown();
      startStaticBed(prof.staticVol);

      const finish = () => {
        if (!transmitting) return;
        transmitting = false;
        if (activeTimer) { clearTimeout(activeTimer); activeTimer = null; }
        stopStaticBed();
        playSquelchTail(0.12);
        if (onEnd) onEnd();
        resolve();
      };

      if (muted || !("speechSynthesis" in window)) {
        const ms = Math.max(900, Math.min(4200, (text || "").length * 26));
        activeTimer = setTimeout(finish, ms);
        return;
      }

      try {
        const u = new SpeechSynthesisUtterance(text);
        const v = pickVoice(role);
        if (v) {
          u.voice = v;
          u.lang = v.lang || "en-US";
        } else {
          u.lang = "en-US";
        }
        // Keep pitch near 1.0 on neural/natural voices so they never sound warbly or robotic
        const isNatural = v && (NATURAL_BONUS.test(v.name) || GOOGLE_BONUS.test(v.name));
        u.rate = realism === "real" ? prof.rateReal : prof.rateClean;
        u.pitch = isNatural ? 1.0 + (prof.pitch - 1.0) * 0.35 : prof.pitch;
        u.volume = 0.96;

        const safetyMs = Math.max(4500, (text || "").length * 115);
        activeTimer = setTimeout(finish, safetyMs);

        u.onend = finish;
        u.onerror = finish;
        window.speechSynthesis.speak(u);
      } catch (e) {
        activeTimer = setTimeout(finish, 1400);
      }
    });
  }

  async function playFilteredClip(url, prof, onStart, onEnd) {
    const c = ensureCtx();
    if (!c) return;
    transmitting = true;
    if (onStart) onStart();
    playKeyDown();
    startStaticBed(prof.staticVol);
    try {
      const resp = await fetch(url);
      const arr = await resp.arrayBuffer();
      const buf = await c.decodeAudioData(arr);
      await new Promise((resolve) => {
        const src = c.createBufferSource();
        src.buffer = buf;
        const bp = makeBandpass(c, 1300, 0.85);
        const comp = c.createDynamicsCompressor();
        comp.threshold.value = -20;
        comp.ratio.value = 6;
        src.connect(bp); bp.connect(comp); comp.connect(c.destination);
        src.onended = resolve;
        src.start();
      });
    } catch (e) {
      // ignore fallback errors
    } finally {
      transmitting = false;
      stopStaticBed();
      playSquelchTail(0.13);
      if (onEnd) onEnd();
    }
  }

  return {
    unlock,
    speak,
    stop,
    playKeyDown,
    playSquelchTail,
    playAlert,
    getRankedVoices: () => {
      if (!rankedVoices.length) loadVoices();
      return rankedVoices.slice(0, 14);
    },
    onVoicesReady: (cb) => {
      onVoicesReadyCbs.push(cb);
      if (rankedVoices.length) cb(rankedVoices);
    },
    setPreferredVoice: (name) => { preferredVoiceName = name || "auto"; },
    getPreferredVoice: () => preferredVoiceName,
    isTransmitting: () => transmitting,
    isMuted: () => muted,
    setMuted(m) {
      muted = Boolean(m);
      if (muted) stop();
    },
  };
}
