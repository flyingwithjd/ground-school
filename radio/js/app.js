// Squawk School Radio Trainer — Main Application Controller (v2).
// Features: smooth in-place mission filtering (no scroll jump), Random Flight Generator,
// natural multi-voice ATC/traffic selector, element-by-element evaluation checklist,
// Retry Call button on every call, exact HUD altitudes, and ambient frequency chatter.

import { whenUnlocked } from "../../js/gate.js?v=92b6a62952";
import { esc } from "../../js/core/util.js?v=92b6a62952";
import { AIRPORTS, randomWeather } from "../data/airports.js?v=92b6a62952";
import { MISSION_CATALOG, generateRandomMission, pickAmbientChatter } from "../data/missions.js?v=92b6a62952";
import { AIRCRAFT_TYPES, buildCallsign, randomTail, sanitizeTail } from "./callsign.js?v=92b6a62952";
import { createRadioAudio } from "./audio.js?v=92b6a62952";
import { evaluateTransmission, createSpeechRecognizer } from "./evaluator.js?v=92b6a62952";
import { createAirportScene } from "./scene3d.js?v=92b6a62952";
import { createAirportDiagram } from "./diagram.js?v=92b6a62952";

const STORE_KEY = "sqs.radio.v1";

const SLANG_REFERENCE = [
  {
    hear: `"Contact ground point niner"`,
    mean: `Shorthand for 121.9 MHz. Ground frequencies almost always start with 121, so Tower often drops "one two one".`,
    reply: `Good reply: "Ground point niner, Skyhawk 2SP" (or "121.9, 2SP")`,
  },
  {
    hear: `"Contact tower nineteen-one"`,
    mean: `Shorthand for 119.1 MHz — drops the leading "one" and "point". Very common at busy Class D/C airports.`,
    reply: `Good reply: "Tower nineteen-one, 2SP" — tune 119.1 before calling.`,
  },
  {
    hear: `"Cleared for the option"`,
    mean: `Tower lets you choose touch-and-go, stop-and-go, low approach, full stop, or missed approach — super handy for pattern training.`,
    reply: `Good reply: "Runway 27, cleared for the option, 2SP"`,
  },
  {
    hear: `"Extend downwind, I'll call your base"`,
    mean: `Keep flying downwind past your normal base turn so Tower can sequence traffic ahead of you. Do NOT turn base until told.`,
    reply: `Good reply: "Extend downwind, 2SP" (add "traffic in sight" or "looking")`,
  },
  {
    hear: `"No delay across Runway 18"`,
    mean: `Don't dawdle — keep moving steadily across the runway because traffic is inbound or waiting. Still look both ways!`,
    reply: `Good reply: "Cross Runway 18, no delay, 2SP"`,
  },
  {
    hear: `"Clear of the active" / "With the numbers"`,
    mean: `Real-world pilot slang you'll hear on CTAF & Ground — avoid copying it! Always say the actual runway number and ATIS letter.`,
    reply: `Better habit: "Clear of Runway 32" and "with Information Bravo"`,
  },
];

function loadStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        tail: sanitizeTail(parsed.tail || "N172SP"),
        type: parsed.type || "Skyhawk",
        realism: parsed.realism === "real" ? "real" : "guided",
        inputMode: parsed.inputMode === "voice" ? "voice" : "builder",
        filter: parsed.filter || "all",
        voice: parsed.voice || "auto",
        missions: parsed.missions || {},
      };
    }
  } catch (e) {}
  return {
    tail: "N172SP",
    type: "Skyhawk",
    realism: "guided",
    inputMode: "builder",
    filter: "all",
    voice: "auto",
    missions: {},
  };
}

function saveStore(st) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(st));
  } catch (e) {}
}

function shuffleWithSeed(arr, seedStr) {
  const out = [...arr];
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  for (let i = out.length - 1; i > 0; i--) {
    h ^= h << 13; h ^= h >>> 17; h ^= h << 5;
    const j = Math.abs(h) % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const main = document.getElementById("radio-main");
const hubBtn = document.getElementById("rd-hub-btn");
const muteBtn = document.getElementById("rd-mute-btn");
const brandLink = document.getElementById("rd-brand-link");
const toastEl = document.getElementById("toast");

const audio = createRadioAudio();
const recognizer = createSpeechRecognizer();
const store = loadStore();
audio.setPreferredVoice(store.voice);

let activeCleanup = null;
let toastTimer = null;

function showToast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
}

function setMutedUI() {
  const m = audio.isMuted();
  muteBtn.textContent = m ? "Muted" : "Audio";
  muteBtn.setAttribute("aria-pressed", m ? "true" : "false");
}
muteBtn.addEventListener("click", () => {
  audio.unlock();
  audio.setMuted(!audio.isMuted());
  setMutedUI();
});

hubBtn.addEventListener("click", () => renderHub());
brandLink.addEventListener("click", (e) => {
  e.preventDefault();
  renderHub();
});

function clearActive() {
  audio.stop();
  recognizer.stop();
  if (activeCleanup) {
    try { activeCleanup(); } catch (e) {}
    activeCleanup = null;
  }
}

// ==================== HUB VIEW ====================
function renderHub() {
  clearActive();
  hubBtn.hidden = true;
  document.title = "Radio Trainer · Squawk School";
  window.scrollTo({ top: 0, behavior: "instant" });

  const completedCount = MISSION_CATALOG.filter((m) => store.missions[m.id]?.done).length;

  main.innerHTML = `
    <div class="rd-hub">
      <section class="rd-hero">
        <span class="label">Squawk School · Radio Trainer · ${completedCount}/${MISSION_CATALOG.length} missions flown</span>
        <h1 class="ul">Talk the taxiways.</h1>
        <p>Practice real-world aviation radio calls across towered and non-towered airports — taxi in 3D, tune COM1, copy clearances, read back hold-short instructions, and hear what frequencies actually sound like.</p>
      </section>

      <div class="rd-setup">
        <section aria-label="Aircraft callsign">
          <span class="label">Your aircraft callsign</span>
          <div class="rd-cs-row">
            <select class="rd-cs-select" id="rd-cs-type" aria-label="Aircraft type">
              ${AIRCRAFT_TYPES.map((t) => `<option value="${esc(t.id)}" ${t.id === store.type ? "selected" : ""}>${esc(t.label)}</option>`).join("")}
            </select>
            <input class="rd-cs-input" id="rd-cs-tail" value="${esc(store.tail)}" maxlength="6" autocapitalize="characters" autocorrect="off" spellcheck="false" aria-label="Tail number" placeholder="N172SP">
            <button type="button" class="rd-cs-rand" id="rd-cs-rand">Random tail</button>
          </div>
          <div class="rd-cs-preview" id="rd-cs-preview"></div>
        </section>

        <section aria-label="Realism and voice">
          <span class="label">ATC cadence, slang &amp; voices</span>
          <div class="chips" role="group" aria-label="Realism mode">
            <button type="button" class="chip ${store.realism === "guided" ? "on" : ""}" data-realism="guided">Guided · Clean AIM</button>
            <button type="button" class="chip ${store.realism === "real" ? "on" : ""}" data-realism="real">Real-World · Fast &amp; Slang</button>
          </div>
          <p class="rd-realism-desc" id="rd-realism-desc"></p>
          <div class="rd-voice-row">
            <select class="rd-voice-select" id="rd-voice-sel" aria-label="ATC voice"></select>
            <button type="button" class="rd-mini-btn" id="rd-voice-test">Test ATC</button>
          </div>
        </section>
      </div>

      <section class="rd-gen" aria-label="Random flight generator">
        <div class="rd-gen-copy">
          <span class="label acc">Dynamic scenario generator</span>
          <h3>Generate a random live flight</h3>
          <p>Unscripted ATIS, randomized inbound altitudes, surprise hold-short or go-around twists, and multi-voice pattern traffic — different every single run.</p>
        </div>
        <div class="rd-gen-acts">
          <button type="button" class="btn pri" data-gen="any">Surprise Me →</button>
          <button type="button" class="btn" data-gen="towered">Random Towered</button>
          <button type="button" class="btn" data-gen="nontowered">Random Non-Towered</button>
        </div>
      </section>

      <div class="rd-filterbar">
        <div class="chips" role="group" aria-label="Filter missions">
          <button type="button" class="chip ${store.filter === "all" ? "on" : ""}" data-filter="all">All (${MISSION_CATALOG.length})</button>
          <button type="button" class="chip ${store.filter === "towered" ? "on" : ""}" data-filter="towered">Towered · KSQK (4)</button>
          <button type="button" class="chip ${store.filter === "nontowered" ? "on" : ""}" data-filter="nontowered">Non-Towered · KCDC (3)</button>
        </div>
        <span class="mono faint">Voice PTT + Tap-to-Build · Works on phone, tablet &amp; desktop</span>
      </div>

      <div class="rd-missions" id="rd-missions-grid"></div>

      <section class="rd-slang-sec">
        <div class="list-head">
          <span class="label">Real-world radio decoder · What you'll actually hear</span>
          <span class="pct">AIM + Cockpit reality</span>
        </div>
        <div class="rd-slang-grid">
          ${SLANG_REFERENCE.map((s) => `
            <div class="rd-slang-item">
              <div class="rd-slang-hear">${esc(s.hear)}</div>
              <div class="rd-slang-mean">${esc(s.mean)}</div>
              <div class="rd-slang-reply">${esc(s.reply)}</div>
            </div>
          `).join("")}
        </div>
      </section>
    </div>
  `;

  const tailInput = main.querySelector("#rd-cs-tail");
  const typeSelect = main.querySelector("#rd-cs-type");
  const randBtn = main.querySelector("#rd-cs-rand");
  const previewEl = main.querySelector("#rd-cs-preview");
  const realismDesc = main.querySelector("#rd-realism-desc");
  const missionsGrid = main.querySelector("#rd-missions-grid");
  const voiceSel = main.querySelector("#rd-voice-sel");
  const voiceTest = main.querySelector("#rd-voice-test");

  function populateVoices() {
    const list = audio.getRankedVoices();
    voiceSel.innerHTML = `<option value="auto">Auto (Best natural multi-voice)</option>` +
      list.map((v) => `<option value="${esc(v.name)}" ${v.name === store.voice ? "selected" : ""}>${esc(v.name)} (${esc(v.lang)})</option>`).join("");
    if (store.voice !== "auto" && !list.some((v) => v.name === store.voice)) {
      voiceSel.value = "auto";
    }
  }
  populateVoices();
  audio.onVoicesReady(() => {
    if (main.contains(voiceSel)) populateVoices();
  });

  voiceSel.addEventListener("change", () => {
    store.voice = voiceSel.value;
    audio.setPreferredVoice(store.voice);
    saveStore(store);
  });

  voiceTest.addEventListener("click", () => {
    audio.unlock();
    const c = buildCallsign(store.tail, store.type);
    audio.speak({
      text: `${c.abbrevTts}, Squawk Tower, Runway two seven, cleared for takeoff, wind two six zero at eight.`,
      role: "tower",
      realism: store.realism,
    });
  });

  function refreshCallsignPreview() {
    const c = buildCallsign(store.tail, store.type);
    previewEl.innerHTML = `
      <span class="mono">Initial call (full · AIM 4-2-4)</span>
      <div><b>"${esc(c.fullSpoken)}"</b></div>
      <div>After ATC abbreviates: <b>"${esc(c.abbrevSpoken)}"</b></div>
    `;
  }

  function refreshRealismDesc() {
    realismDesc.textContent =
      store.realism === "real"
        ? `Faster multi-voice ATC & traffic chatter, shorthand frequencies ("nineteen-one", "point niner"), hidden transcript until you tap Show text, and no blue taxi guide.`
        : `Calm ATC cadence, full spoken frequencies, live transcript shown on screen, and glowing blue taxi guidance path on the 3D airport and diagram.`;
  }

  // Smooth in-place mission grid update (ZERO page refresh, ZERO scroll jump!)
  function renderMissionGrid() {
    const filtered = MISSION_CATALOG.filter((m) =>
      store.filter === "all" ? true : m.kind === store.filter
    );
    missionsGrid.innerHTML = filtered.map((m) => {
      const hist = store.missions[m.id];
      const statTxt = hist?.done
        ? `Flown · Best ${hist.bestScore}%${hist.clean ? " · 0 incursions" : ""}`
        : `${m.level} · ${m.duration}`;
      return `
        <button type="button" class="rd-mcard" data-mission="${esc(m.id)}">
          <div class="rd-mhead">
            <span class="tag ${m.kind === "towered" ? "acc" : ""}">${esc(m.badge)}</span>
            <span class="mono faint">${esc(m.airportId)}</span>
          </div>
          <h3>${esc(m.title)}</h3>
          <p>${esc(m.short)}</p>
          <div class="rd-skills">
            ${m.skills.map((s) => `<span class="rd-skill">${esc(s)}</span>`).join("")}
          </div>
          <div class="rd-mfoot">
            <span class="rd-mstat ${hist?.done ? "done" : ""}">${esc(statTxt)}</span>
            <span class="rd-mgo">Start mission →</span>
          </div>
        </button>
      `;
    }).join("");

    missionsGrid.querySelectorAll("[data-mission]").forEach((card) => {
      card.addEventListener("click", () => {
        audio.unlock();
        const meta = MISSION_CATALOG.find((x) => x.id === card.dataset.mission);
        if (meta) startMission(meta);
      });
    });
  }

  refreshCallsignPreview();
  refreshRealismDesc();
  renderMissionGrid();

  tailInput.addEventListener("input", () => {
    const raw = tailInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
    tailInput.value = raw;
    if (raw.length >= 3) {
      store.tail = sanitizeTail(raw);
      saveStore(store);
      refreshCallsignPreview();
    }
  });
  tailInput.addEventListener("blur", () => {
    store.tail = sanitizeTail(tailInput.value);
    tailInput.value = store.tail;
    saveStore(store);
    refreshCallsignPreview();
  });

  typeSelect.addEventListener("change", () => {
    store.type = typeSelect.value;
    saveStore(store);
    refreshCallsignPreview();
  });

  randBtn.addEventListener("click", () => {
    store.tail = randomTail(store.tail);
    tailInput.value = store.tail;
    saveStore(store);
    refreshCallsignPreview();
    showToast(`Callsign set to ${store.tail}`);
  });

  main.querySelectorAll("[data-realism]").forEach((btn) => {
    btn.addEventListener("click", () => {
      store.realism = btn.dataset.realism;
      saveStore(store);
      main.querySelectorAll("[data-realism]").forEach((b) => b.classList.toggle("on", b === btn));
      refreshRealismDesc();
    });
  });

  // In-place filter update — preserves scroll position seamlessly!
  main.querySelectorAll("[data-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      store.filter = btn.dataset.filter;
      saveStore(store);
      main.querySelectorAll("[data-filter]").forEach((b) => b.classList.toggle("on", b === btn));
      renderMissionGrid();
    });
  });

  // Dynamic Random Flight Generator buttons
  main.querySelectorAll("[data-gen]").forEach((btn) => {
    btn.addEventListener("click", () => {
      audio.unlock();
      const scope = btn.dataset.gen;
      const randomMeta = generateRandomMission(scope);
      randomMeta.randomScope = scope;
      startMission(randomMeta);
    });
  });
}

// ==================== ACTIVE MISSION COCKPIT ====================
function startMission(meta) {
  clearActive();
  if (!meta) return renderHub();

  const airport = AIRPORTS[meta.airportId];
  const callsign = buildCallsign(store.tail, store.type);
  const weather = randomWeather(meta.airportId);
  const run = meta.build(callsign, weather, store.realism);

  hubBtn.hidden = false;
  document.title = `${meta.title} · Radio · Squawk School`;
  window.scrollTo({ top: 0, behavior: "instant" });

  const state = {
    stepIdx: 0,
    nodeId: run.startNode,
    activeFreq: run.startFreq,
    abbrevAllowed: false,
    viewMode: "chase",
    showTranscript: store.realism !== "real",
    showHint: false,
    lastAtc: null,
    atcAlert: false,
    feedback: null, // { kind, title, body, checklist, tips }
    radioLog: [],
    selectedSlots: {},
    voiceDraft: "",
    pttLive: false,
    moving: false,
    scores: [],
    incursions: 0,
    tipsCollected: new Set(),
    freqWarning: null,
    waitingForContinue: false,
    pendingAtcReply: null,
  };

  const freqEntries = Object.entries(airport.freqs);
  main.innerHTML = `
    <div class="rd-sim">
      <div class="rd-left">
        <div class="rd-combar" aria-label="COM1 Radio">
          <div class="rd-com-left">
            <span class="rd-com-led" id="rd-led"></span>
            <span class="rd-com-active" id="rd-com-active">COM1 ${esc(state.activeFreq)}</span>
          </div>
          <div class="rd-freqs" id="rd-freqs">
            ${freqEntries.map(([key, f]) => `
              <button type="button" class="rd-freq-btn ${f.freq === state.activeFreq ? "on" : ""}" data-freq="${esc(f.freq)}" data-fkey="${esc(key)}">
                <span>${esc(f.short)}</span><b>${esc(f.freq)}</b>
              </button>
            `).join("")}
          </div>
        </div>

        <div class="rd-stagewrap" id="rd-stagewrap">
          <div class="rd-stage3d" id="rd-stage3d"></div>
          <div class="rd-stagediag" id="rd-stagediag" hidden></div>

          <div class="rd-hud-tl">
            <span class="rd-hud-apt">${esc(airport.id)} · ${esc(airport.name)} · ${esc(callsign.displayFull)}</span>
            <span class="rd-hud-pos" id="rd-hud-pos"></span>
          </div>
          <div class="rd-hud-tr" id="rd-hud-tr"></div>

          <div class="rd-hud-bl" role="group" aria-label="Camera view">
            <button type="button" class="rd-cam-btn on" data-cam="chase">3D Chase</button>
            <button type="button" class="rd-cam-btn" data-cam="cockpit">Cockpit</button>
            <button type="button" class="rd-cam-btn" data-cam="overhead">Overhead</button>
            <button type="button" class="rd-cam-btn" data-cam="diagram">Diagram</button>
          </div>

          <div class="rd-minidiag" id="rd-minidiag" title="Tap to open full airport diagram"></div>
        </div>

        <div class="rd-progstrip">
          <div class="rd-progbar"><i id="rd-progfill" style="width:0%"></i></div>
          <span class="rd-progtxt" id="rd-progtxt">Step 1 / ${run.steps.length}</span>
        </div>
      </div>

      <div class="rd-right">
        <div class="rd-card rd-atc" id="rd-atc-box" hidden></div>
        <div class="rd-card" id="rd-task-box"></div>

        <details class="rd-drawer" id="rd-kb-drawer">
          <summary><span>Kneeboard scratchpad</span><span class="faint">ATIS · RWY · TAXI · HOLD</span></summary>
          <div class="rd-drawer-body">
            <div class="rd-kb-grid">
              <div class="rd-kb-cell"><label for="kb-atis">ATIS</label><input id="kb-atis" maxlength="6" placeholder="${airport.type === "towered" ? "B" : "AWOS"}"></div>
              <div class="rd-kb-cell"><label for="kb-rwy">RWY</label><input id="kb-rwy" maxlength="5" placeholder="${esc(airport.activeRunway)}"></div>
              <div class="rd-kb-cell"><label for="kb-taxi">TAXI</label><input id="kb-taxi" maxlength="10" placeholder="A"></div>
              <div class="rd-kb-cell"><label for="kb-hold">HOLD</label><input id="kb-hold" maxlength="6" placeholder="18"></div>
              <div class="rd-kb-cell"><label for="kb-freq">NEXT</label><input id="kb-freq" maxlength="7" placeholder="${airport.type === "towered" ? "119.1" : "122.8"}"></div>
            </div>
          </div>
        </details>

        <details class="rd-drawer" id="rd-log-drawer">
          <summary><span>Radio log</span><span id="rd-log-count" class="faint">0 calls</span></summary>
          <div class="rd-drawer-body">
            <div class="rd-loglist" id="rd-loglist"></div>
          </div>
        </details>
      </div>
    </div>
  `;

  const stage3dEl = main.querySelector("#rd-stage3d");
  const stageDiagEl = main.querySelector("#rd-stagediag");
  const miniDiagEl = main.querySelector("#rd-minidiag");
  const hudPosEl = main.querySelector("#rd-hud-pos");
  const hudTrEl = main.querySelector("#rd-hud-tr");
  const ledEl = main.querySelector("#rd-led");
  const comActiveEl = main.querySelector("#rd-com-active");
  const progFillEl = main.querySelector("#rd-progfill");
  const progTxtEl = main.querySelector("#rd-progtxt");
  const atcBoxEl = main.querySelector("#rd-atc-box");
  const taskBoxEl = main.querySelector("#rd-task-box");
  const logListEl = main.querySelector("#rd-loglist");
  const logCountEl = main.querySelector("#rd-log-count");

  const scene3d = createAirportScene(stage3dEl, airport, weather);
  const fullDiag = createAirportDiagram(stageDiagEl, airport);
  const miniDiag = createAirportDiagram(miniDiagEl, airport);

  scene3d.placeAtNode(state.nodeId);
  scene3d.setTraffic(run.initialTraffic || []);
  fullDiag.setTraffic(run.initialTraffic || []);
  miniDiag.setTraffic(run.initialTraffic || []);

  function computeDisplayAlt(sceneState) {
    const node = airport.nodes[state.nodeId];
    if (!sceneState.moving && node) {
      if (run.altitudeOverride && run.altitudeOverride[state.nodeId] != null) {
        return run.altitudeOverride[state.nodeId];
      }
      if (node.altFt != null) return node.altFt;
      if (node.ground) return airport.elevation;
    }
    return sceneState.onGround ? airport.elevation : Math.round(airport.elevation + sceneState.y * 22);
  }

  const syncInterval = setInterval(() => {
    const s = scene3d.getState();
    fullDiag.updateOwnship(s.x, s.z, s.hdg);
    miniDiag.updateOwnship(s.x, s.z, s.hdg);
    const altFt = computeDisplayAlt(s);
    const hdgStr = String(Math.round(((s.hdg % 360) + 360) % 360) || 360).padStart(3, "0");
    hudTrEl.textContent = `HDG ${hdgStr}° · ${altFt.toLocaleString()} FT`;
  }, 110);

  function updateNodeHud() {
    const n = airport.nodes[state.nodeId];
    hudPosEl.textContent = n ? n.area : "";
    const s = scene3d.getState();
    fullDiag.updateOwnship(s.x, s.z, s.hdg);
    miniDiag.updateOwnship(s.x, s.z, s.hdg);
  }
  updateNodeHud();

  function setView(mode) {
    state.viewMode = mode;
    const isDiag = mode === "diagram";
    stageDiagEl.hidden = !isDiag;
    miniDiagEl.hidden = isDiag;
    if (!isDiag) scene3d.setCamMode(mode);
    main.querySelectorAll("[data-cam]").forEach((b) => b.classList.toggle("on", b.dataset.cam === mode));
  }
  main.querySelectorAll("[data-cam]").forEach((b) => {
    b.addEventListener("click", () => setView(b.dataset.cam));
  });
  miniDiagEl.addEventListener("click", () => setView("diagram"));

  function getFreqMeta(freq) {
    return Object.values(airport.freqs).find((f) => f.freq === freq);
  }
  function getFreqKeyByFreq(freq) {
    const entry = Object.entries(airport.freqs).find(([, f]) => f.freq === freq);
    return entry ? entry[0] : null;
  }

  function tuneFreq(freq, { quiet = false } = {}) {
    state.activeFreq = freq;
    state.freqWarning = null;
    const fm = getFreqMeta(freq);
    comActiveEl.innerHTML = `COM1 ${esc(freq)} <small>${esc(fm ? fm.short : "")}</small>`;
    main.querySelectorAll(".rd-freq-btn").forEach((b) => {
      b.classList.toggle("on", b.dataset.freq === freq);
      b.classList.remove("need");
    });
    if (!quiet) {
      audio.playKeyDown();
      showToast(`COM1 tuned to ${freq} (${fm ? fm.label : ""})`);
    }
    const step = currentStep();
    if (step && step.kind === "listen" && airport.freqs[step.freqKey]?.freq === freq && !state.lastAtc) {
      playBroadcast(step.broadcast);
    }
    renderTask();
  }
  main.querySelectorAll(".rd-freq-btn").forEach((b) => {
    b.addEventListener("click", () => {
      audio.unlock();
      tuneFreq(b.dataset.freq);
    });
  });

  function currentStep() {
    return run.steps[state.stepIdx] || null;
  }

  function addLog(who, text, kind = "atc") {
    state.radioLog.unshift({ who, text, kind });
    logCountEl.textContent = `${state.radioLog.length} call${state.radioLog.length === 1 ? "" : "s"}`;
    logListEl.innerHTML = state.radioLog
      .map((item) => `<div class="rd-logitem ${esc(item.kind)}"><span class="rd-logwho">${esc(item.who)}</span>${esc(item.text)}</div>`)
      .join("");
  }

  function playBroadcast(msg, { alert = false } = {}) {
    if (!msg) return Promise.resolve();
    state.lastAtc = msg;
    state.atcAlert = alert;
    if (msg.setsAbbrev) state.abbrevAllowed = true;
    addLog(msg.speaker, msg.text, alert ? "warn" : "atc");
    renderAtcBox();
    return audio.speak({
      text: msg.tts || msg.text,
      role: msg.role || "ground",
      realism: store.realism,
      onStart: () => { ledEl.className = "rd-com-led rx"; },
      onEnd: () => { ledEl.className = "rd-com-led"; },
    });
  }

  function renderAtcBox() {
    if (!state.lastAtc) {
      atcBoxEl.hidden = true;
      return;
    }
    atcBoxEl.hidden = false;
    atcBoxEl.className = `rd-card rd-atc${state.atcAlert ? " alert" : ""}`;
    atcBoxEl.innerHTML = `
      <div class="rd-atc-head">
        <span class="rd-atc-spk">● ${esc(state.lastAtc.speaker)}</span>
        <div class="rd-atc-btns">
          <button type="button" class="rd-mini-btn" id="rd-sayagain">Say again</button>
          <button type="button" class="rd-mini-btn" id="rd-toggle-txt">${state.showTranscript ? "Hide text" : "Show text"}</button>
        </div>
      </div>
      ${state.showTranscript
        ? `<p class="rd-atc-text">"${esc(state.lastAtc.text)}"</p>`
        : `<div class="rd-atc-hidden">Real-World ear training: transcript hidden. Tap <b>Say again</b> to replay or <b>Show text</b> to peek.</div>`
      }
    `;
    atcBoxEl.querySelector("#rd-sayagain").addEventListener("click", () => {
      audio.unlock();
      playBroadcast(state.lastAtc, { alert: state.atcAlert });
    });
    atcBoxEl.querySelector("#rd-toggle-txt").addEventListener("click", () => {
      state.showTranscript = !state.showTranscript;
      renderAtcBox();
    });
  }

  function updateRouteHint() {
    const step = currentStep();
    const showGuide = store.realism === "guided" && step && step.routeHint;
    scene3d.setRouteHint(showGuide ? step.routeHint : []);
    fullDiag.setRouteHint(showGuide ? step.routeHint : []);
    miniDiag.setRouteHint(showGuide ? step.routeHint : []);
  }

  function enterStep(idx) {
    state.stepIdx = idx;
    state.selectedSlots = {};
    state.voiceDraft = "";
    state.showHint = false;
    state.feedback = null;
    state.freqWarning = null;
    state.waitingForContinue = false;
    state.pendingAtcReply = null;

    const pct = Math.round((idx / run.steps.length) * 100);
    progFillEl.style.width = `${pct}%`;
    progTxtEl.textContent = `Step ${Math.min(idx + 1, run.steps.length)} / ${run.steps.length}`;

    if (idx >= run.steps.length) {
      finishMission();
      return;
    }

    const step = currentStep();
    updateRouteHint();

    if (step.kind === "listen" && step.broadcast) {
      const needFreq = airport.freqs[step.freqKey]?.freq;
      if (needFreq && state.activeFreq === needFreq) {
        playBroadcast(step.broadcast);
      }
    }

    renderTask();
  }

  function retryCurrentStep() {
    audio.stop();
    state.selectedSlots = {};
    state.voiceDraft = "";
    state.feedback = null;
    state.waitingForContinue = false;
    state.pendingAtcReply = null;
    renderTask();
  }

  function proceedFromPassedStep() {
    const step = currentStep();
    const reply = state.pendingAtcReply;
    state.pendingAtcReply = null;
    if (reply) {
      playBroadcast(reply).then(() => {
        if (activeCleanup) enterStep(state.stepIdx + 1);
      });
    } else {
      enterStep(state.stepIdx + 1);
    }
  }

  function checkCorrectFreq(step) {
    if (!step.freqKey) return true;
    const expected = airport.freqs[step.freqKey];
    if (!expected || state.activeFreq === expected.freq) return true;

    audio.playAlert("warn");
    state.freqWarning = `You're tuned to ${state.activeFreq}. Switch COM1 to ${expected.label} (${expected.freq}) first!`;
    const btn = main.querySelector(`.rd-freq-btn[data-freq="${CSS.escape(expected.freq)}"]`);
    if (btn) btn.classList.add("need");
    renderTask();
    return false;
  }

  function handlePilotTransmission(rawText) {
    const step = currentStep();
    if (!step || (step.kind !== "transmit" && step.kind !== "readback")) return;
    if (!rawText || !rawText.trim()) {
      showToast("Build or speak your call first.");
      return;
    }
    if (!checkCorrectFreq(step)) return;

    if (audio.isTransmitting() && airport.type === "nontowered") {
      audio.playAlert("warn");
      state.feedback = {
        kind: "warn",
        title: "Stepped on transmission!",
        body: "Another aircraft was still transmitting on 122.8. Wait for the squelch tail before keying your mic (AIM 4-2-2).",
        checklist: [],
        tips: [],
      };
      renderTask();
      return;
    }

    audio.playKeyDown();
    setTimeout(() => audio.playSquelchTail(0.1), 160);
    addLog(`${callsign.displayFull} (YOU)`, rawText, "pilot");

    const res = evaluateTransmission(rawText, step.evalSpec, {
      callsign,
      weather,
      airport,
      abbrevAllowed: state.abbrevAllowed,
    });

    if (res.sayAgain) {
      state.feedback = {
        kind: "ok",
        title: "Asked ATC to say again",
        body: res.polishTips[0],
        checklist: [],
        tips: [],
      };
      renderTask();
      if (state.lastAtc) playBroadcast(state.lastAtc);
      return;
    }

    if (res.score != null) state.scores.push(res.score);
    (res.polishTips || []).forEach((t) => state.tipsCollected.add(t));

    if (res.needsReadback) {
      audio.playAlert("warn");
      state.feedback = {
        kind: "bad",
        title: step.kind === "readback" ? "Mandatory readback missed" : "Required info missing",
        body: res.summary,
        checklist: res.checklist,
        tips: res.polishTips,
      };
      renderTask();
      if (step.readbackChallenge) {
        playBroadcast(step.readbackChallenge, { alert: true });
      }
      return;
    }

    if (!res.passed) {
      audio.playAlert("warn");
      state.feedback = {
        kind: "warn",
        title: "Call incomplete — try again",
        body: res.summary,
        checklist: res.checklist,
        tips: res.polishTips,
      };
      renderTask();
      return;
    }

    // Passed! Show exact checklist + BOTH "Continue" and "Retry call" so pilots can drill for 100%!
    const reply = step.atcReply || step.atcConfirm || null;
    state.feedback = {
      kind: res.perfect ? "ok" : "warn",
      title: res.perfect ? "100% — Sharp radio call" : `Passed (${res.score}%) — room to polish`,
      body: res.summary,
      checklist: res.checklist,
      tips: res.polishTips,
    };
    state.waitingForContinue = true;

    // If perfect and ATC has a reply, play ATC reply right away (while STILL letting them click Retry if they want!)
    if (reply && res.perfect) {
      state.pendingAtcReply = null;
      renderTask();
      setTimeout(() => {
        playBroadcast(reply).then(() => {
          const next = run.steps[state.stepIdx + 1];
          // Auto-advance only on mandatory readback prompts when 100% nailed; otherwise keep Continue + Retry visible
          if (next && next.kind === "readback" && state.waitingForContinue) {
            enterStep(state.stepIdx + 1);
          }
        });
      }, 280);
    } else {
      // Defer ATC reply until they hit Continue, so they can freely Retry for 100% first!
      state.pendingAtcReply = reply;
      renderTask();
    }
  }

  function handleTaxiChoice(choice) {
    if (state.moving) return;
    audio.unlock();

    if (!choice.correct) {
      if (choice.incursion) {
        state.incursions += 1;
        scene3d.flashIncursion();
        audio.playAlert("incursion");
      } else {
        audio.playAlert("warn");
      }
      if (choice.lesson) state.tipsCollected.add(choice.lesson);
      state.feedback = {
        kind: "bad",
        title: choice.incursion ? "RUNWAY / TRAFFIC SAFETY ALERT" : "Wrong taxiway",
        body: choice.lesson || "Double-check your clearance and airport diagram before moving.",
        checklist: [],
        tips: [],
      };
      renderTask();
      if (choice.atcScold) {
        playBroadcast(choice.atcScold, { alert: true });
      }
      return;
    }

    state.moving = true;
    state.feedback = null;
    renderTask();

    const step = currentStep();

    // Occasional live multi-voice ambient traffic chatter while rolling/flying (in Real-World or Random Flights!)
    if (!step.arrivalAtc && (store.realism === "real" || meta.isRandom) && Math.random() < 0.55) {
      const fk = getFreqKeyByFreq(state.activeFreq);
      const chatter = fk ? pickAmbientChatter(airport.id, fk) : null;
      if (chatter) {
        setTimeout(() => {
          if (state.moving && !audio.isTransmitting()) {
            playBroadcast(chatter);
          }
        }, 550);
      }
    }

    scene3d.animateToNodes(choice.path, {
      durationMs: choice.durationMs || 2800,
      onDone: () => {
        state.moving = false;
        state.nodeId = choice.path[choice.path.length - 1];
        updateNodeHud();
        if (step.arrivalAtc) {
          playBroadcast(step.arrivalAtc).then(() => {
            if (activeCleanup) enterStep(state.stepIdx + 1);
          });
        } else {
          enterStep(state.stepIdx + 1);
        }
      },
    });
  }

  function getAssembledBuilderText(step) {
    if (!step.builder) return "";
    return step.builder
      .map((_, i) => state.selectedSlots[i])
      .filter(Boolean)
      .join(", ");
  }

  function renderTask() {
    const step = currentStep();
    if (!step) return;

    const kindLabels = {
      listen: "Listen · Copy Info",
      transmit: "Radio Call · Transmit",
      readback: "Mandatory Readback",
      taxi: airport.nodes[state.nodeId]?.ground ? "Taxi · Surface Movement" : "Fly · Pattern Maneuver",
    };

    const freqNeeded = step.freqKey ? airport.freqs[step.freqKey] : null;
    const wrongFreq = freqNeeded && state.activeFreq !== freqNeeded.freq;

    let bodyHtml = "";

    if (state.freqWarning || wrongFreq) {
      const msg =
        state.freqWarning ||
        `Tune COM1 to ${freqNeeded.label} (${freqNeeded.freq}) to continue.`;
      bodyHtml += `
        <div class="rd-fb warn">
          <div><b>Wrong frequency:</b> ${esc(msg)}</div>
          <div class="rd-action-row" style="margin-top:4px">
            <button type="button" class="rd-mini-btn" id="rd-autotune">Tune ${esc(freqNeeded.freq)} now</button>
          </div>
        </div>
      `;
    }

    if (state.feedback) {
      const checksHtml = state.feedback.checklist && state.feedback.checklist.length
        ? `<div class="rd-checks">${state.feedback.checklist.map((c) => `<span class="rd-chk ${c.ok ? "ok" : "miss"}">${c.ok ? "✓" : "✗"} ${esc(c.label)}</span>`).join("")}</div>`
        : "";
      bodyHtml += `
        <div class="rd-fb ${esc(state.feedback.kind)}">
          <div><b>${esc(state.feedback.title)}</b> — ${esc(state.feedback.body)}</div>
          ${checksHtml}
          ${state.feedback.tips && state.feedback.tips.length
            ? `<ul>${state.feedback.tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`
            : ""}
        </div>
      `;
    }

    if (step.kind === "listen") {
      bodyHtml += `
        ${step.coaching ? `<div class="rd-hintbox">${esc(step.coaching)}</div>` : ""}
        <div class="rd-action-row">
          <button type="button" class="btn pri arrow" id="rd-listen-next">${esc(step.nextLabel || "Continue")}</button>
          <button type="button" class="btn" id="rd-listen-replay">Replay broadcast</button>
        </div>
      `;
    } else if (step.kind === "taxi") {
      if (state.moving) {
        bodyHtml += `<div class="rd-hintbox"><b>Aircraft moving...</b> Watch the signs, hold-short markings, lights, and traffic.</div>`;
      } else {
        const shuffledChoices = shuffleWithSeed(step.choices, `${meta.id}-${step.id}-${weather.atisCode}`);
        bodyHtml += `
          <div class="rd-taxi-list">
            ${shuffledChoices.map((ch, i) => `
              <button type="button" class="rd-taxi-btn" data-taxi-idx="${i}">
                <strong>${esc(ch.label)}</strong>
                <span>${esc(ch.detail || "")}</span>
              </button>
            `).join("")}
          </div>
        `;
      }
    } else if (step.kind === "transmit" || step.kind === "readback") {
      if (state.waitingForContinue) {
        bodyHtml += `
          <div class="rd-action-row">
            <button type="button" class="btn pri arrow" id="rd-step-next">Continue</button>
            <button type="button" class="btn" id="rd-step-retry">Retry call</button>
          </div>
        `;
      } else {
        const preview = getAssembledBuilderText(step);
        bodyHtml += `
          <div class="rd-modebar">
            <div class="rd-inseg" role="group" aria-label="Transmission input mode">
              <button type="button" class="${store.inputMode === "builder" ? "on" : ""}" data-inmode="builder">Tap-to-Build</button>
              <button type="button" class="${store.inputMode === "voice" ? "on" : ""}" data-inmode="voice">Voice PTT</button>
            </div>
            ${step.hint ? `<button type="button" class="rd-mini-btn" id="rd-hint-btn">${state.showHint ? "Hide example" : "Example call"}</button>` : ""}
          </div>
          ${state.showHint && step.hint ? `<div class="rd-hintbox"><b>Example:</b> "${esc(step.hint)}"</div>` : ""}
        `;

        if (store.inputMode === "builder") {
          bodyHtml += `
            <div class="rd-slots">
              ${(step.builder || []).map((slot, si) => {
                const opts = shuffleWithSeed(slot.opts, `${meta.id}-${step.id}-${si}-${weather.atisCode}`);
                return `
                  <div class="rd-slot">
                    <span class="rd-slot-lab">${si + 1} · ${esc(slot.label)}</span>
                    <div class="rd-slot-opts">
                      ${opts.map((opt) => `
                        <button type="button" class="rd-opt ${state.selectedSlots[si] === opt ? "on" : ""}" data-slot="${si}" data-val="${esc(opt)}">${esc(opt)}</button>
                      `).join("")}
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
            <div class="rd-preview ${preview ? "" : "empty"}" id="rd-preview">
              ${preview ? `"${esc(preview)}"` : "Tap one phrase from each row above to build your radio call..."}
            </div>
            <div class="rd-action-row">
              <button type="button" class="btn pri" id="rd-tx-builder" ${preview ? "" : "disabled"}>Transmit call</button>
              <button type="button" class="btn ghost" id="rd-clear-builder">Clear</button>
            </div>
          `;
        } else {
          bodyHtml += `
            <div class="rd-ptt-wrap">
              <button type="button" class="rd-ptt-btn ${state.pttLive ? "live" : ""}" id="rd-ptt-btn" ${recognizer.supported ? "" : "disabled"}>
                <span class="rd-ptt-dot"></span>
                <span>${
                  !recognizer.supported
                    ? "Voice mic not supported in this browser — type below or use Tap-to-Build"
                    : state.pttLive
                      ? "Transmitting... Release when done"
                      : "Hold to Talk (or hold Space)"
                }</span>
              </button>
              <div class="rd-preview ${state.voiceDraft ? "" : "empty"}" id="rd-voice-preview">
                ${state.voiceDraft ? `"${esc(state.voiceDraft)}"` : "Hold the button and speak your call naturally — or type it below."}
              </div>
              <form class="rd-typebox" id="rd-type-form" autocomplete="off">
                <input type="text" id="rd-type-in" value="${esc(state.voiceDraft)}" placeholder="Or type what you'd say on the radio..." aria-label="Type your radio call">
                <button type="submit" class="btn pri">Transmit</button>
              </form>
            </div>
          `;
        }
      }
    }

    taskBoxEl.innerHTML = `
      <div class="rd-prompt-lbl">
        <span>${esc(kindLabels[step.kind] || "Action")}</span>
        ${freqNeeded ? `<span class="acc">${esc(freqNeeded.short)} ${esc(freqNeeded.freq)}</span>` : ""}
      </div>
      <p class="rd-prompt-txt">${esc(step.prompt)}</p>
      ${bodyHtml}
    `;

    const autoBtn = taskBoxEl.querySelector("#rd-autotune");
    if (autoBtn && freqNeeded) {
      autoBtn.addEventListener("click", () => {
        audio.unlock();
        tuneFreq(freqNeeded.freq);
      });
    }

    const listenNext = taskBoxEl.querySelector("#rd-listen-next");
    if (listenNext) {
      listenNext.addEventListener("click", () => {
        audio.unlock();
        audio.stop();
        if (step.autoTuneNext) tuneFreq(step.autoTuneNext, { quiet: true });
        enterStep(state.stepIdx + 1);
      });
    }
    const listenReplay = taskBoxEl.querySelector("#rd-listen-replay");
    if (listenReplay && step.broadcast) {
      listenReplay.addEventListener("click", () => {
        audio.unlock();
        playBroadcast(step.broadcast);
      });
    }

    const stepNext = taskBoxEl.querySelector("#rd-step-next");
    if (stepNext) {
      stepNext.addEventListener("click", () => {
        audio.unlock();
        proceedFromPassedStep();
      });
    }
    const stepRetry = taskBoxEl.querySelector("#rd-step-retry");
    if (stepRetry) {
      stepRetry.addEventListener("click", () => {
        audio.unlock();
        retryCurrentStep();
      });
    }

    if (step.kind === "taxi" && !state.moving) {
      const shuffledChoices = shuffleWithSeed(step.choices, `${meta.id}-${step.id}-${weather.atisCode}`);
      taskBoxEl.querySelectorAll("[data-taxi-idx]").forEach((btn) => {
        btn.addEventListener("click", () => handleTaxiChoice(shuffledChoices[+btn.dataset.taxiIdx]));
      });
    }

    taskBoxEl.querySelectorAll("[data-inmode]").forEach((b) => {
      b.addEventListener("click", () => {
        store.inputMode = b.dataset.inmode;
        saveStore(store);
        renderTask();
      });
    });
    const hintBtn = taskBoxEl.querySelector("#rd-hint-btn");
    if (hintBtn) {
      hintBtn.addEventListener("click", () => {
        state.showHint = !state.showHint;
        renderTask();
      });
    }

    taskBoxEl.querySelectorAll("[data-slot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        audio.unlock();
        const si = +btn.dataset.slot;
        const val = btn.dataset.val;
        state.selectedSlots[si] = state.selectedSlots[si] === val ? "" : val;
        renderTask();
      });
    });
    const txBuilder = taskBoxEl.querySelector("#rd-tx-builder");
    if (txBuilder) {
      txBuilder.addEventListener("click", () => {
        audio.unlock();
        handlePilotTransmission(getAssembledBuilderText(step));
      });
    }
    const clearBuilder = taskBoxEl.querySelector("#rd-clear-builder");
    if (clearBuilder) {
      clearBuilder.addEventListener("click", () => {
        state.selectedSlots = {};
        renderTask();
      });
    }

    const pttBtn = taskBoxEl.querySelector("#rd-ptt-btn");
    if (pttBtn && recognizer.supported) {
      const beginPtt = (e) => {
        e.preventDefault();
        if (state.pttLive) return;
        audio.unlock();
        if (!checkCorrectFreq(step)) return;
        state.pttLive = true;
        state.voiceDraft = "";
        ledEl.className = "rd-com-led tx";
        audio.playKeyDown();
        pttBtn.classList.add("live");
        pttBtn.querySelector("span:last-child").textContent = "Transmitting... Release when done";
        recognizer.start({
          onInterim: (txt) => {
            state.voiceDraft = txt;
            const prev = taskBoxEl.querySelector("#rd-voice-preview");
            const inp = taskBoxEl.querySelector("#rd-type-in");
            if (prev) {
              prev.textContent = txt ? `"${txt}"` : "Listening...";
              prev.classList.remove("empty");
            }
            if (inp) inp.value = txt;
          },
          onError: (err) => {
            state.pttLive = false;
            ledEl.className = "rd-com-led";
            showToast(err === "not-allowed" ? "Mic permission denied — use Tap-to-Build or type below." : "Didn't catch audio — try again or type below.");
            renderTask();
          },
        });
      };

      const endPtt = (e) => {
        if (e) e.preventDefault();
        if (!state.pttLive) return;
        state.pttLive = false;
        ledEl.className = "rd-com-led";
        recognizer.stop();
        audio.playSquelchTail(0.11);
        setTimeout(() => {
          if (state.voiceDraft.trim()) {
            handlePilotTransmission(state.voiceDraft.trim());
          } else {
            renderTask();
          }
        }, 280);
      };

      pttBtn.addEventListener("pointerdown", beginPtt);
      pttBtn.addEventListener("pointerup", endPtt);
      pttBtn.addEventListener("pointercancel", endPtt);
      pttBtn.addEventListener("pointerleave", (e) => {
        if (state.pttLive && e.buttons === 0) endPtt(e);
      });
    }

    const typeForm = taskBoxEl.querySelector("#rd-type-form");
    if (typeForm) {
      typeForm.addEventListener("submit", (e) => {
        e.preventDefault();
        audio.unlock();
        const val = taskBoxEl.querySelector("#rd-type-in").value.trim();
        state.voiceDraft = val;
        handlePilotTransmission(val);
      });
    }
  }

  const onKeyDown = (e) => {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.code === "KeyR" && state.lastAtc) {
      e.preventDefault();
      playBroadcast(state.lastAtc, { alert: state.atcAlert });
    } else if (e.code === "KeyM") {
      e.preventDefault();
      setView(state.viewMode === "diagram" ? "chase" : "diagram");
    } else if (e.code === "Space" && store.inputMode === "voice" && !e.repeat) {
      const ptt = taskBoxEl.querySelector("#rd-ptt-btn");
      if (ptt && !ptt.disabled) {
        e.preventDefault();
        ptt.dispatchEvent(new PointerEvent("pointerdown"));
      }
    }
  };
  const onKeyUp = (e) => {
    if (e.code === "Space" && state.pttLive) {
      const ptt = taskBoxEl.querySelector("#rd-ptt-btn");
      if (ptt) {
        e.preventDefault();
        ptt.dispatchEvent(new PointerEvent("pointerup"));
      }
    }
  };
  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("keyup", onKeyUp);

  activeCleanup = () => {
    clearInterval(syncInterval);
    document.removeEventListener("keydown", onKeyDown);
    document.removeEventListener("keyup", onKeyUp);
    scene3d.destroy();
  };

  function finishMission() {
    clearActive();
    audio.playAlert("ok");

    const avgScore = state.scores.length
      ? Math.round(state.scores.reduce((a, b) => a + b, 0) / state.scores.length)
      : 100;

    if (!meta.isRandom) {
      const prev = store.missions[meta.id] || {};
      store.missions[meta.id] = {
        done: true,
        bestScore: Math.max(prev.bestScore || 0, avgScore),
        clean: Boolean(prev.clean || state.incursions === 0),
        lastAt: Date.now(),
      };
      saveStore(store);
    }

    const curIdx = MISSION_CATALOG.findIndex((m) => m.id === meta.id);
    const nextMeta = curIdx >= 0 ? MISSION_CATALOG[(curIdx + 1) % MISSION_CATALOG.length] : null;
    const tips = Array.from(state.tipsCollected);

    main.innerHTML = `
      <div class="rd-debrief">
        <span class="label">${esc(airport.id)} · ${esc(meta.badge)} · Debrief</span>
        <h1 class="ul">${state.incursions === 0 ? "Clean flight." : "Mission complete."}</h1>
        <p class="dim mt" style="font-size:18px">${esc(meta.title)} flown as <b>${esc(callsign.displayFull)}</b> (${store.realism === "real" ? "Real-World mode" : "Guided mode"}).</p>

        <div class="rd-stats">
          <div class="rd-stat ${avgScore >= 85 ? "ok" : ""}">
            <span class="label">Radio accuracy</span>
            <b>${avgScore}%</b>
          </div>
          <div class="rd-stat ${state.incursions === 0 ? "ok" : "warn"}">
            <span class="label">Safety alerts</span>
            <b>${state.incursions}</b>
          </div>
          <div class="rd-stat">
            <span class="label">Calls logged</span>
            <b>${state.radioLog.filter((x) => x.kind === "pilot").length}</b>
          </div>
        </div>

        <div class="rd-card">
          <span class="label">CFI Radio Notes</span>
          ${tips.length
            ? `<ul class="rd-tips-list">${tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`
            : `<p style="margin:0;color:var(--ink2)">Zero safety flags and crisp readbacks throughout. Try generating a <b>Random Live Flight</b> in <b>Real-World · Fast &amp; Slang</b> mode to test your ears with multi-voice traffic!</p>`
          }
        </div>

        <div class="btns mt" style="margin-top:28px">
          ${meta.isRandom
            ? `<button type="button" class="btn pri arrow" id="rd-next-rand">Generate another random flight</button>`
            : `<button type="button" class="btn pri arrow" id="rd-next-m">Next: ${esc(nextMeta.title)}</button>`
          }
          <button type="button" class="btn" id="rd-replay-m">Fly again (new ATIS)</button>
          <button type="button" class="btn ghost" id="rd-back-hub">All missions</button>
        </div>
      </div>
    `;

    const nextRandBtn = main.querySelector("#rd-next-rand");
    if (nextRandBtn) {
      nextRandBtn.addEventListener("click", () => {
        const nm = generateRandomMission(meta.randomScope || "any");
        nm.randomScope = meta.randomScope || "any";
        startMission(nm);
      });
    }
    const nextMBtn = main.querySelector("#rd-next-m");
    if (nextMBtn && nextMeta) {
      nextMBtn.addEventListener("click", () => startMission(nextMeta));
    }
    main.querySelector("#rd-replay-m").addEventListener("click", () => startMission(meta));
    main.querySelector("#rd-back-hub").addEventListener("click", () => renderHub());
  }

  enterStep(0);
}

setMutedUI();
whenUnlocked(() => {
  renderHub();
});
