import {voiceParts,composeVoice} from "./voice-pack.js?v=9ca7760e36";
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
  let natural=false;
  let activeTimer = null;
  let cancelSpeech = null;
  let rankedVoices = [];
  let preferredVoiceName = "auto";
  let onVoicesReadyCbs = [];

  const ROLE_PROFILES = {
    pilot:    { rateClean: 1, rateReal: 1, pitch: 1, staticVol: 0.03, slot: 5 },
    atis:     { rateClean: 0.96, rateReal: 1.09, pitch: 0.95, staticVol: 0.042, slot: 0 },
    awos:     { rateClean: 0.94, rateReal: 1.04, pitch: 0.91, staticVol: 0.046, slot: 0 },
    ground:   { rateClean: 0.99, rateReal: 1.15, pitch: 0.98, staticVol: 0.032, slot: 1 },
    tower:    { rateClean: 1.01, rateReal: 1.19, pitch: 1.03, staticVol: 0.034, slot: 2 },
    departure:{ rateClean: 1.00, rateReal: 1.14, pitch: 0.98, staticVol: 0.035, slot: 6 },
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

  // iPadOS can identify as desktop Safari. On iOS, Web Audio in the default
  // session can follow the ringer switch even with a running output clock.
  const appleMobile = /iP(hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let enabled = false, usingMic = false;

  function selectSession() {
    if (!appleMobile) return;
    try {
      const session = navigator.audioSession;
      // Let the OS manage the input route during dictation. A permanent
      // play-and-record session can leave subsequent calls on the receiver.
      const type = enabled && !usingMic && !muted && !document.hidden ? "playback" : "auto";
      if (session && session.type !== type) session.type = type;
    } catch {} // Older versions of Safari have no writable Audio Session API.
  }

  function resumeOutput() {
    if (!ctx || muted || usingMic || document.hidden) return;
    if (ctx.state === "suspended" || ctx.state === "interrupted") {
      try { ctx.resume().catch(() => {}); } catch {}
    }
  }

  function setMicActive(active) {
    if (usingMic === active) return;
    usingMic = active;
    selectSession();
    if (!active) resumeOutput();
  }

  function restoreOutput() {
    if (!enabled) return;
    selectSession();
    resumeOutput();
  }
  document.addEventListener("visibilitychange", restoreOutput);
  window.addEventListener("pageshow", restoreOutput);
  window.addEventListener("focus", restoreOutput);

  function ensureCtx() {
    if (!ctx || ctx.state === "closed") {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch { return null; }
      const len = ctx.sampleRate * 2;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    resumeOutput();
    return ctx;
  }

  // In WebKit the first tap can return from resume() before the context
  // transitions to running. Give it time, including after a microphone handoff.
  function waitForOutput(c, signal) {
    if (c.state === "running") return Promise.resolve();
    return new Promise((resolve, reject) => {
      function finish(ok) {
        clearTimeout(timer);
        c.removeEventListener("statechange", check);
        signal.removeEventListener("abort", fail);
        if (ok) resolve(); else reject(new Error("Audio output unavailable"));
      }
      function fail() { finish(false); }
      function check() {
        if (c.state === "running") finish(true);
        else if (c.state === "closed") fail();
      }
      const timer = setTimeout(() => finish(c.state === "running"), 1500);
      c.addEventListener("statechange", check);
      signal.addEventListener("abort", fail);
      if (signal.aborted) return fail();
      resumeOutput();
      check();
    });
  }

  // iOS Safari and Android Chrome only allow speech after a speak() that happens inside a tap.
  // unlock() must be called from a user gesture (Start, Test, any button): it resumes WebAudio and
  // speaks a silent utterance once so later ATC transmissions (fired from timers) are allowed to play.
  let speechUnlocked = false;
  let unlockPending = false; // the silent unlock utterance must never be cancelled, or iOS stays locked
  function unlock() {
    enabled = true;
    selectSession();
    try {
      const prime = !ctx || ctx.state !== "running";
      const c = ensureCtx();
      if (appleMobile && prime && c && !muted && !usingMic) {
        // Start a source in the tap itself, before any clip fetch or decode.
        const source = c.createBufferSource();
        source.buffer = c.createBuffer(1, 1, c.sampleRate);
        source.connect(c.destination);
        source.start();
      }
    } catch {}
    if (speechUnlocked || !("speechSynthesis" in window)) return;
    speechUnlocked = true;
    try {
      const u = new SpeechSynthesisUtterance(" ");
      u.volume = 0;
      u.rate = 2;
      unlockPending = true;
      u.onend = u.onerror = () => { unlockPending = false; };
      setTimeout(() => { unlockPending = false; }, 1500);
      window.speechSynthesis.speak(u);
    } catch (e) {}
    if (!rankedVoices.length) pollVoices();
  }

  // Some browsers (iOS) never fire voiceschanged; poll getVoices() for a few seconds instead.
  let pollTimer = null;
  function pollVoices() {
    if (pollTimer || !("speechSynthesis" in window)) return;
    let tries = 0;
    pollTimer = setInterval(() => {
      tries++;
      loadVoices();
      if (rankedVoices.length || tries > 20) { clearInterval(pollTimer); pollTimer = null; }
    }, 250);
  }
  pollVoices();

  function makeBandpass(c, freq = 1350, q = 1.1) {
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = freq;
    bp.Q.value = q;
    return bp;
  }

  // Squelch opens before speech. Narrow the passband and level the voice
  // before adding receiver hiss, so hiss never drives the compressor.
  function radioChannel(c,source,output) {
    const filter=(type,hz,q,gain=0)=>{
      const f=c.createBiquadFilter();
      f.type=type;
      f.frequency.value=hz;
      f.Q.value=q;
      f.gain.value=gain;
      return f;
    };
    const compressor=c.createDynamicsCompressor();
    compressor.threshold.value=-29;
    compressor.knee.value=9;
    compressor.ratio.value=6;
    compressor.attack.value=.004;
    compressor.release.value=.115;
    const level=c.createGain();
    level.gain.value=2.3;
    const saturation=c.createWaveShaper();
    saturation.curve=Float32Array.from({length:513},(_,i)=>.32*Math.tanh(1.45*(i/256-1)));
    const chain=[source,filter("highpass",320,.72),filter("peaking",1850,.85,3.5),
      compressor,level,saturation,filter("lowpass",3150,.72),filter("lowpass",3350,.72),output];
    for(let i=1;i<chain.length;i++)chain[i-1].connect(chain[i]);
  }

  function playKeyDown(volume=1) {
    if (muted) return;
    const c = ensureCtx();
    if (!c || !noiseBuf) return;
    const now = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const bp = makeBandpass(c, 1900, 2.2);
    const g = c.createGain();
    g.gain.setValueAtTime(0.23*volume, now);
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

  let speechSeq = 0;
  function stop() {
    speechSeq++;
    cancelSpeech?.();
    cancelSpeech=null;
    if (activeTimer) { clearTimeout(activeTimer); activeTimer = null; }
    stopStaticBed();
    transmitting = false;
    if ("speechSynthesis" in window) {
      // Only cancel when something is queued: iOS drops the next utterance after a needless cancel().
      try {
        const ss = window.speechSynthesis;
        if ((ss.speaking || ss.pending) && !unlockPending) ss.cancel();
      } catch (e) {}
    }
  }

  // Split long transmissions into short sentences: Chrome cuts utterances off after ~15 s and
  // iOS sometimes stalls on long ones.
  function chunkText(text) {
    const parts = String(text || "").split(/(?<=[.!?])\s+/).filter(Boolean);
    const out = [];
    for (const p of parts) {
      if (p.length <= 170) { out.push(p); continue; }
      let cur = "";
      for (const piece of p.split(/,\s*/)) {
        if ((cur + ", " + piece).length > 170 && cur) { out.push(cur); cur = piece; }
        else cur = cur ? `${cur}, ${piece}` : piece;
      }
      if (cur) out.push(cur);
    }
    return out.length ? out : [String(text || "")];
  }

  let lastSpeechOk = null; // null = unknown, true = a voice started, false = no voice played
  function speak({ volume=1,speed=1, clean=false, text, role = "ground", realism = "guided", audioUrl = null, onStart = null, onEnd = null, onNoVoice = null } = {}) {
    const wasSpeaking = !unlockPending && "speechSynthesis" in window && (window.speechSynthesis.speaking || window.speechSynthesis.pending);
    stop();
    const mySeq = speechSeq;
    selectSession();
    const prof = ROLE_PROFILES[role] || ROLE_PROFILES.ground;

    const clip=natural && audioUrl!==false ? voiceParts(text,role) : null;
    if (clip && !muted) {
      const fallback=()=>speak({volume,speed,clean,text,role,realism,audioUrl:false,onStart,onEnd,onNoVoice});
      return playNatural(clip,prof,{volume,speed,clean,realism,onStart,onEnd,onNoVoice},fallback);
    }

    return new Promise((resolve) => {
      transmitting = true;
      if (onStart) onStart();
      // The radio-static graph must never block speech: any WebAudio failure is ignored.
      try { if(!clean && volume) { playKeyDown(volume); startStaticBed(prof.staticVol*volume); } } catch (e) {}

      let done = false;
      const finish = (spoken = true) => {
        if (done) return;
        done = true;
        cancelSpeech=null;
        if (mySeq === speechSeq) transmitting = false;
        if (activeTimer) { clearTimeout(activeTimer); activeTimer = null; }
        try { stopStaticBed(); if(!clean && volume)playSquelchTail(.15*volume); } catch (e) {}
        if (onEnd) onEnd();
        resolve({ spoken });
      };

      // Resolve waiters even when the browser never fires onend after cancel().
      cancelSpeech=()=>{done=true;resolve({spoken:false,cancelled:true})};
      if (muted || !("speechSynthesis" in window)) {
        const ms = Math.max(900, Math.min(4200, (text || "").length * 26));
        activeTimer = setTimeout(() => finish(false), ms);
        if (!muted && onNoVoice) onNoVoice("unsupported");
        return;
      }

      const chunks = chunkText(text);
      let started = false;
      let retriedDefault = false;
      const v = pickVoice(role);
      const isNatural = v && (NATURAL_BONUS.test(v.name) || GOOGLE_BONUS.test(v.name));
      const safetyMs = Math.max(4500, (text || "").length * 115 / speed);
      activeTimer = setTimeout(() => finish(started), safetyMs);

      // If no voice has started after 2.5 s, assume the browser blocked it (common on iOS).
      const startWatch = setTimeout(() => {
        if (!started && !done && mySeq === speechSeq) {
          lastSpeechOk = false;
          if (onNoVoice) onNoVoice("blocked");
        }
      }, 2500);

      const sayChunk = (i, useVoice) => {
        if (done || mySeq !== speechSeq) return;
        if (i >= chunks.length) { clearTimeout(startWatch); finish(true); return; }
        try {
          const u = new SpeechSynthesisUtterance(chunks[i]);
          if (useVoice && v) { u.voice = v; u.lang = v.lang || "en-US"; } else { u.lang = "en-US"; }
          u.rate = speed * (realism === "real" ? prof.rateReal : prof.rateClean);
          u.pitch = isNatural ? 1.0 + (prof.pitch - 1.0) * 0.35 : prof.pitch;
          u.volume = volume;
          u.onstart = () => { started = true; lastSpeechOk = true; };
          u.onend = () => sayChunk(i + 1, useVoice);
          u.onerror = (ev) => {
            const err = ev && ev.error;
            if (done || mySeq!==speechSeq) return;
            if (err === "interrupted" || err === "canceled") return finish(false);
            // A chosen voice that isn't installed fails instantly on some Android phones: retry with the default voice.
            if (!started && useVoice && v && !retriedDefault) { retriedDefault = true; sayChunk(i, false); return; }
            lastSpeechOk = false;
            onNoVoice?.(err || "error");
            finish(false);
          };
          window.speechSynthesis.speak(u);
          // Chrome and Safari can leave the queue paused after a tab switch.
          try { if (window.speechSynthesis.paused) window.speechSynthesis.resume(); } catch (e) {}
        } catch (e) {
          clearTimeout(startWatch);
          lastSpeechOk = false;
          onNoVoice?.("error");
          finish(false);
        }
      };
      // Safari drops an utterance queued in the same tick as cancel(): wait a moment if we just cancelled.
      if (wasSpeaking) setTimeout(() => sayChunk(0, true), 80);
      else sayChunk(0, true);
    });
  }

  function playNatural(clip,prof,options,fallback) {
    const c=ensureCtx();
    if (!c) return fallback();
    const {volume,speed,clean,realism,onStart,onEnd,onNoVoice}=options;
    const abort=new AbortController();
    transmitting=true;
    return new Promise(resolve=>{
      let source=null,done=false;
      const stopSource=()=>{
        if(source) {source.onended=null;try{source.stop()}catch{}}
      };
      const release=()=>{
        done=true;
        cancelSpeech=null;
        transmitting=false;
        clearTimeout(activeTimer);
        activeTimer=null;
        stopStaticBed();
      };
      cancelSpeech=()=>{
        abort.abort();
        stopSource();
        release();
        resolve({spoken:false,cancelled:true});
      };
      const fail=()=>{
        if(done)return;
        abort.abort();
        stopSource();
        release();
        resolve(fallback());
      };
      activeTimer=setTimeout(fail,4500);
      Promise.all([composeVoice(c,clip,abort.signal),waitForOutput(c,abort.signal)])
        .then(async ([buf])=>{
          if(done)return;
          // A tab switch or mic takeover can interrupt output during decode.
          if(c.state!=="running") await waitForOutput(c,abort.signal);
          if(done) return;
          clearTimeout(activeTimer);
          activeTimer=null;
          const gain=c.createGain();
          gain.gain.value=volume;
          gain.connect(c.destination);
          source=c.createBufferSource();
          source.buffer=buf;
          source.playbackRate.value=Math.min(1.28,Math.max(.78,speed*(realism==="real"?1.07:1)));
          if(clean) source.connect(gain);
          else radioChannel(c,source,gain);
          source.onended=()=>{
            if(done)return;
            release();
            lastSpeechOk=true;
            if(!clean && volume)playSquelchTail(.17*volume);
            onEnd?.();resolve({spoken:true});
          };
          source.start(c.currentTime+(clean?0:.055));
          // An interrupted device can stop advancing without firing onended.
          // Never leave the radio busy forever or replay a partial call over itself.
          let clock=c.currentTime,stalled=false;
          const watch=()=>{
            if(done)return;
            const stuck=!document.hidden && c.currentTime===clock;
            if(stuck && stalled) {
              stopSource();
              release();
              lastSpeechOk=false;
              onNoVoice?.("interrupted");
              onEnd?.();
              resolve({spoken:false});
              return;
            }
            if(stuck) resumeOutput();
            stalled=stuck;
            clock=c.currentTime;
            activeTimer=setTimeout(watch,1500);
          };
          activeTimer=setTimeout(watch,1500);
          onStart?.();
          if(!clean && volume){
            playKeyDown(volume);
            startStaticBed(prof.staticVol*volume);
          }
        }).catch(fail);
    });
  }

  return {
    unlock,
    setMicActive,
    needsTap: () => appleMobile && !enabled && !muted,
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
    setNatural:enabled=>{natural=enabled},
    setPreferredVoice: (name) => { preferredVoiceName = name || "auto"; },
    getPreferredVoice: () => preferredVoiceName,
    isTransmitting: () => transmitting,
    speechStatus: () => lastSpeechOk,
    speechSupported: () => "speechSynthesis" in window,
    isMuted: () => muted,
    setMuted(m) {
      muted = Boolean(m);
      if (muted) stop();
      restoreOutput();
    },
  };
}
