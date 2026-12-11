// VHF Radio Audio Engine for Squawk School Radio Trainer.
// Combines Web Audio API radio effects (PTT mic clicks, bandpass static bed, squelch tails, alerts)
// with browser speechSynthesis. Designed with a clean speak({ text, role, audioUrl }) interface
// so pre-recorded or AI-generated ATC audio clips can drop right in later without touching mission code.

export function createRadioAudio() {
  let ctx = null;
  let noiseBuf = null;
  let staticNode = null;
  let staticGain = null;
  let muted = false;
  let transmitting = false;
  let activeTimer = null;
  let voices = [];

  const ROLE_PROFILES = {
    atis:     { rateClean: 0.98, rateReal: 1.12, pitch: 0.92, staticVol: 0.045 },
    awos:     { rateClean: 0.96, rateReal: 1.06, pitch: 0.88, staticVol: 0.05 },
    ground:   { rateClean: 1.00, rateReal: 1.18, pitch: 0.96, staticVol: 0.036 },
    tower:    { rateClean: 1.02, rateReal: 1.22, pitch: 1.04, staticVol: 0.038 },
    traffic1: { rateClean: 1.00, rateReal: 1.14, pitch: 1.12, staticVol: 0.044 },
    traffic2: { rateClean: 0.97, rateReal: 1.10, pitch: 0.86, staticVol: 0.048 },
  };

  function loadVoices() {
    if (!("speechSynthesis" in window)) return;
    const list = window.speechSynthesis.getVoices() || [];
    if (list.length) {
      voices = list.filter((v) => /^en/i.test(v.lang));
    }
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
    // Pre-build 2 seconds of white noise buffer for VHF static & squelch tails
    const len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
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

  // Crisp tactile PTT mic click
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

    src.connect(bp);
    bp.connect(g);
    g.connect(c.destination);
    src.start(now, Math.random() * 0.5, 0.035);
  }

  // Classic VHF squelch tail on unkey
  function playSquelchTail(level = 0.14) {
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

    src.connect(bp);
    bp.connect(g);
    g.connect(c.destination);
    src.start(now, Math.random() * 0.8, 0.11);
  }

  function startStaticBed(vol = 0.036) {
    stopStaticBed();
    if (muted) return;
    const c = ensureCtx();
    if (!c || !noiseBuf) return;
    const now = c.currentTime;

    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;

    const bp = makeBandpass(c, 1250, 0.75);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.04);

    src.connect(bp);
    bp.connect(g);
    g.connect(c.destination);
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
      osc.connect(g);
      g.connect(c.destination);
      osc.start(t0);
      osc.stop(t0 + 0.12);
    });
  }

  function pickVoice(role) {
    if (!voices.length) loadVoices();
    if (!voices.length) return null;
    // Prefer US English voices when available, spread across roles so Ground/Tower/Traffic sound distinct
    const us = voices.filter((v) => /en[-_]US/i.test(v.lang));
    const pool = us.length ? us : voices;
    const idxMap = { atis: 0, awos: 0, ground: 1, tower: 2, traffic1: 3, traffic2: 4 };
    return pool[(idxMap[role] || 0) % pool.length];
  }

  function stop() {
    if (activeTimer) {
      clearTimeout(activeTimer);
      activeTimer = null;
    }
    stopStaticBed();
    transmitting = false;
    if ("speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch (e) {}
    }
  }

  /**
   * Transmit an ATC/ATIS/CTAF call with VHF click + static bed + squelch tail.
   * Returns a Promise that resolves when transmission completes.
   */
  function speak({ text, role = "ground", realism = "guided", audioUrl = null, onStart = null, onEnd = null } = {}) {
    stop();
    const prof = ROLE_PROFILES[role] || ROLE_PROFILES.ground;

    // Future-ready hook: play a pre-recorded or AI-generated clip through a real Web Audio VHF filter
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
        if (activeTimer) {
          clearTimeout(activeTimer);
          activeTimer = null;
        }
        stopStaticBed();
        playSquelchTail(0.13);
        if (onEnd) onEnd();
        resolve();
      };

      if (muted || !("speechSynthesis" in window)) {
        // Estimate realistic reading/transmission duration when muted or headless
        const ms = Math.max(900, Math.min(4200, (text || "").length * 26));
        activeTimer = setTimeout(finish, ms);
        return;
      }

      try {
        const u = new SpeechSynthesisUtterance(text);
        const v = pickVoice(role);
        if (v) u.voice = v;
        u.lang = "en-US";
        u.rate = realism === "real" ? prof.rateReal : prof.rateClean;
        u.pitch = prof.pitch;
        u.volume = 0.95;

        // Safety timeout in case a mobile browser stalls onend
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
        src.connect(bp);
        bp.connect(comp);
        comp.connect(c.destination);
        src.onended = resolve;
        src.start();
      });
    } catch (e) {
      // ignore fallback errors
    } finally {
      transmitting = false;
      stopStaticBed();
      playSquelchTail(0.14);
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
    isTransmitting: () => transmitting,
    isMuted: () => muted,
    setMuted(m) {
      muted = Boolean(m);
      if (muted) stop();
    },
  };
}
