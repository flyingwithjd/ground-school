import {airspaceMissions,normalPattern,enroute} from "./airspace.js?v=b1db6f04e2";
// 9 Generic Aviation Radio Missions + Dynamic Random Flight Generator.
// - 5 Towered Class C missions at KSQR (Squawk Regional, Squawk Regional ID)
// - 4 Non-Towered CTAF missions at KSQF (Squawk Field Airport, Squawk Field ID — Right Traffic Rwy 30!)
// Every traffic aircraft uses a real high-poly 3D model (c172, bonanza, lowwing, cub, jet) positioned at an
// actual airport node, and choreographed `trafficMoves` animate them landing, rolling out, and clearing runways
// BEFORE they ever announce "clear of the runway"!

import {
  speakRunway,
  speakFreq,
  speakAltimeter,
} from "../js/callsign.js?v=b1db6f04e2";

function wrongAtisWord(currentWord) {
  const pool = ["Alfa", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot", "Kilo", "Mike", "Romeo", "Tango"];
  const others = pool.filter((w) => w !== currentWord);
  return others[Math.floor(Math.random() * others.length)];
}

function buildAtisBroadcast(airport, w, realism) {
  const windSpoken = `${String(w.windDir).padStart(3, "0").split("").join(" ")} at ${w.windSpd}`;
  const altSpoken = speakAltimeter(w.altimeter);
  if (airport.type === "towered") {
    return {
      role: "atis",
      speaker: `${airport.shortName} ATIS · ${airport.freqs.atis.freq}`,
      text:
        realism === "real"
          ? `${airport.name} information ${w.atisWord}, wind ${windSpoken}, sky clear, temp ${w.temp}, dew point ${w.dew}, altimeter ${w.altimeter}. Landing and departing Runways 28 Right and 28 Left. Notice to airmen, Taxiway Foxtrot crosses Runway 28 Right at Hot Spot 1. Advise on initial contact you have ${w.atisWord}.`
          : `${airport.name} Airport information ${w.atisWord}. Wind ${w.windDir} at ${w.windSpd}. Visibility 10, sky clear. Temperature ${w.temp}, dew point ${w.dew}. Altimeter ${w.altimeter}. Visual approaches in use, landing and departing Runways 28 Right and 28 Left. Advise on initial contact you have information ${w.atisWord}.`,
      tts:
        `${airport.name} information ${w.atisWord}. Wind ${windSpoken}. Visibility one zero, sky clear. Altimeter ${altSpoken}. Landing and departing runways two eight right and two eight left. Advise on initial contact you have information ${w.atisWord}.`,
    };
  }
  return {
    role: "awos",
    speaker: `${airport.shortName} AWOS · ${airport.freqs.awos.freq}`,
    text: `${airport.name} automated weather observation. Wind ${String(w.windDir).padStart(3, "0")} at ${w.windSpd}. Visibility 10, sky clear. Temperature ${w.temp}, dew point ${w.dew}. Altimeter ${w.altimeter}.`,
    tts: `${airport.name} automated weather observation. Wind ${windSpoken}. Visibility one zero, sky clear. Altimeter ${altSpoken}.`,
  };
}

// ---------- Spoken intentions (AIM 4-1-9, AIM 4-3-2/4-3-3) ----------
// Students SAY their intentions; nothing is pre-selected. The evaluator reports which intention it heard
// (res.intent = "tng" | "full" | ...), and the app rebuilds the run with that choice for the current lap.
export const MAX_LAPS = 8;
const INTENT_ANY = ["touch and go", "full stop", "stop and go", "low approach", "the option", "for the option", "to land", "for landing"];

function intentPhrase(isTnG) {
  return isTnG ? "touch and go" : "full stop";
}

function intentSpec(isTnG, critical = false, optional = false) {
  return {
    intent: true,
    optional,
    any: INTENT_ANY,
    label: optional ? "Intentions (optional on this call)" : "Intentions (full stop or touch and go)",
    critical,
    afterRunway: true,
  };
}

function lapIntent(intents, lap) {
  return lap < MAX_LAPS && ["tng","low","stopgo"].includes(intents?.[lap]);
}

/**
 * Squawk Field (non-towered) Runway 30 RIGHT-traffic circuit from downwind to the end of the circuit.
 * Base call -> final call (intentions spoken here) -> either a full-stop landing and "clear of the runway" call,
 * or a touch-and-go (roll, power up, climb out) followed by crosswind + downwind calls and another circuit.
 * Circuits repeat until the student says "full stop" on final (capped at MAX_LAPS).
 */
function buildFieldPatternTail(cs, isTnG, { prefix = "ctaf", fromExt = false, clearHint = null, intents = [], lap = 0 } = {}) {
  const sfx = lap ? `-l${lap}` : "";
  const id = (s) => `${prefix}${sfx}-${s}`;
  const intent = intents[lap]==="low"?"low approach":intents[lap]==="stopgo"?"stop and go":intentPhrase(isTnG);
      const altIntent = intentPhrase(!isTnG);
  const lapTag = lap ? `Circuit ${lap + 1}: ` : "";
  const steps = [];
  const ctafSpec = (keywords) => ({
    facility: ["squawk field"],
    facilityLabel: "Squawk Field traffic",
    callsign: true,
    allowAbbrev: true,
    runway: "30",
    runwayCritical: true,
    ctafClosing: true,
    keywords,
  });

  if (!fromExt) {
    steps.push({
      id: id("to-base"),
      lap,
      kind: "taxi",
      routeHint: ["dw_30", "dw_30_ext"],
      prompt: `${lapTag}Abeam the Runway 30 numbers: carb heat as your POH says, power back, flaps 10°, and fly on until the runway threshold is about 45° behind you.`,
      choices: [
        {
          label: "Fly to the base turn point",
          detail: "Start descending from 1,000 ft and look along final for traffic",
          correct: true,
          path: ["dw_30_ext"],
        },
      ],
    });
  }

  steps.push(
    {
      id: id("base"),
      lap,
      kind: "transmit",
      freqKey: "ctaf",
      prompt: `${lapTag}You're turning onto right base for Runway 30. Make your base call. Runway 30 uses right traffic, so say "right base".`,
      hint: `Squawk Field traffic, ${cs.abbrevSpoken}, turning right base Runway 30, Squawk Field.`,
      ref: "AIM 4-1-9 · AC 90-66C",
      evalSpec: ctafSpec([{ any: ["right base"], label: "Right base", critical: true }]),
      builder: [
        { label: "Start", opts: ["Squawk Field traffic"] },
        { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
        { label: "Leg", opts: ["turning right base Runway 30", "turning left base Runway 30", "turning right downwind Runway 30"] },
        { label: "End", opts: ["Squawk Field", ""] },
      ],
    },
    {
      id: id("fly-base"),
      lap,
      kind: "taxi",
      routeHint: ["dw_30_ext", "base_30"],
      prompt: "Fly right base: flaps 20°, keep descending toward about 600 ft, and look up final before you turn.",
      choices: [
        {
          label: "Fly right base to the final turn",
          detail: "Check final is clear of traffic before rolling onto centerline",
          correct: true,
          path: ["base_30"],
        },
      ],
    },
    {
      id: id("final"),
      lap,
      decide: true,
      kind: "transmit",
      freqKey: "ctaf",
      prompt: `${lapTag}You're turning final for Runway 30. Make your final call and SAY your intentions: "full stop" to land, or "touch and go" to go around the pattern again.`,
      hint: `Squawk Field traffic, ${cs.abbrevSpoken}, final Runway 30, ${intent}, Squawk Field.`,
      ref: "AIM 4-1-9",
      evalSpec: ctafSpec([
        { any: ["final"], label: "Final", critical: true },
        intentSpec(isTnG, false),
      ]),
      builder: [
        { label: "Start", opts: ["Squawk Field traffic"] },
        { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
        { label: "Leg", opts: ["final Runway 30", "turning right base Runway 30"] },
        { label: "Intentions", opts: ["full stop", "touch and go","stop and go","low approach"] },
        { label: "End", opts: ["Squawk Field", ""] },
      ],
    }
  );

  if (isTnG) {
    const nextLap = lap + 1;
    const nextTnG = lapIntent(intents, nextLap);
    steps.push(
      {
        id: id("tng-runway"),
        lap,
        kind: "taxi",
        routeHint: intent==="low"?["final_30","short_fin","low_30","upwind_30"]:["final_30", "short_fin", "rwy_30_td", "rwy_30_rot", "upwind_30"],
        prompt: intent==="low"?"Fly the low approach without touching down and climb back into the pattern.":intent==="stop and go"?"In this exercise the runway is suitable for a stop-and-go. Come to a complete stop before the next departure.":"Touch down, then climb back into the pattern using your aircraft’s procedures.",
        choices:[{label:intent==="low"?"Fly low approach":intent==="stop and go"?"Land and come to a stop":"Touch and go on Runway 30",
          correct:true,path:intent==="low"?["final_30","short_fin","low_30","upwind_30"]:intent==="stop and go"?["final_30","short_fin","rwy_30_td"]:["final_30","short_fin","rwy_30_td","rwy_30_rot","upwind_30"]}],
        tng:intent==="touch and go",
      },
      ...(intent==="stop and go"?[{id:id("stopped"),kind:"taxi",prompt:"Stopped on the runway. Continue the simulated departure when ready.",choices:[{label:"Depart from a stop",correct:true,path:["rwy_30_rot","upwind_30"]}]}]:[]),
      {
        id: id("tng-crosswind"),
        lap,
        kind: "transmit",
        freqKey: "ctaf",
        prompt: "Past the end of the runway and within 300 ft of pattern altitude (about 700 ft), you're turning right crosswind. Make your crosswind call.",
        hint: `Squawk Field traffic, ${cs.abbrevSpoken}, turning right crosswind Runway 30, remaining in the pattern, Squawk Field.`,
        ref: "AC 90-66C",
        evalSpec: ctafSpec([
          { any: ["right crosswind"], label: "Right crosswind", critical: true },
          { any: ["remaining in the pattern", "in the pattern", "closed traffic", "staying in the pattern"], label: "Remaining in the pattern" },
        ]),
        builder: [
          { label: "Start", opts: ["Squawk Field traffic"] },
          { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
          { label: "Leg", opts: ["turning right crosswind Runway 30", "turning left crosswind Runway 30"] },
          { label: "Intentions", opts: ["remaining in the pattern", "departing the pattern", ""] },
          { label: "End", opts: ["Squawk Field", ""] },
        ],
      },
      {
        id: id("tng-rejoin"),
        lap,
        kind: "taxi",
        routeHint: ["upwind_30", "cross_30", "dw_30"],
        prompt: "Level off at 1,000 ft (pattern altitude) and turn right onto downwind.",
        choices: [
          {
            label: "Fly crosswind, then turn right downwind",
            detail: "Level at 1,000 ft, about 1/2 to 1 mile from the runway",
            correct: true,
            path: ["cross_30", "dw_30"],
          },
        ],
      },
      {
        id: `${prefix}-l${nextLap}-downwind`,
        lap: nextLap,
        kind: "transmit",
        freqKey: "ctaf",
        prompt: `Circuit ${nextLap + 1}: you're on right downwind for Runway 30. Make your downwind call. (You'll say "touch and go" or "full stop" on final.)`,
        hint: `Squawk Field traffic, ${cs.abbrevSpoken}, right downwind Runway 30, Squawk Field.`,
        ref: "AIM 4-1-9",
        evalSpec: ctafSpec([
          { any: ["right downwind"], label: "Right downwind", critical: true },
          intentSpec(nextTnG, false, true),
        ]),
        builder: [
          { label: "Start", opts: ["Squawk Field traffic"] },
          { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
          { label: "Leg", opts: ["right downwind Runway 30", "left downwind Runway 30"] },
          { label: "End", opts: ["Squawk Field", ""] },
        ],
      },
      ...buildFieldPatternTail(cs, nextTnG, { prefix, fromExt: false, clearHint, intents, lap: nextLap })
    );
  } else {
    const clearTxt = clearHint || `Squawk Field traffic, ${cs.abbrevSpoken}, clear of Runway 30, Squawk Field.`;
    steps.push(
      {
        id: id("land"),
        lap,
        kind: "taxi",
        routeHint: ["final_30", "short_fin", "rwy_30_mid", "rwy_30_ex", "clear_mid"],
        prompt: "Full stop: flare, touch down, slow to a fast walk, and turn off onto Taxiway Alpha until the whole airplane is past the hold-short line.",
        choices: [
          {
            label: "Land Runway 30 and exit onto Alpha",
            detail: "Roll out, then clear past the hold-short line",
            correct: true,
            path: ["final_30", "short_fin", "rwy_30_mid", "rwy_30_ex", "clear_mid"],
          },
        ],
      },
      {
        id: id("clear"),
        lap,
        kind: "transmit",
        freqKey: "ctaf",
        prompt: "You're past the hold-short line on Alpha. Tell the pattern you're clear of Runway 30.",
        hint: clearTxt,
        ref: "AIM 4-1-9",
        evalSpec: {
          ...ctafSpec([{ any: ["clear of", "clear"], label: "Clear of the runway", critical: true }]),
        },
        builder: [
          { label: "Start", opts: ["Squawk Field traffic"] },
          { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
          { label: "Report", opts: [clearHint ? "clear of Runway 30, taxiing to the FBO ramp" : "clear of Runway 30", "clear of the active"] },
          { label: "End", opts: ["Squawk Field", ""] },
        ],
      }
    );
  }
  return steps;
}

/**
 * Squawk Regional (towered) Runway 28R right closed traffic completion.
 * Full stop: land -> exit on Foxtrot (+ optional Ground handoff and taxi to the FBO).
 * Touch-and-go: land -> power up -> climb out -> right closed traffic -> midfield report with intentions ->
 * Tower clearance for the next circuit -> readback -> next circuit. Repeats until "full stop".
 */
function buildRegionalLandingTail(cs, w, realism, isTnG, { prefix = "rgn", fromNode = "dw_mid", includeGroundHandoff = false, includeFboTaxi = false, intents = [], lap = 0 } = {}) {
  const real = realism === "real";
  const shortCall = real ? cs.slangSpoken : cs.abbrevSpoken;
  const shortTts = real ? cs.slangTts : cs.abbrevTts;
  const sfx = lap ? `-l${lap}` : "";
  const id = (s) => `${prefix}${sfx}-${s}`;
  const lead = fromNode === "dw_mid" ? ["dw_ext"] : [];

  if (isTnG) {
    const nextLap = lap + 1;
    const nextTnG = lapIntent(intents, nextLap);
    const nid = (s) => `${prefix}-l${nextLap}-${s}`;
    return [
      {
        id: id("tng-runway"),
        lap,
        kind: "taxi",
        tng: true,
        routeHint: [fromNode, ...lead, "base_28r", "final_28r", "short_fin", "rwy_28r_td", "rwy_28r_rot", "upwind_28r", "crosswind", "dw_mid"],
        prompt: "Touch-and-go on Runway 28R: touch down, flaps up, full power, lift off, and fly right closed traffic back to midfield downwind at 1,000 ft.",
        choices: [
          {
            label: "Touch and go, right closed traffic",
            detail: "Touch down, power up, climb out, turn right crosswind and downwind",
            correct: true,
            path: [...lead, "base_28r", "final_28r", "short_fin", "rwy_28r_td", "rwy_28r_rot", "upwind_28r", "crosswind", "dw_mid"],
          },
        ],
      },
      {
        id: nid("midfield"),
        lap: nextLap,
        decide: true,
        kind: "transmit",
        freqKey: "tower",
        prompt: `Circuit ${nextLap + 1}: you're midfield right downwind for Runway 28R. Report to Squawk Tower and SAY your intentions: "touch and go" for another circuit, or "full stop" to land.`,
        hint: `Squawk Tower, ${cs.abbrevSpoken}, midfield right downwind Runway 28 Right, ${intentPhrase(nextTnG)}.`,
        ref: "AIM 4-3-2",
        evalSpec: {
          callsign: true,
          allowAbbrev: true,
          runway: "28R",
          keywords: [
            { any: ["midfield right downwind", "right downwind"], label: "Midfield right downwind", critical: true },
            intentSpec(nextTnG, false),
          ],
        },
        builder: [
          { label: "Facility", opts: ["Squawk Tower"] },
          { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
          { label: "Position", opts: ["midfield right downwind Runway 28 Right", "midfield left downwind Runway 28 Right"] },
          { label: "Intentions", opts: ["touch and go", "full stop", ""] },
        ],
        atcReply: nextTnG
          ? {
              role: "tower",
              speaker: "Squawk Tower · 118.1",
              text: `${shortCall}, Runway 28 Right, cleared touch and go, make right closed traffic.`,
              tts: `${shortTts}, runway two eight right, cleared touch and go, make right closed traffic.`,
            }
          : {
              role: "tower",
              speaker: "Squawk Tower · 118.1",
              text: `${shortCall}, Runway 28 Right, cleared to land, wind ${w.windDir} at ${w.windSpd}.`,
              tts: `${shortTts}, runway two eight right, cleared to land.`,
            },
      },
      {
        id: nid("rb-clr"),
        lap: nextLap,
        kind: "readback",
        freqKey: "tower",
        prompt: nextTnG
          ? "Read back the clearance: the runway, \"cleared touch and go\", and your callsign."
          : "Read back the landing clearance: the runway, \"cleared to land\", and your callsign.",
        hint: nextTnG
          ? `Runway 28 Right, cleared touch and go, ${cs.abbrevSpoken}.`
          : `Runway 28 Right, cleared to land, ${cs.abbrevSpoken}.`,
        ref: "AIM 4-4-7",
        evalSpec: {
          callsign: true,
          allowAbbrev: true,
          runway: "28R",
          runwayCritical: true,
          keywords: nextTnG
            ? [{ any: ["cleared touch and go", "touch and go"], label: "Cleared touch and go", critical: true }]
            : [{ any: ["cleared to land"], label: "Cleared to land", critical: true }],
        },
        builder: [
          { label: "Clearance", opts: nextTnG ? ["Runway 28 Right, cleared touch and go", "Runway 28 Left, cleared to land", "Roger"] : ["Runway 28 Right, cleared to land", "Runway 28 Left, cleared to land", "Roger"] },
          { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
        ],
      },
      ...buildRegionalLandingTail(cs, w, realism, nextTnG, { prefix, fromNode: "dw_mid", includeGroundHandoff, includeFboTaxi, intents, lap: nextLap }),
    ];
  }

  const steps = [
    {
      id: id("land-exit"),
      lap,
      kind: "taxi",
      routeHint: [fromNode, ...lead, "base_28r", "final_28r", "short_fin", "rwy_28r_md", "rwy_28r_ex", "clear_f"],
      prompt: "Full stop: fly right base and final, land on Runway 28R, and exit right onto Foxtrot until you're completely past the hold-short line.",
      choices: [
        {
          label: "Land Runway 28R and exit on Foxtrot",
          detail: "Touch down, roll out, clear past the hold-short line",
          correct: true,
          path: [...lead, "base_28r", "final_28r", "short_fin", "rwy_28r_md", "rwy_28r_ex", "clear_f"],
        },
      ],
      ...(includeGroundHandoff
        ? {
            arrivalAtc: {
              role: "tower",
              speaker: "Squawk Tower · 118.1",
              text: real ? `${shortCall}, contact ground point seven, good day.` : `${cs.abbrevSpoken}, contact Squawk Ground one two one point seven.`,
              tts: real ? `${shortTts}, contact ground point seven, good day.` : `${cs.abbrevTts}, contact Squawk Ground one two one point seven.`,
            },
          }
        : {}),
    },
  ];

  if (includeGroundHandoff) {
    steps.push({
      id: lap ? id("rb-gnd") : (prefix === "arr" ? "readback-point-seven" : `${prefix}-rb-gnd`),
      lap,
      kind: "readback",
      freqKey: "tower",
      prompt: real
        ? `Tower said "contact ground point seven". That's shorthand for Squawk Ground 121.7. Acknowledge, then switch.`
        : "Acknowledge Tower's handoff to Squawk Ground (121.7).",
      hint: `Ground point seven, ${cs.abbrevSpoken}.`,
      evalSpec: { callsign: true, allowAbbrev: true, freq: "121.7", freqCritical: true },
      builder: [
        { label: "Handoff", opts: ["Ground point seven", "Ground 121.7", "Tower 118.1"] },
        { label: "Callsign", opts: [cs.abbrevSpoken, "Good day"] },
      ],
    });
  }

  if (includeFboTaxi) {
    steps.push(
      {
        id: lap ? id("call-ground-ramp") : "call-ground-ramp",
        lap,
        kind: "transmit",
        freqKey: "ground",
        prompt: "Switch COM1 to Squawk Ground (121.7). Tell them where you are (clear of Runway 28R on Foxtrot) and what you want (taxi to the FBO).",
        hint: `Squawk Ground, ${cs.abbrevSpoken}, clear of Runway 28 Right on Foxtrot, taxi to the FBO.`,
        ref: "AIM 4-2-3",
        evalSpec: {
          facility: ["squawk ground", "ground"],
          facilityLabel: "Squawk Ground",
          callsign: true,
          allowAbbrev: true,
          taxiways: ["F"],
          keywords: [
            { any: ["clear"], label: "Position (clear of the runway)" },
            { any: ["fbo", "ramp", "parking"], label: "Destination (the FBO)" },
          ],
        },
        builder: [
          { label: "Facility", opts: ["Squawk Ground", "Squawk Tower"] },
          { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
          { label: "Position", opts: ["clear of Runway 28 Right on Foxtrot", "on Runway 28 Right"] },
          { label: "Request", opts: ["taxi to the FBO", "ready for departure"] },
        ],
        atcReply: {
          role: "ground",
          speaker: "Squawk Ground · 121.7",
          text: `${cs.abbrevSpoken}, Squawk Ground, taxi to the FBO via Bravo.`,
          tts: `${cs.abbrevTts}, Squawk Ground, taxi to the F B O via bravo.`,
        },
      },
      {
        id: lap ? id("taxi-to-fbo") : "taxi-to-fbo",
        lap,
        kind: "taxi",
        routeHint: ["clear_f", "twy_b_f", "twy_b_w", "ramp_edge", "ramp"],
        prompt: "Taxi via Bravo to the FBO ramp.",
        choices: [
          { label: "Taxi via Bravo to the FBO ramp", detail: "Turn left on Bravo and pull into parking", correct: true, path: ["twy_b_f", "twy_b_w", "ramp_edge", "ramp"] },
        ],
      }
    );
  }
  return steps;
}

export const MISSION_CATALOG = [
  ...airspaceMissions,
  // ======================== TOWERED CLASS C · KSQR (SQUAWK REGIONAL · FICTIONAL) ========================
  {
    id: "sqr-cold-dep",
    airportId: "KSQR",
    kind: "towered",
    badge: "Towered · Departure",
    level: "Towered 1",
    title: "Towered departure: ATIS, Ground, Tower",
    short: "Copy the ATIS, get a taxi clearance from Ground and read it back, do your run-up, and get cleared for takeoff from Tower on Runway 28R.",
    duration: "4 min",
    skills: ["ATIS letter", "Taxi readback", "Ready for departure", "Takeoff clearance"],
    order: 6,
    build(cs, w, realism) {
      const badAtis = wrongAtisWord(w.atisWord);
      const real = realism === "real";
      const gndCall = real ? cs.slangSpoken : cs.abbrevSpoken;
      const gndTts = real ? cs.slangTts : cs.abbrevTts;

      return {
        startNode: "ramp",
        startFreq: "127.4",
        initialTraffic: [
          { id: "boi-jet1", nodeId: "twy_a_c", model: "jet", label: "Express 412" },
        ],
        steps: [
          {
            id: "atis",
            kind: "listen",
            freqKey: "atis",
            prompt: "Listen to Squawk ATIS on 127.4. Note the ATIS letter, wind, altimeter, and active parallel runways (28R / 28L).",
            broadcast: buildAtisBroadcast({ name: "Squawk Regional", shortName: "Squawk Regional", type: "towered", activeRunway: "28R", freqs: { atis: { freq: "127.4" } } }, w, realism),
            nextLabel: "Switch to Squawk Ground (121.7)",
            autoTuneNext: "121.7",
            coaching: "Always copy ATIS on 127.4 before calling Squawk Ground so you can state the current information letter on initial contact.",
          },
          {
            id: "call-ground",
            kind: "transmit",
            freqKey: "ground",
            prompt: "You're at the FBO on the north ramp ready to taxi VFR westbound toward Squawk Field. Call Squawk Ground (121.7) with full callsign, location, ATIS letter, and request.",
            hint: `Squawk Ground, ${cs.fullSpoken}, at the FBO with information ${w.atisWord}, ready to taxi, VFR west.`,
            evalSpec: {
              facility: ["squawk ground", "ground"],
              facilityLabel: "Squawk Ground",
              callsign: true,
              allowAbbrev: false,
              atis: true,
              keywords: [
                { any: ["fbo", "ramp", "fbo", "north"], label: "Position (the FBO)" },
                { any: ["taxi", "vfr", "west", "squawk field", "departure"], label: "Request to taxi VFR west" },
              ],
            },
            builder: [
              { label: "Facility", opts: ["Squawk Ground", "Squawk Tower", "Squawk Traffic"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Location & ATIS", opts: [`at the FBO with information ${w.atisWord}`, `at the FBO with information ${badAtis}`, `at the ramp with the numbers`] },
              { label: "Request", opts: ["ready to taxi, VFR west", "ready for takeoff Runway 28R"] },
            ],
            atcReply: {
              role: "ground",
              speaker: "Squawk Ground · 121.7",
              text: real
                ? `${gndCall}, Squawk Ground, Runway 28 Right, taxi via Bravo.`
                : `${cs.abbrevSpoken}, Squawk Ground, Runway 28 Right, taxi via Bravo.`,
              tts: `${gndTts}, Squawk Ground, runway two eight right, taxi via bravo.`,
              setsAbbrev: true,
            },
          },
          {
            id: "readback-taxi",
            kind: "readback",
            freqKey: "ground",
            prompt: "Read back Squawk Ground's taxi clearance — assigned runway (28R) and taxiway (Bravo).",
            hint: `Runway 28 Right via Bravo, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway: "28R",
              runwayCritical: true,
              taxiways: ["B"],
              taxiCritical: true,
            },
            readbackChallenge: {
              role: "ground",
              speaker: "Squawk Ground · 121.7",
              text: `${gndCall}, verify Runway 28 Right via Bravo.`,
              tts: `${gndTts}, verify runway two eight right via bravo.`,
            },
            builder: [
              { label: "Runway & Route", opts: ["Runway 28 Right via Bravo", "Runway 28 Left via Alpha", "Taxi to the active"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, "Roger"] },
            ],
            atcConfirm: {
              role: "ground",
              speaker: "Squawk Ground · 121.7",
              text: `${gndCall}, readback correct.`,
              tts: `${gndTts}, readback correct.`,
            },
          },
          {
            id: "taxi-to-runup",
            kind: "taxi",
            routeHint: ["ramp", "ramp_edge", "twy_b_w", "twy_b_f", "twy_b_c", "twy_b_d", "runup"],
            prompt: "You're cleared via Bravo to Runway 28R. Taxi east along Taxiway Bravo to the Runway 28R run-up pad.",
            choices: [
              {
                label: "Taxi via Bravo East → Runway 28R Run-Up Pad",
                detail: "Stay north of Runway 10L/28R on Bravo",
                correct: true,
                path: ["ramp_edge", "twy_b_w", "twy_b_f", "twy_b_c", "twy_b_d", "runup"],
              },
              {
                label: "Turn south onto Foxtrot across Runway 28R",
                detail: "Cut across to central Taxiway Alpha",
                correct: false,
                incursion: true,
                atcScold: {
                  role: "ground",
                  speaker: "Squawk Ground · 121.7",
                  text: `${gndCall}, STOP! You are NOT cleared onto Foxtrot or across Runway 28 Right. Stay on Bravo!`,
                  tts: `${gndTts}, stop immediately! You are not cleared across runway two eight right. Stay on bravo.`,
                },
                lesson: "Never cross an active runway without an explicit crossing clearance. Stay on Taxiway Bravo.",
              },
            ],
          },
          {
            id: "taxi-to-hold28r",
            kind: "taxi",
            routeHint: ["runup", "twy_b_m", "hs_28r"],
            prompt: "Run-up complete, mags & controls checked. Pull up to the Runway 28R hold-short line on Mike.",
            choices: [
              {
                label: "Hold Short of Runway 28R at Mike (solid lines)",
                detail: "Stop cleanly behind the double solid yellow lines",
                correct: true,
                path: ["twy_b_m", "hs_28r"],
              },
              {
                label: "Pull onto Runway 28R to wait for Tower",
                detail: "Cross the hold-short line without clearance",
                correct: false,
                incursion: true,
                atcScold: {
                  role: "tower",
                  speaker: "Squawk Tower · 118.1",
                  text: `${cs.displayShort}, hold position! You entered Runway 28 Right without a clearance — possible pilot deviation.`,
                  tts: `${gndTts}, hold position! You entered runway two eight right without clearance.`,
                },
                lesson: "A taxi clearance to a runway NEVER authorizes crossing the hold-short line. Stop and call Squawk Tower on 118.1.",
              },
            ],
          },
          {
            id: "call-tower",
            kind: "transmit",
            freqKey: "tower",
            prompt: "Switch COM1 to Squawk Tower (118.1) and report holding short of Runway 28R at Mike, ready for westbound departure.",
            hint: `Squawk Tower, ${cs.fullSpoken}, holding short Runway 28 Right at Mike, ready for departure, VFR west.`,
            evalSpec: {
              facility: ["squawk tower", "tower"],
              facilityLabel: "Squawk Tower",
              callsign: true,
              allowAbbrev: false,
              runway: "28R",
              runwayCritical: true,
              keywords: [
                { any: ["holding short", "hold short", "at mike"], label: "Position (holding short 28R)" },
                { any: ["ready", "departure", "takeoff", "west"], label: "Ready for departure" },
              ],
            },
            builder: [
              { label: "Facility", opts: ["Squawk Tower", "Squawk Ground"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Position", opts: ["holding short Runway 28 Right at Mike", "holding short Runway 28 Left at Alpha"] },
              { label: "Intentions", opts: ["ready for departure, VFR west", "ready to taxi"] },
            ],
            atcReply: {
              role: "tower",
              speaker: "Squawk Tower · 118.1",
              text: real
                ? `${cs.abbrevSpoken}, Squawk Tower, wind ${w.windDir} at ${w.windSpd}, Runway 28 Right cleared for takeoff, straight out approved.`
                : `${cs.abbrevSpoken}, Squawk Tower, wind ${w.windDir} at ${w.windSpd}, Runway 28 Right, cleared for takeoff, make straight-out departure.`,
              tts: `${cs.abbrevTts}, Squawk Tower, wind ${String(w.windDir).padStart(3,"0").split("").join(" ")} at ${w.windSpd}, runway two eight right, cleared for takeoff, straight out approved.`,
              setsAbbrev: true,
            },
          },
          {
            id: "readback-takeoff",
            kind: "readback",
            freqKey: "tower",
            prompt: "Read back your takeoff clearance for Runway 28R before crossing the hold-short line.",
            hint: `Cleared for takeoff Runway 28 Right, straight out, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway: "28R",
              runwayCritical: true,
              keywords: [{ any: ["cleared for takeoff", "cleared takeoff"], label: "Cleared for takeoff", critical: true }],
            },
            readbackChallenge: {
              role: "tower",
              speaker: "Squawk Tower · 118.1",
              text: `${gndCall}, confirm cleared for takeoff Runway 28 Right.`,
              tts: `${gndTts}, confirm cleared for takeoff runway two eight right.`,
            },
            builder: [
              { label: "Clearance", opts: ["Cleared for takeoff Runway 28 Right", "Line up and wait Runway 28 Right", "Roger, taking the active"] },
              { label: "Departure", opts: ["straight out", "right closed traffic"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
            ],
            atcConfirm: null,
          },
          {
            id: "takeoff-roll",
            kind: "taxi",
            routeHint: ["hs_28r", "rwy_28r_lu", "rwy_28r_md", "upwind_28r", "dep_west"],
            prompt: "Cleared for takeoff Runway 28R, straight out westbound toward Squawk Field! Check final and depart.",
            choices: [
              {
                label: "Take Runway 28R & Depart Westbound",
                detail: "Full power, rotate 55 kt, climb runway heading 280°",
                correct: true,
                path: ["rwy_28r_lu", "rwy_28r_md", "upwind_28r", "dep_west"],
              },
            ],
          },
        ],
      };
    },
  },

  {
    id: "sqr-holdshort-hs1",
    airportId: "KSQR",
    kind: "towered",
    badge: "Towered · Runway crossing",
    level: "Towered 2",
    title: "Hold short and cross a runway",
    short: "Read back a hold-short instruction at a hot spot while a regional jet lands, cross Runway 28R only when cleared, then line up and wait on 28L.",
    duration: "5 min",
    skills: ["Hold-short readback", "Crossing clearance", "Line up and wait"],
    order: 7,
    build(cs, w, realism) {
      const real = realism === "real";
      const gndCall = real ? cs.slangSpoken : cs.abbrevSpoken;
      const gndTts = real ? cs.slangTts : cs.abbrevTts;
      const badAtis = wrongAtisWord(w.atisWord);

      return {
        startNode: "ramp",
        startFreq: "121.7",
        initialTraffic: [
          // High-poly Express regional jet on 2-mile final for Runway 28R!
          { id: "sw412", nodeId: "final_2mi", model: "jet", role: "traffic1", label: "Express 412" },
        ],
        steps: [
          {
            id: "call-ground-hs",
            kind: "transmit",
            freqKey: "ground",
            prompt: `You copied Squawk ATIS Information ${w.atisWord} (Altimeter ${w.altimeter}, Runways 28R/28L in use). Call Squawk Ground (121.7) from the FBO ready to taxi.`,
            hint: `Squawk Ground, ${cs.fullSpoken}, at the FBO with information ${w.atisWord}, ready to taxi.`,
            evalSpec: {
              facility: ["squawk ground", "ground"],
              facilityLabel: "Squawk Ground",
              callsign: true,
              allowAbbrev: false,
              atis: true,
              keywords: [{ any: ["taxi", "fbo", "ramp", "fbo"], label: "Position & request to taxi" }],
            },
            builder: [
              { label: "Facility", opts: ["Squawk Ground", "Squawk Tower"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Location & ATIS", opts: [`at the FBO with information ${w.atisWord}`, `at the FBO with information ${badAtis}`] },
              { label: "Request", opts: ["ready to taxi", "request progressive"] },
            ],
            atcReply: {
              role: "ground",
              speaker: "Squawk Ground · 121.7",
              text: real
                ? `${gndCall}, Squawk Ground, Runway 28 Left, taxi via Bravo, Foxtrot, hold short of Runway 28 Right — Express regional jet on two-mile final 28R.`
                : `${cs.abbrevSpoken}, Squawk Ground, Runway 28 Left, taxi via Bravo, Foxtrot, hold short of Runway 28 Right for landing Express jet.`,
              tts: `${gndTts}, Squawk Ground, runway two eight left, taxi via bravo, foxtrot, hold short of runway two eight right, traffic Express jet on final.`,
              setsAbbrev: true,
            },
          },
          {
            id: "readback-hs28r",
            kind: "readback",
            freqKey: "ground",
            prompt: "CRITICAL READBACK: Ground issued a hold-short instruction for Runway 28R! Read back Runway 28L, Bravo, Foxtrot, and hold short 28R.",
            hint: `Runway 28 Left via Bravo, Foxtrot, hold short of Runway 28 Right, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway: "28L",
              runwayCritical: true,
              taxiways: ["B", "F"],
              taxiCritical: true,
              holdShort: "28R",
            },
            readbackChallenge: {
              role: "ground",
              speaker: "Squawk Ground · 121.7",
              text: `${gndCall}, read back hold short Runway 28 Right!`,
              tts: `${gndTts}, read back hold short runway two eight right!`,
            },
            builder: [
              { label: "Route", opts: ["Runway 28 Left via Bravo, Foxtrot", "Runway 28 Right via Alpha"] },
              { label: "Mandatory Hold", opts: ["hold short of Runway 28 Right", "cross Runway 28 Right", "wilco"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, "Roger"] },
            ],
            atcConfirm: {
              role: "ground",
              speaker: "Squawk Ground · 121.7",
              text: `${gndCall}, readback correct.`,
              tts: `${gndTts}, readback correct.`,
            },
          },
          {
            id: "taxi-to-hs28r",
            kind: "taxi",
            routeHint: ["ramp", "ramp_edge", "twy_b_w", "twy_b_f", "hs_28r_f"],
            prompt: "Taxi out via Bravo to Foxtrot approaching Hot Spot HS 1 (Runway 10L/28R). Watch the Express jet landing on 28R!",
            choices: [
              {
                label: "Taxi via Bravo & Foxtrot — HOLD SHORT of Runway 28R",
                detail: "Stop behind the solid yellow bars and watch Express 412 land and clear 28R",
                correct: true,
                path: ["ramp_edge", "twy_b_w", "twy_b_f", "hs_28r_f"],
                // Choreographed: Express 412 ACTUALLY lands on 28R, rolls past Foxtrot, and exits West onto Bravo!
                trafficMoves: [
                  { id: "sw412", path: ["short_fin", "rwy_28r_md", "rwy_28r_w", "twy_b_w"], durationMs: 5600 },
                ],
              },
              {
                label: "Continue south across Runway 28R onto Alpha",
                detail: "Roll straight across without waiting",
                correct: false,
                incursion: true,
                atcScold: {
                  role: "ground",
                  speaker: "Squawk Ground · 121.7",
                  text: `${gndCall}, STOP! HOLD POSITION! You were instructed to hold short of Runway 28 Right — Express is landing on 28R!`,
                  tts: `${gndTts}, stop! Hold position! You were instructed to hold short of runway two eight right!`,
                },
                lesson: "Hot Spot HS 1: Stop completely behind the double solid yellow lines until ATC explicitly clears you across Runway 28R.",
              },
            ],
            arrivalAtc: {
              role: "ground",
              speaker: "Squawk Ground · 121.7",
              text: real
                ? `${gndCall}, Express is clear — cross Runway 28 Right at Foxtrot, no delay, continue via Alpha to 28 Left, contact tower eighteen-one at the end.`
                : `${cs.abbrevSpoken}, Express is clear — cross Runway 28 Right at Foxtrot, continue via Alpha to Runway 28 Left, contact Squawk Tower one one eight point one when ready.`,
              tts: real
                ? `${gndTts}, Express is clear, cross runway two eight right at foxtrot, no delay, continue via alfa to two eight left, contact tower eighteen one at the end.`
                : `${cs.abbrevTts}, Express is clear, cross runway two eight right at foxtrot, continue via alfa to runway two eight left, contact Squawk Tower one one eight point one.`,
            },
          },
          {
            id: "readback-cross28r",
            kind: "readback",
            freqKey: "ground",
            prompt: "Express 412 is clear! Read back your crossing clearance across Runway 28R, Alpha to 28L, and Tower frequency (118.1).",
            hint: `Cross Runway 28 Right at Foxtrot, Alpha to 28 Left, Tower 118.1, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              crossRunway: "28R",
              taxiways: ["A"], taxiCritical:true, crossAt:"F", destination:"28L",
              freq: "118.1",
              freqCritical: true,
            },
            readbackChallenge: {
              role: "ground",
              speaker: "Squawk Ground · 121.7",
              text: `${gndCall}, confirm crossing Runway 28 Right at Foxtrot.`,
              tts: `${gndTts}, confirm crossing runway two eight right at foxtrot.`,
            },
            builder: [
              { label: "Crossing", opts: ["Cross Runway 28 Right at Foxtrot", "Hold short Runway 28 Right"] },
              { label: "Continue & Freq", opts: ["Alpha to 28 Left, Tower 118.1", "Bravo to 28 Right, Ground 121.7"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, "Thanks, see ya"] },
            ],
          },
          {
            id: "taxi-across-28r",
            kind: "taxi",
            routeHint: ["hs_28r_f", "cross_28r", "twy_a_f", "twy_a_c", "twy_a_d", "twy_a_m", "hs_28l"],
            prompt: "Clear left and right on Runway 28R, cross promptly at Foxtrot, and follow central Taxiway Alpha east to Runway 28L.",
            choices: [
              {
                label: "Cross Rwy 28R at Foxtrot → Alpha → Hold Short Rwy 28L",
                detail: "Cross without delay and taxi east along Alpha to Mike",
                correct: true,
                path: ["cross_28r", "twy_a_f", "twy_a_c", "twy_a_d", "twy_a_m", "hs_28l"],
              },
            ],
          },
          {
            id: "tower-luaw-call",
            kind: "transmit",
            freqKey: "tower",
            prompt: "Switch to Squawk Tower (118.1) and report holding short of Runway 28L at Mike, ready for departure.",
            hint: `Squawk Tower, ${cs.fullSpoken}, holding short Runway 28 Left at Mike, ready for departure.`,
            evalSpec: {
              facility: ["squawk tower", "tower"],
              facilityLabel: "Squawk Tower",
              callsign: true,
              allowAbbrev: false,
              runway: "28L",
              runwayCritical: true,
              keywords: [{ any: ["ready", "departure", "takeoff", "holding short"], label: "Ready for departure" }],
            },
            builder: [
              { label: "Facility", opts: ["Squawk Tower", "Squawk Ground"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Position", opts: ["holding short Runway 28 Left at Mike, ready for departure", "crossing Runway 28 Right"] },
            ],
            atcReply: {
              role: "tower",
              speaker: "Squawk Tower · 118.1",
              text: `${cs.abbrevSpoken}, Squawk Tower, Runway 28 Left, line up and wait — wake turbulence caution, heavy departed 28R.`,
              tts: `${cs.abbrevTts}, Squawk Tower, runway two eight left, line up and wait. Caution wake turbulence.`,
              setsAbbrev: true,
            },
          },
          {
            id: "readback-luaw",
            kind: "readback",
            freqKey: "tower",
            prompt: "Tower said 'Line up and wait' — NOT cleared for takeoff! Read back accurately.",
            hint: `Runway 28 Left, line up and wait, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway: "28L",
              runwayCritical: true,
              keywords: [{ any: ["line up and wait","line up wait","lining up and waiting"], label: "Line up and wait", critical: true }],
            },
            builder: [
              { label: "Instruction", opts: ["Runway 28 Left, line up and wait", "Cleared for takeoff Runway 28 Left", "Holding short Runway 28 Left"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, "Wilco"] },
            ],
          },
          {
            id: "lineup-move",
            kind: "taxi",
            routeHint: ["hs_28l", "rwy_28l_lu"],
            prompt: "Pull onto Runway 28L and hold in position — do NOT start your takeoff roll yet!",
            choices: [
              {
                label: "Line Up on Runway 28L and WAIT",
                detail: "Align on centerline, brakes held, await takeoff clearance",
                correct: true,
                path: ["rwy_28l_lu"],
              },
              {
                label: "Line up and immediately take off",
                detail: "Full throttle without clearance",
                correct: false,
                incursion: true,
                atcScold: {
                  role: "tower",
                  speaker: "Squawk Tower · 118.1",
                  text: `${gndCall}, ABORT! You were ONLY cleared to line up and wait — NOT cleared for takeoff!`,
                  tts: `${gndTts}, cancel takeoff, hold position! You were only cleared to line up and wait!`,
                },
                lesson: "AIM 4-3-14: 'Line up and wait' authorizes taxiing onto the runway to await takeoff clearance — NEVER takeoff.",
              },
            ],
            arrivalAtc: {
              role: "tower",
              speaker: "Squawk Tower · 118.1",
              text: `${gndCall}, Runway 28 Left, cleared for takeoff, fly runway heading.`,
              tts: `${gndTts}, runway two eight left, cleared for takeoff, fly runway heading.`,
            },
          },
          {
            id: "readback-luaw-to",
            kind: "readback",
            freqKey: "tower",
            prompt: "Now you're cleared! Read back cleared for takeoff Runway 28L.",
            hint: `Cleared for takeoff Runway 28 Left, runway heading, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway: "28L",
              runwayCritical: true,
              keywords: [{ any: ["cleared for takeoff", "cleared takeoff"], label: "Cleared for takeoff", critical: true }],
            },
            builder: [
              { label: "Clearance", opts: ["Cleared for takeoff Runway 28 Left, runway heading", "Line up and wait Runway 28 Left"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
            ],
          },
          {
            id: "depart-hs1",
            kind: "taxi",
            routeHint: ["rwy_28l_lu", "rwy_28l_md", "upwind_28l"],
            prompt: "Cleared for takeoff Runway 28L — roll and climb out!",
            choices: [
              { label: "Takeoff Runway 28L", detail: "Climb runway heading 280°", correct: true, path: ["rwy_28l_md", "upwind_28l"] },
            ],
          },
        ],
      };
    },
  },

  {
    id: "sqr-arrival",
    airportId: "KSQR",
    kind: "towered",
    badge: "Towered · Arrival",
    level: "Towered 3",
    title: "Class C arrival: Approach, Tower, Ground",
    short: "Call Squawk Approach 10 miles out with the ATIS, switch to Tower, extend downwind behind a Cherokee, say your intentions, land 28R, and taxi in with Ground.",
    duration: "5 min",
    skills: ["Initial call", "Extend downwind", "Landing clearance", "Ground handoff"],
    order: 8,
    build(cs, w, realism, opts = {}) {
      const real = realism === "real";
      const isTnG = lapIntent(opts.intents, 0);
      const intent = intentPhrase(isTnG);
      const altIntent = intentPhrase(!isTnG);
      const shortCall = real ? cs.slangSpoken : cs.abbrevSpoken;
      const shortTts = real ? cs.slangTts : cs.abbrevTts;
      const badAtis = wrongAtisWord(w.atisWord);

      return {
        startNode: "outside",
        startFreq: "124.6",
        initialTraffic: [
          // High-poly low-wing Cherokee on 2-mile final for Runway 28R!
          { id: "ch412", nodeId: "final_2mi", model: "lowwing", role: "traffic1", label: "Cherokee 412M" },
        ],
        steps: [
          {
            id: "inbound-approach",
            kind: "transmit",
            freqKey: "approach",
            prompt: `You're 12 miles east of Squawk Regional at 5,500 ft with ATIS Information ${w.atisWord}, inbound to land. Say your intentions (full stop or touch and go) and call Squawk Approach (124.6) before entering Class C!`,
            hint: `Squawk Approach, ${cs.fullSpoken}, 12 miles east at 5,500 with information ${w.atisWord}, inbound Squawk Regional ${intent}.`,
            evalSpec: {
              facility: ["squawk approach", "squawk approach", "approach"],
              facilityLabel: "Squawk Approach",
              callsign: true,
              allowAbbrev: false,
              atis: true,
              altitude: 5500,
              keywords: [
                { any: ["12 miles east", "12 east"], label: "Position (12 miles east)", critical: true },
                intentSpec(isTnG, false),
              ],
            },
            builder: [
              { label: "Facility", opts: ["Squawk Approach", "Squawk Ground", "Squawk Traffic"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Position & Altitude", opts: ["12 miles east at 5,500", "12 miles east (no altitude)"] },
              { label: "ATIS & Intent", opts: [`with information ${w.atisWord}, inbound Squawk Regional ${intent}`, `with information ${w.atisWord}, inbound Squawk Regional ${altIntent}`, `with information ${badAtis}, inbound ${intent}`, "with the numbers, inbound"] },
            ],
            atcReply: {
              role: "approach",
              speaker: "Squawk Approach · 124.6",
              text: real
                ? `${cs.abbrevSpoken}, Squawk Approach, radar contact, Squawk Regional altimeter ${w.altimeter}, contact Squawk Tower eighteen-one.`
                : `${cs.abbrevSpoken}, Squawk Approach, radar contact, Squawk Regional altimeter ${w.altimeter}. Contact Squawk Tower on one one eight point one.`,
              tts: real
                ? `${cs.abbrevTts}, Squawk Approach, radar contact, contact Squawk Tower eighteen one.`
                : `${cs.abbrevTts}, Squawk Approach, radar contact, contact Squawk Tower one one eight point one.`,
              setsAbbrev: true,
            },
          },
          {
            id: "readback-tower-ho",
            kind: "readback",
            freqKey: "approach",
            prompt: "Acknowledge the handoff to Squawk Tower (118.1).",
            hint: `Squawk Tower 118.1, ${cs.abbrevSpoken}.`,
            evalSpec: { callsign: true, allowAbbrev: true, freq: "118.1", freqCritical: true },
            builder: [
              { label: "Handoff", opts: ["Squawk Tower 118.1", "Tower eighteen-one", "Squawk Ground 121.7"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, "See ya"] },
            ],
          },
          {
            id: "inbound-tower",
            kind: "transmit",
            freqKey: "tower",
            prompt: `Switch COM1 to Squawk Tower (118.1) and check in inbound from the east at 5,500 ft for ${intent}.`,
            hint: `Squawk Tower, ${cs.fullSpoken}, 12 miles east at 5,500, inbound ${intent}.`,
            evalSpec: {
              facility: ["squawk tower", "tower"],
              facilityLabel: "Squawk Tower",
              callsign: true,
              allowAbbrev: true,
              altitude: 5500,
              keywords: [
                { any: ["12 miles east", "12 east"], label: "Position (12 miles east)", critical: true },
                intentSpec(isTnG, false),
              ],
            },
            builder: [
              { label: "Facility", opts: ["Squawk Tower", "Squawk Approach"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Position & Alt", opts: ["12 miles east at 5,500", "12 miles east"] },
              { label: "Intent", opts: [`inbound ${intent}`, `inbound ${altIntent}`, `inbound ${isTnG ? "full stop" : "touch and go"}`] },
            ],
            atcReply: {
              role: "tower",
              speaker: "Squawk Tower · 118.1",
              text: `${cs.abbrevSpoken}, Squawk Tower, enter right downwind Runway 28 Right, report midfield.`,
              tts: `${cs.abbrevTts}, Squawk Tower, enter right downwind runway two eight right, report midfield.`,
              setsAbbrev: true,
            },
          },
          {
            id: "fly-midfield",
            kind: "taxi",
            routeHint: ["outside", "dw_entry", "dw_mid"],
            prompt: "Descend to pattern altitude (1,000 ft MSL) and join midfield right downwind Runway 28R.",
            choices: [
              {
                label: "Fly to Midfield Right Downwind (Runway 28R)",
                detail: "Descend smoothly to 1,000 ft north of Runway 28R",
                correct: true,
                path: ["dw_entry", "dw_mid"],
              },
            ],
          },
          {
            id: "report-midfield",
            kind: "transmit",
            freqKey: "tower",
            prompt: `You're abeam midfield on right downwind Runway 28R. Make your required midfield report to Squawk Tower (${intent}).`,
            hint: `Squawk Tower, ${cs.abbrevSpoken}, midfield right downwind Runway 28 Right, ${intent}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway: "28R",
              keywords: [
                { any: ["midfield right downwind", "right downwind"], label: "Midfield right downwind", critical: true },
                intentSpec(isTnG, false),
              ],
            },
            builder: [
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              { label: "Report", opts: [`midfield right downwind Runway 28 Right, ${intent}`, `midfield right downwind Runway 28 Right, ${altIntent}`, "midfield right downwind Runway 28 Right", "turning final Runway 28 Right"] },
            ],
            atcReply: {
              role: "tower",
              speaker: "Squawk Tower · 118.1",
              text: real
                ? `${shortCall}, extend downwind, I'll call your base — number two following a Cherokee on two-mile final 28R.`
                : `${cs.abbrevSpoken}, extend downwind, I will call your base. Number two following Cherokee 412M on two-mile final Runway 28 Right.`,
              tts: `${shortTts}, extend downwind, I'll call your base. Number two following a Cherokee on two mile final two eight right.`,
            },
          },
          {
            id: "readback-extend",
            kind: "readback",
            freqKey: "tower",
            prompt: "Read back 'extend downwind' and tell Tower you're looking for (or have) the Cherokee in sight.",
            hint: `Extend downwind, looking for the Cherokee, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              keywords: [{ any: ["extend downwind","extending downwind","extend right downwind"],label:"Extend downwind",critical:true }, {any:["looking","negative contact","traffic in sight"],label:"Traffic report",critical:true }],
            },
            builder: [
              { label: "Response", opts: ["Extend downwind, traffic in sight", "Extend downwind, looking for traffic", "Turning base now"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, "Roger"] },
            ],
          },
          {
            id: "fly-extend",
            kind: "taxi",
            routeHint: ["dw_mid", "dw_ext"],
            prompt: "Extend eastbound on right downwind while Cherokee 412M lands on 28R and clears onto Charlie!",
            choices: [
              {
                label: "Extend Right Downwind & Watch Cherokee 412M Land",
                detail: "Maintain 1,000 ft while Cherokee touches down and exits onto Charlie",
                correct: true,
                path: ["dw_ext"],
                // Choreographed: Cherokee 412M actually lands on 28R, rolls out, and turns off onto Charlie!
                trafficMoves: [
                  { id: "ch412", path: ["short_fin", "rwy_28r_md", "clear_c_s"], durationMs: 5200 },
                ],
              },
              {
                label: "Turn Base Immediately",
                detail: "Cut in ahead of Cherokee 412M",
                correct: false,
                incursion: true,
                atcScold: {
                  role: "tower",
                  speaker: "Squawk Tower · 118.1",
                  text: `${shortCall}, I said EXTEND downwind! Roll back out — Cherokee is right below you on final!`,
                  tts: `${shortTts}, roll back out on downwind! I instructed you to extend downwind!`,
                },
                lesson: "When Tower says 'Extend downwind, I'll call your base,' keep flying downwind until cleared to turn base.",
              },
            ],
            arrivalAtc: {
              role: "tower",
              speaker: "Squawk Tower · 118.1",
              text: isTnG
                ? `${shortCall}, Cherokee is clear — turn right base now, Runway 28 Right cleared touch and go, make right closed traffic, wind ${w.windDir} at ${w.windSpd}.`
                : `${shortCall}, Cherokee is clear — turn right base now, Runway 28 Right cleared to land, wind ${w.windDir} at ${w.windSpd}.`,
              tts: isTnG
                ? `${shortTts}, Cherokee is clear, turn right base now, runway two eight right cleared touch and go, make right closed traffic.`
                : `${shortTts}, Cherokee is clear, turn right base now, runway two eight right cleared to land.`,
            },
          },
          {
            id: "readback-land",
            kind: "readback",
            freqKey: "tower",
            prompt: isTnG
              ? "Cherokee 412M is physically clear on Charlie — read back cleared touch and go Runway 28R, right closed traffic!"
              : "Cherokee 412M is physically clear on Charlie — read back your landing clearance for Runway 28R!",
            hint: isTnG
              ? `Turn base, Runway 28 Right cleared touch and go, right closed traffic, ${cs.abbrevSpoken}.`
              : `Turn base, Runway 28 Right cleared to land, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway: "28R",
              runwayCritical: true,
              keywords: isTnG
                ? [{ any: ["touch and go", "touch n go", "cleared touch"], label: "Cleared touch and go", critical: true }]
                : [{ any: ["cleared to land"], label: "Cleared to land", critical: true }],
            },
            builder: [
              {
                label: "Clearance",
                opts: isTnG
                  ? ["Runway 28 Right, cleared touch and go, right closed traffic", "Runway 28 Left, cleared to land", "Roger"]
                  : ["Runway 28 Right, cleared to land", "Runway 28 Left, cleared to land", "Roger"],
              },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
            ],
          },
          ...buildRegionalLandingTail(cs, w, realism, isTnG, { intents: opts.intents || [], lap: 0,
            prefix: "arr",
            fromNode: "dw_ext",
            includeGroundHandoff: true,
            includeFboTaxi: true,
          }),
        ],
      };
    },
  },

  {
    id: "sqr-pattern-slang",
    airportId: "KSQR",
    kind: "towered",
    badge: "Towered · Pattern work",
    level: "Towered 4",
    title: "Tower pattern work: short approach, option, go-around",
    short: "Fast real-world Tower cadence: accept or refuse a short approach, fly the option, and go around when the runway isn't clear.",
    duration: "4 min",
    skills: ["Short approach", "Cleared for the option", "Go-around readback"],
    order: 9,
    build(cs, w, realism, opts = {}) {
      const isTnG = lapIntent(opts.intents, 0);
      const shortCall = realism === "real" ? cs.slangSpoken : cs.abbrevSpoken;
      const shortTts = realism === "real" ? cs.slangTts : cs.abbrevTts;

      return {
        startNode: "dw_mid",
        startFreq: "118.1",
        initialTraffic: [
          { id: "c172-94k", nodeId: "rwy_28r_lu", model: "c172", role: "traffic1", label: "Skyhawk 94K" },
        ],
        steps: [
          {
            id: "opt-request",
            kind: "transmit",
            freqKey: "tower",
            prompt: "You're midfield right downwind for Runway 28R at Squawk Regional. Call Squawk Tower (118.1) and request 'the option'.",
            hint: `Squawk Tower, ${cs.abbrevSpoken}, midfield right downwind Runway 28 Right, request the option.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway: "28R",
              keywords: [{ any: ["midfield right downwind", "right downwind"], label: "Midfield right downwind", critical: true }, { any: ["option", "touch and go"], label: "Request the option" }],
            },
            builder: [
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              { label: "Position", opts: ["midfield right downwind Runway 28 Right", "turning final Runway 28 Right"] },
              { label: "Request", opts: ["request the option", "request taxi to ramp"] },
            ],
            atcReply: {
              role: "tower",
              speaker: "Squawk Tower · 118.1",
              text: `${shortCall}, make short approach, Runway 28 Right cleared for the option — got a regional jet on six-mile final.`,
              tts: `${shortTts}, make short approach, runway two eight right cleared for the option, jet on six mile final.`,
              setsAbbrev: true,
            },
          },
          {
            id: "readback-option",
            kind: "readback",
            freqKey: "tower",
            prompt: "Tower asked for a short approach and cleared you for the option! Read it back (or say 'unable' if uncomfortable).",
            hint: `Make short approach, Runway 28 Right cleared for the option, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway: "28R",
              runwayCritical: true,
              keywords: [{any:["option"],label:"Option clearance",critical:true},{any:["short approach"],label:"Short approach",critical:true}],
            },
            builder: [
              { label: "Readback", opts: ["Make short approach, Runway 28 Right cleared for the option", "Unable short approach, request normal pattern", "Roger"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
            ],
          },
          ...(opts.unable ? normalPattern(cs) : [
          {
            id: "fly-short-app",
            kind: "taxi",
            routeHint: ["dw_mid", "base_28r", "short_fin"],
            prompt: "Turn an early right base onto short final for Runway 28R — keep your eyes on Skyhawk 94K ahead on the runway!",
            choices: [
              {
                label: "Fly Short Approach → Short Final Runway 28R",
                detail: "Watch Skyhawk 94K rolling slowly down Runway 28R",
                correct: true,
                path: ["base_28r", "short_fin"],
                // Skyhawk 94K is still rolling down the runway -> genuine reason for Tower's Go-Around!
                trafficMoves: [
                  { id: "c172-94k", path: ["rwy_28r_md"], durationMs: 4800 },
                ],
              },
            ],
            arrivalAtc: {
              role: "tower",
              speaker: "Squawk Tower · 118.1",
              text: `${shortCall}, GO AROUND! Skyhawk 94K still rolling on 28 Right — climb straight ahead, make right traffic Runway 28 Right.`,
              tts: `${shortTts}, go around! Traffic still on two eight right! Climb straight ahead, right traffic two eight right.`,
            },
          },
          {
            id: "readback-goaround",
            kind: "readback",
            freqKey: "tower",
            prompt: "Fly the go-around using your aircraft’s procedure. When able, acknowledge the go-around and pattern instructions.",
            hint: `Going around, right traffic Runway 28 Right, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway:"28R",runwayCritical:true,keywords: [{ any: ["go around", "going around"], label: "Going around", critical: true },{any:["right traffic","right closed traffic"],label:"Right traffic",critical:true}],
            },
            builder: [
              { label: "Acknowledge", opts: ["Going around, right traffic Runway 28 Right", "Continuing to land Runway 28 Right", "Standby"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
            ],
          },
          {
            id: "fly-goaround",
            kind: "taxi",
            routeHint: ["short_fin", "go_around", "crosswind", "dw_mid"],
            prompt: "Execute the go-around! Climb out, offset slightly right so you can watch Skyhawk 94K exit onto Foxtrot, and rejoin right downwind 28R.",
            choices: [
              {
                label: "Execute Go-Around → Rejoin Right Downwind 28R",
                detail: "Full power, climb 74 kt, watch Skyhawk 94K clear Runway 28R at Foxtrot",
                correct: true,
                path: ["go_around", "crosswind", "dw_mid"],
                // Skyhawk 94K finishes rolling out and physically exits onto Foxtrot clear of Runway 28R!
                trafficMoves: [
                  { id: "c172-94k", path: ["rwy_28r_ex", "clear_f", "twy_b_f"], durationMs: 4600 },
                ],
              },
              {
                label: "Ignore Tower & land anyway",
                detail: "Touch down behind Skyhawk 94K",
                correct: false,
                incursion: true,
                atcScold: {
                  role: "tower",
                  speaker: "Squawk Tower · 118.1",
                  text: `${shortCall}, GO AROUND IMMEDIATELY! Runway 28 Right is occupied — possible pilot deviation!`,
                  tts: `${shortTts}, go around immediately! Runway two eight right is occupied!`,
                },
                lesson: "A Tower go-around instruction is mandatory. Never land on an occupied runway.",
              },
            ],
            arrivalAtc: {
              role: "tower",
              speaker: "Squawk Tower · 118.1",
              text: isTnG
                ? `${shortCall}, nice go-around — Skyhawk is clear on Foxtrot, Runway 28 Right cleared touch and go, make right closed traffic.`
                : `${shortCall}, nice go-around — Skyhawk is clear on Foxtrot, Runway 28 Right cleared to land.`,
              tts: isTnG
                ? `${shortTts}, nice go around, Skyhawk is clear, runway two eight right cleared touch and go, right closed traffic.`
                : `${shortTts}, nice go around, Skyhawk is clear, runway two eight right cleared to land.`,
            },
          },
          {
            id: "readback-final-land",
            kind: "readback",
            freqKey: "tower",
            prompt: isTnG
              ? "Runway 28R is clear! Read back cleared touch and go Runway 28R, right closed traffic."
              : "Runway 28R is clear! Read back cleared to land Runway 28R.",
            hint: isTnG
              ? `Runway 28 Right cleared touch and go, right closed traffic, ${cs.abbrevSpoken}.`
              : `Runway 28 Right cleared to land, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway: "28R",
              runwayCritical: true,
              keywords: isTnG
                ? [{ any: ["touch and go", "touch n go", "cleared touch"], label: "Cleared touch and go", critical: true }]
                : [{ any: ["cleared to land"], label: "Cleared to land", critical: true }],
            },
            builder: [
              {
                label: "Clearance",
                opts: isTnG
                  ? ["Runway 28 Right, cleared touch and go, right closed traffic", "Going around again"]
                  : ["Runway 28 Right, cleared to land", "Going around again"],
              },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
            ],
          },
          ...buildRegionalLandingTail(cs, w, realism, isTnG, { intents: opts.intents || [], lap: 0,
            prefix: "pat",
            fromNode: "dw_mid",
            includeGroundHandoff: false,
            includeFboTaxi: false,
          }),
          ]),
        ],
      };
    },
  },

  {
    id: "sqr-standby-trap",
    airportId: "KSQR",
    kind: "towered",
    badge: "Towered · Class C entry",
    level: "Towered 5",
    title: "Class C entry: when \"standby\" is not permission",
    short: "Learn the 14 CFR 91.130 two-way communication rule: \"Aircraft calling, standby\" means stay outside Class C; your callsign plus \"standby\" means you may enter.",
    duration: "4 min",
    skills: ["Two-way communication", "Hold outside Class C", "Traffic advisory"],
    order: 10,
    build(cs, w, realism, opts = {}) {
      const real = realism === "real";
      const isTnG = lapIntent(opts.intents, 0);
      const intent = intentPhrase(isTnG);
      const altIntent = intentPhrase(!isTnG);
      const shortCall = real ? cs.slangSpoken : cs.abbrevSpoken;
      const shortTts = real ? cs.slangTts : cs.abbrevTts;
      const badAtis = wrongAtisWord(w.atisWord);

      return {
        startNode: "outside",
        startFreq: "124.6",
        initialTraffic: [
          { id: "m77x", nodeId: "dw_mid", model: "lowwing", label: "Mooney 77X" },
          { id: "sw901", nodeId: "final_2mi", model: "jet", label: "Express 901" },
        ],
        steps: [
          {
            id: "st-call1",
            kind: "transmit",
            freqKey: "approach",
            prompt: `You're 12 miles east of Squawk Regional at 5,500 ft outside the charted Class C shelf with ATIS Information ${w.atisWord}, inbound to land. Say your intentions (full stop or touch and go) and call Squawk Approach (124.6).`,
            hint: `Squawk Approach, ${cs.fullSpoken}, 12 miles east at 5,500 with information ${w.atisWord}, inbound Squawk Regional ${intent}.`,
            evalSpec: {
              facility: ["squawk approach", "squawk approach", "approach"],
              facilityLabel: "Squawk Approach",
              callsign: true,
              allowAbbrev: false,
              atis: true,
              altitude: 5500,
              keywords: [
                { any: ["12 miles east", "12 east"], label: "Position (12 miles east)", critical: true },
                intentSpec(isTnG, false),
              ],
            },
            builder: [
              { label: "Facility", opts: ["Squawk Approach", "Squawk Ground"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Position & Altitude", opts: ["12 miles east at 5,500", "12 miles east (no altitude)"] },
              { label: "ATIS & Intent", opts: [`with information ${w.atisWord}, inbound Squawk Regional ${intent}`, `with information ${w.atisWord}, inbound Squawk Regional ${altIntent}`, `with information ${badAtis}, inbound`] },
            ],
            atcReply: {
              role: "approach",
              speaker: "Squawk Approach · 124.6",
              text: "Aircraft calling, standby — working heavy arrivals.",
              tts: "Aircraft calling, standby.",
            },
          },
          {
            id: "st-decision",
            kind: "taxi",
            routeHint: [],
            prompt: `TRAP (14 CFR 91.130): Squawk Approach said "Aircraft calling, standby" — WITHOUT your callsign! Can you enter Squawk Regional's Class C airspace right now?`,
            choices: [
              {
                label: "Remain OUTSIDE Class C (Orbit / Slow Down)",
                detail: "Maintain safe separation from the boundary.",
                correct: true,
                path: ["outside"],
                // Express 901 lands and clears while we wait outside Class C
                trafficMoves: [
                  { id: "sw901", path: ["short_fin", "rwy_28r_md", "clear_c_s"], durationMs: 4200 },
                ],
              },
              {
                label: "Continue straight into Squawk Regional Class C",
                detail: "Proceed toward the airport",
                correct: false,
                incursion: true,
                atcScold: {
                  role: "approach",
                  speaker: "Squawk Approach · 124.6",
                  text: `Unidentified VFR aircraft east of Squawk Regional, turn right immediately — you entered Class Charlie WITHOUT two-way radio communication!`,
                  tts: `Unidentified aircraft east of Squawk Regional, turn away immediately! You entered Class Charlie without two way communications!`,
                },
                lesson: "14 CFR 91.130 & AIM 3-2-4: 'Aircraft calling, standby' does NOT establish two-way comms. You MUST hear YOUR callsign before entering Class C!",
              },
            ],
            arrivalAtc: {
              role: "approach",
              speaker: "Squawk Approach · 124.6",
              text: `${cs.fullSpoken}, Squawk Approach, radar contact 10 east, squawk 0421 — contact Squawk Tower 118.1.`,
              tts: `${cs.fullTts}, Squawk Approach, radar contact, contact Squawk Tower one one eight point one.`,
            },
          },
          {
            id: "st-call-twr",
            kind: "transmit",
            freqKey: "tower",
            prompt: `Now you have two-way comms! Switch to Squawk Tower (118.1) and check in inbound from the east for ${intent}.`,
            hint: `Squawk Tower, ${cs.fullSpoken}, 12 miles east at 5,500, inbound ${intent}.`,
            evalSpec: {
              facility: ["squawk tower", "tower"],
              facilityLabel: "Squawk Tower",
              callsign: true,
              allowAbbrev: true,
              altitude: 5500,
              keywords: [
                { any: ["12 miles east", "12 east"], label: "Position (12 miles east)", critical: true },
                intentSpec(isTnG, false),
              ],
            },
            builder: [
              { label: "Facility", opts: ["Squawk Tower", "Squawk Approach"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Report", opts: [`12 miles east at 5,500, inbound ${intent}`, `12 miles east at 5,500, inbound ${altIntent}`, "12 miles east"] },
            ],
            atcReply: {
              role: "tower",
              speaker: "Squawk Tower · 118.1",
              text: `${cs.abbrevSpoken}, Squawk Tower, enter right downwind Runway 28 Right, traffic is Mooney 77X midfield downwind.`,
              tts: `${cs.abbrevTts}, Squawk Tower, enter right downwind runway two eight right, traffic Mooney midfield downwind.`,
              setsAbbrev: true,
            },
          },
          {
            id: "st-rb-entry",
            kind: "readback",
            freqKey: "tower",
            prompt: "Acknowledge right downwind Runway 28R and respond to the Mooney traffic advisory (never just say 'Roger'!).",
            hint: `Enter right downwind Runway 28 Right, looking for the Mooney, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway: "28R",
              runwayCritical: true,
              keywords: [
                { any: ["right downwind", "downwind"], label: "Right downwind", critical: true },
                { any: ["looking", "traffic in sight", "negative contact", "mooney", "sight"], label: "Traffic status (in sight / looking)", critical: true },
              ],
            },
            builder: [
              { label: "Entry", opts: ["Enter right downwind Runway 28 Right", "Straight in Runway 10 Left"] },
              { label: "Traffic", opts: ["looking for the Mooney", "traffic in sight", "roger"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
            ],
          },
          {
            id: "st-fly-dw",
            kind: "taxi",
            routeHint: ["outside", "dw_entry", "dw_mid"],
            prompt: "Descend to 1,000 ft and enter right downwind Runway 28R while Mooney 77X turns base and lands ahead of you.",
            choices: [
              {
                label: "Enter Right Downwind Runway 28R",
                detail: "Keep visual separation as Mooney 77X lands and clears onto Charlie",
                correct: true,
                path: ["dw_entry", "dw_mid"],
                trafficMoves: [
                  { id: "m77x", path: ["base_28r", "final_28r", "rwy_28r_md", "clear_c_s"], durationMs: 6000 },
                ],
              },
            ],
            arrivalAtc: {
              role: "tower",
              speaker: "Squawk Tower · 118.1",
              text: isTnG
                ? `${shortCall}, Mooney is clear — Runway 28 Right cleared touch and go, make right closed traffic, wind ${w.windDir} at ${w.windSpd}.`
                : `${shortCall}, Mooney is clear — Runway 28 Right cleared to land, wind ${w.windDir} at ${w.windSpd}.`,
              tts: isTnG
                ? `${shortTts}, Mooney is clear, runway two eight right cleared touch and go, right closed traffic.`
                : `${shortTts}, Mooney is clear, runway two eight right cleared to land.`,
            },
          },
          {
            id: "st-rb-land",
            kind: "readback",
            freqKey: "tower",
            prompt: isTnG
              ? "Read back cleared touch and go Runway 28R, right closed traffic!"
              : "Read back your landing clearance for Runway 28R!",
            hint: isTnG
              ? `Runway 28 Right cleared touch and go, right closed traffic, ${cs.abbrevSpoken}.`
              : `Runway 28 Right cleared to land, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway: "28R",
              runwayCritical: true,
              keywords: isTnG
                ? [{ any: ["touch and go", "touch n go", "cleared touch"], label: "Cleared touch and go", critical: true }]
                : [{ any: ["cleared to land"], label: "Cleared to land", critical: true }],
            },
            builder: [
              {
                label: "Clearance",
                opts: isTnG
                  ? ["Runway 28 Right, cleared touch and go, right closed traffic", "Holding short 28 Right"]
                  : ["Runway 28 Right, cleared to land", "Holding short 28 Right"],
              },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
            ],
          },
          ...buildRegionalLandingTail(cs, w, realism, isTnG, { intents: opts.intents || [], lap: 0,
            prefix: "st",
            fromNode: "dw_mid",
            includeGroundHandoff: false,
            includeFboTaxi: false,
          }),
        ],
      };
    },
  },

  // ======================== START HERE · FIRST PATTERN (SQUAWK FIELD) ========================
  {
    id: "sqf-pattern-first",
    airportId: "KSQF",
    kind: "nontowered",
    badge: "Non-towered · Pattern",
    level: "Start here",
    title: "Your first traffic pattern",
    short: "You're already on right downwind for Runway 30 at Squawk Field. Call downwind, base and final. On final, say \"touch and go\" to fly another lap or \"full stop\" to land.",
    duration: "3–8 min",
    skills: ["Downwind, base, final", "Say your intentions", "Touch-and-go laps"],
    order: 1,
    build(cs, w, realism, opts = {}) {
      const isTnG = lapIntent(opts.intents, 0);
      return {
        startNode: "dw_30",
        startFreq: "122.8",
        initialTraffic: [],
        steps: [
          {
            id: "pf-downwind",
            lap: 0,
            kind: "transmit",
            freqKey: "ctaf",
            prompt: "You're on right downwind for Runway 30 at 1,000 ft (pattern altitude). At a non-towered field nobody answers: you tell other pilots where you are. Say who you're talking to, who you are, where you are, and end with the airport name.",
            hint: `Squawk Field traffic, ${cs.fullSpoken}, right downwind Runway 30, Squawk Field.`,
            ref: "AIM 4-1-9",
            evalSpec: {
              facility: ["squawk field"],
              facilityLabel: "Squawk Field traffic",
              callsign: true,
              allowAbbrev: true,
              runway: "30",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [
                { any: ["right downwind"], label: "Right downwind", critical: true },
                intentSpec(isTnG, false, true),
              ],
            },
            builder: [
              { label: "Start", opts: ["Squawk Field traffic", "Squawk Tower"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Leg", opts: ["right downwind Runway 30", "left downwind Runway 30"] },
              { label: "End", opts: ["Squawk Field", ""] },
            ],
          },
          ...buildFieldPatternTail(cs, isTnG, { intents: opts.intents || [], lap: 0, prefix: "pf", fromExt: false }),
        ],
      };
    },
  },

  // ======================== NON-TOWERED CTAF · KSQF (SQUAWK FIELD · FICTIONAL) ========================
  {
    id: "sqf-dep",
    airportId: "KSQF",
    kind: "nontowered",
    badge: "Non-towered · Departure",
    level: "Non-towered 2",
    title: "Non-towered departure on Runway 30",
    short: "Listen to the AWOS, announce your taxi and takeoff on the CTAF, and depart the right-traffic pattern to the north.",
    duration: "4 min",
    skills: ["AWOS", "Taxi call", "Takeoff call", "Departing the pattern"],
    order: 2,
    build(cs, w, realism) {
      return {
        startNode: "ramp",
        startFreq: "118.325",
        initialTraffic: [
          { id: "eul-c172", nodeId: "runup", model: "c172", label: "Skyhawk 214E" },
        ],
        steps: [
          {
            id: "awos",
            kind: "listen",
            freqKey: "awos",
            prompt: "Listen to Squawk Field AWOS on 118.325 to determine wind, altimeter, and active runway (Runway 30 = right traffic, Runway 12 = left traffic).",
            broadcast: buildAtisBroadcast({ name: "Squawk Field", shortName: "Squawk Field", type: "nontowered", activeRunway: "30", freqs: { awos: { freq: "118.325" } } }, w, realism),
            nextLabel: "Switch to Squawk Field CTAF (122.8)",
            autoTuneNext: "122.8",
            coaching: "KSQF Runway 30 uses RIGHT traffic (northeast of the field) to stay clear of the helicopter training area to the southwest!",
          },
          {
            id: "ctaf-taxi",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: "Make your taxi call on Squawk Field Traffic (122.8): Airport name, full callsign, the FBO ramp, taxiing via Alpha to Runway 30, airport name.",
            hint: `Squawk Field traffic, ${cs.fullSpoken}, taxiing from the FBO ramp to Runway 30 via Alpha, Squawk Field.`,
            evalSpec: {
              facility: ["squawk field"],
              facilityLabel: "Squawk Field traffic",
              callsign: true,
              allowAbbrev: false,
              runway: "30",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [{ any: ["taxi", "taxiing", "ramp", "fbo"], label: "Intentions (taxiing to Runway 30)" }],
            },
            builder: [
              { label: "Start", opts: ["Squawk Field traffic", "Squawk Field Ground", "Squawk Field tower"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Position & Intent", opts: ["taxiing from the FBO ramp to Runway 30 via Alpha", "taxiing to the active"] },
              { label: "Closing", opts: ["Squawk Field", "over"] },
            ],
          },
          {
            id: "taxi-eul",
            kind: "taxi",
            routeHint: ["ramp", "twy_a_w", "twy_a_mid", "twy_a_a3", "twy_a_e", "hs_30"],
            prompt: "Taxi southeast down parallel Taxiway Alpha to the Runway 30 hold-short line while Skyhawk 214E departs ahead.",
            choices: [
              {
                label: "Taxi via Alpha → Hold Short Runway 30",
                detail: "Watch Skyhawk 214E take off and depart right crosswind",
                correct: true,
                path: ["twy_a_w", "twy_a_mid", "twy_a_a3", "twy_a_e", "hs_30"],
                // Skyhawk 214E actually taxis onto 30, takes off, and climbs out right crosswind!
                trafficMoves: [
                  { id: "eul-c172", path: ["twy_a_e", "hs_30", "rwy_30_lu", "rwy_30_mid", "upwind_30", "cross_30"], durationMs: 6800 },
                ],
              },
            ],
          },
          {
            id: "ctaf-depart",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: "Run-up done, final is clear (look both ways!). Announce taking Runway 30 for departure to the north.",
            hint: `Squawk Field traffic, ${cs.fullSpoken}, departing Runway 30, northbound departure, Squawk Field.`,
            evalSpec: {
              facility: ["squawk field"],
              facilityLabel: "Squawk Field traffic",
              callsign: true,
              allowAbbrev: true,
              runway: "30",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [{ any: ["departing", "taking", "takeoff", "north", "northbound"], label: "Departing Runway 30" }],
            },
            builder: [
              { label: "Start", opts: ["Squawk Field traffic", "Squawk Field tower"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Action", opts: ["departing Runway 30, northbound departure", "taking the active, any traffic please advise"] },
              { label: "Closing", opts: ["Squawk Field", ""] },
            ],
          },
          {
            id: "takeoff-eul",
            kind: "taxi",
            routeHint: ["hs_30", "rwy_30_lu", "rwy_30_mid", "upwind_30", "cross_30", "dep_ne"],
            prompt: "Take Runway 30, climb runway heading 300°, then turn right crosswind (KSQF Rwy 30 right traffic) to depart north!",
            choices: [
              { label: "Takeoff Runway 30 & Depart Right Crosswind North", detail: "Rotate 55 kt, climb 74 kt, right turn at TPA - 300 ft", correct: true, path: ["rwy_30_lu", "rwy_30_mid", "upwind_30", "cross_30", "dep_ne"] },
            ],
          },
        ],
      };
    },
  },

  {
    id: "sqf-inbound",
    airportId: "KSQF",
    kind: "nontowered",
    badge: "Non-towered · Arrival",
    level: "Non-towered 3",
    title: "Arriving: the 45° entry to downwind",
    short: "Make the 10-mile call, enter right downwind on the 45° at pattern altitude, call every leg, and say your intentions on final.",
    duration: "5 min",
    skills: ["10-mile call", "45° entry", "Every pattern leg", "Intentions on final"],
    order: 3,
    build(cs, w, realism, opts = {}) {
      const isTnG = lapIntent(opts.intents, 0);
      const intent = intentPhrase(isTnG);
      const altIntent = intentPhrase(!isTnG);
      return {
        startNode: "inbound_ne",
        startFreq: "122.8",
        initialTraffic: [],
        steps: [
          {
            id: "ctaf-10mi",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: `You checked Squawk Field AWOS (wind ${w.windDir} at ${w.windSpd}) and are 10 miles northeast at 4,500 ft. Make your 10-mile inbound call on 122.8 for Right Downwind Runway 30.`,
            hint: `Squawk Field traffic, ${cs.fullSpoken}, 10 miles northeast at 4,500, inbound right downwind Runway 30, Squawk Field.`,
            evalSpec: {
              facility: ["squawk field"],
              facilityLabel: "Squawk Field traffic",
              callsign: true,
              allowAbbrev: false,
              altitude: 4500,
              runway: "30",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [
                { any: ["10 miles northeast","10 northeast"], label: "Position (10 miles northeast)", critical: true },
                { any: ["right downwind"], label: "Inbound for right downwind Runway 30", critical: true },
              ],
            },
            builder: [
              { label: "Start", opts: ["Squawk Field traffic", "Squawk Field tower"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Position & Altitude", opts: ["10 miles northeast at 4,500", "10 miles northeast (no altitude)"] },
              { label: "Intent & End", opts: [`inbound right downwind Runway 30, Squawk Field`, "inbound for the active, please advise"] },
            ],
          },
          {
            id: "fly-to-45",
            kind: "taxi",
            routeHint: ["inbound_ne", "entry_45", "dw_30"],
            prompt: "Descend to pattern altitude (1,000 ft MSL) and fly the 45° entry into midfield Right Downwind Runway 30.",
            choices: [
              { label: "Join 45° Entry → Right Downwind Runway 30", detail: "Standard AC 90-66C right-traffic pattern entry at KSQF", correct: true, path: ["entry_45", "dw_30"] },
            ],
          },
          {
            id: "ctaf-downwind",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: `You're entering right downwind Runway 30 at 1,000 ft. Announce entering right downwind — include "Squawk Field" at the end!`,
            hint: `Squawk Field traffic, ${cs.abbrevSpoken}, entering right downwind Runway 30, Squawk Field.`,
            evalSpec: {
              facility: ["squawk field"],
              facilityLabel: "Squawk Field traffic",
              callsign: true,
              allowAbbrev: true,
              runway: "30",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [
                { any: ["right downwind", "downwind"], label: "Right downwind", critical: true },
                intentSpec(isTnG, false, true),
              ],
            },
            builder: [
              { label: "Start", opts: ["Squawk Field traffic"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              { label: "Leg & Intent", opts: [`entering right downwind Runway 30`, "entering right downwind Runway 30", "on downwind for the active"] },
              { label: "End", opts: ["Squawk Field", ""] },
            ],
          },
          ...buildFieldPatternTail(cs, isTnG, { intents: opts.intents || [], lap: 0,
            prefix: "ctaf",
            fromExt: false,
            clearHint: `Squawk Field traffic, ${cs.abbrevSpoken}, clear of Runway 30 on Alpha, taxiing to the FBO, Squawk Field.`,
          }),
        ],
      };
    },
  },

  {
    id: "sqf-busy-saturday",
    airportId: "KSQF",
    kind: "nontowered",
    badge: "Non-towered · Traffic",
    level: "Non-towered 4",
    title: "Busy pattern: follow traffic",
    short: "A Bonanza is on a straight-in and a Cub is in the pattern. Extend downwind, follow them as number two, and wait until the runway is clear.",
    duration: "5 min",
    skills: ["Listen and picture traffic", "Extend downwind", "Number two"],
    order: 4,
    build(cs, w, realism, opts = {}) {
      const isTnG = lapIntent(opts.intents, 0);
      return {
        startNode: "dw_30",
        startFreq: "122.8",
        initialTraffic: [
          // High-poly V-Tail Bonanza on 3-mile straight-in + Yellow J-3 Cub rolling out on Runway 30!
          { id: "bonanza", nodeId: "final_3mi", model: "bonanza", role: "traffic1", label: "Bonanza 44B" },
          { id: "cub", nodeId: "rwy_30_mid", model: "cub", role: "traffic2", label: "Yellow Cub" },
        ],
        steps: [
          {
            id: "listen-busy-1",
            kind: "listen",
            freqKey: "ctaf",
            prompt: "Busy Saturday on Squawk Field 122.8! Listen to Bonanza 44B on 3-mile straight-in FIRST — watch where they are in relation to Runway 30.",
            broadcast: {
              role: "traffic1",
              trafficId: "bonanza",
              speaker: "CTAF Traffic (Bonanza 44B) · 122.8",
              text: "Squawk Field traffic, Bonanza Four Four Bravo, three-mile straight-in Runway 30, full stop, Squawk Field.",
              tts: "Squawk Field traffic, Bonanza four four bravo, three mile straight in runway three zero, full stop, Squawk Field.",
              cue: "Bonanza 44B is on a 3-mile straight-in for Runway 30, ahead of you. Let it land first: you'll be number 2, following it.",
            },
            nextLabel: "Frequency clear — respond to Bonanza",
            coaching: "Fast Bonanzas and twins regularly fly straight-ins at KSQF. Spot them on 3D & GPS, communicate, and extend downwind to keep spacing safe!",
          },
          {
            id: "ctaf-sequence",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: "You're on right downwind Runway 30 and spot Bonanza 44B on a 3-mile straight-in. Announce extending right downwind to follow the Bonanza number two.",
            hint: `Squawk Field traffic, ${cs.abbrevSpoken}, right downwind Runway 30, extending downwind to follow the Bonanza on final, number two, Squawk Field.`,
            evalSpec: {
              facility: ["squawk field"],
              facilityLabel: "Squawk Field traffic",
              callsign: true,
              allowAbbrev: true,
              runway: "30",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [
                { any: ["extend", "extending", "follow", "following", "number two", "number 2", "bonanza", "sight"], label: "Extending downwind / following Bonanza", critical: true },
              ],
            },
            builder: [
              { label: "Start", opts: ["Squawk Field traffic"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              { label: "Plan", opts: ["right downwind 30, extending to follow the Bonanza number two", "turning base 30 right now, I have right of way"] },
              { label: "End", opts: ["Squawk Field", ""] },
            ],
            atcReply: {
              role: "traffic1",
              trafficId: "bonanza",
              speaker: "CTAF Traffic (Bonanza 44B) · 122.8",
              text: `Appreciate that ${cs.type}, Bonanza Four Four Bravo's coming over the numbers 30, see ya at the FBO.`,
              tts: `Appreciate that ${cs.type}, Bonanza four four bravo coming over the numbers three zero.`,
              cue: "Bonanza 44B is about to land. Keep your spacing: turn base only after it has passed you.",
            },
          },
          {
            id: "extend-eul-move",
            kind: "taxi",
            routeHint: ["dw_30", "dw_30_ext"],
            prompt: "Extend your right downwind to the base turn point while BOTH the Yellow Cub exits Runway 30 AND Bonanza 44B lands, flares, and clears onto Alpha!",
            choices: [
              {
                label: "Extend Right Downwind (Watch Cub & Bonanza Clear Runway 30)",
                detail: "Give Bonanza 44B spacing to land and pull off onto Alpha",
                correct: true,
                path: ["dw_30_ext"],
                // CHOREOGRAPHED TRUTH: Both aircraft PHYSICALLY exit Runway 30 onto Alpha BEFORE anyone calls clear!
                trafficMoves: [
                  { id: "cub", path: ["rwy_30_ex", "clear_mid", "twy_a_w"], durationMs: 4200 },
                  { id: "bonanza", path: ["short_fin", "rwy_30_mid", "rwy_30_a3", "clear_a3"], durationMs: 6200 },
                ],
              },
              {
                label: "Turn Base Right in Front of the Bonanza",
                detail: "Cut inside the 3-mile straight-in",
                correct: false,
                incursion: true,
                atcScold: {
                  role: "traffic1",
                  trafficId: "bonanza",
                  speaker: "CTAF Traffic (Bonanza 44B) · 122.8",
                  text: `Whoa — ${cs.type} on base, Bonanza 44B going around, you turned right inside me!`,
                  tts: `Whoa! ${cs.type} on base, Bonanza four four bravo going around!`,
                  cue: "You turned in front of the Bonanza on final. Traffic on final has priority (14 CFR 91.113): let it land first.",
                },
                lesson: "Being 'right' about right-of-way isn't worth a midair. Extending downwind keeps everyone safe and smooth.",
              },
            ],
            // Fired ONLY AFTER both Cub & Bonanza have physically rolled off Runway 30 onto Taxiway Alpha!
            arrivalAtc: {
              role: "traffic1",
              trafficId: "bonanza",
              speaker: "CTAF Traffic (Bonanza 44B) · 122.8",
              text: "Squawk Field traffic, Bonanza Four Four Bravo clear of Runway 30 on Alpha, thanks for the spacing, Squawk Field.",
              tts: "Squawk Field traffic, Bonanza four four bravo clear of runway three zero on alfa, thanks for the spacing, Squawk Field.",
              cue: "Bonanza 44B has cleared the runway, so Runway 30 is clear for you.",
            },
          },
          // We are now AT dw_30_ext (start of the Right Base turn) — call turning right base BEFORE rolling across base!
          ...buildFieldPatternTail(cs, isTnG, { intents: opts.intents || [], lap: 0, prefix: "busy", fromExt: true }),
        ],
      };
    },
  },

  {
    id: "sqf-teardrop",
    airportId: "KSQF",
    kind: "nontowered",
    badge: "Non-towered · Entry",
    level: "Non-towered 5",
    title: "Arriving from the wrong side: midfield crossing",
    short: "Arrive from the southwest, cross midfield 500 ft above pattern altitude (1,500 ft), teardrop back to the 45°, and fly the pattern.",
    duration: "6 min",
    skills: ["Midfield crossing", "TPA + 500 ft", "Teardrop to the 45°"],
    order: 5,
    build(cs, w, realism, opts = {}) {
      const isTnG = lapIntent(opts.intents, 0);
      const intent = intentPhrase(isTnG);
      const altIntent = intentPhrase(!isTnG);
      return {
        startNode: "inbound_sw",
        startFreq: "122.8",
        initialTraffic: [
          { id: "td-c172", nodeId: "dw_30", model: "c172", role: "traffic1", label: "Skyhawk 512K" },
        ],
        steps: [
          {
            id: "td-8mi",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: "You're 8 miles southwest of Squawk Field at 4,500 ft — on the OPPOSITE side from Right Traffic Runway 30! Announce inbound to overfly midfield at 1,500 ft (TPA + 500) for the teardrop.",
            hint: `Squawk Field traffic, ${cs.fullSpoken}, 8 miles southwest at 4,500, inbound to overfly midfield at 1,500 for right downwind Runway 30, Squawk Field.`,
            evalSpec: {
              facility: ["squawk field"],
              facilityLabel: "Squawk Field traffic",
              callsign: true,
              allowAbbrev: false,
              altitude: 4500,
              runway: "30",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [
                { any: ["8 miles southwest","8 southwest"], label: "Position (8 miles southwest)", critical: true },
                { any: ["midfield", "overfly", "overflying", "crossing midfield"], label: "Crossing midfield", critical: true }, { any: ["right downwind", "teardrop"], label: "Joining right downwind (teardrop)" },
              ],
            },
            builder: [
              { label: "Start", opts: ["Squawk Field traffic", "Squawk Field tower"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Position & Alt", opts: ["8 miles southwest at 4,500", "8 miles southwest (no altitude)"] },
              { label: "Intent & End", opts: ["overflying midfield for right downwind Runway 30, Squawk Field", "entering left downwind 30, Squawk Field"] },
            ],
          },
          {
            id: "td-fly-mid",
            kind: "taxi",
            routeHint: ["inbound_sw", "midfield_over"],
            prompt: "AC 90-66C: Cross midfield at least 500 ft ABOVE traffic pattern altitude (1,500 ft) while Skyhawk 512K flies right downwind below!",
            choices: [
              {
                label: "Overfly Midfield at 1,500 ft (TPA + 500)",
                detail: "Stay safely 500 ft above Skyhawk 512K in the pattern",
                correct: true,
                path: ["midfield_over"],
                trafficMoves: [
                  { id: "td-c172", path: ["dw_30_ext", "base_30", "final_30"], durationMs: 5600 },
                ],
              },
              {
                label: "Descend to TPA & cut straight through downwind",
                detail: "Shortcut right across the active pattern",
                correct: false,
                incursion: true,
                atcScold: {
                  role: "traffic1",
                  trafficId: "td-c172",
                  speaker: "CTAF (Skyhawk 512K) · 122.8",
                  text: `Whoa — ${cs.type} descending over the field, Skyhawk 512K on right downwind 30 right underneath you!`,
                  tts: `Whoa! Traffic descending over the field, Skyhawk five one two kilo right beneath you on downwind!`,
                  cue: "Skyhawk 512K is on downwind below you. Descend only once you are well clear of the pattern (the teardrop).",
                },
                lesson: "AC 90-66C: Cross midfield at least 500 ft above TPA, fly ~2 miles clear of downwind, THEN descend to TPA before turning onto the 45°.",
              },
            ],
          },
          {
            id: "td-call-mid",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: "Announce crossing midfield at 1,500 ft to teardrop onto the 45° for Right Downwind Runway 30.",
            hint: `Squawk Field traffic, ${cs.abbrevSpoken}, overflying midfield at 1,500, teardrop for right downwind Runway 30, Squawk Field.`,
            evalSpec: {
              facility: ["squawk field"],
              facilityLabel: "Squawk Field traffic",
              callsign: true,
              allowAbbrev: true,
              runway: "30",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [{ any: ["midfield", "overflying", "crossing", "teardrop"], label: "Overflying midfield / teardrop", critical: true }],
            },
            builder: [
              { label: "Start", opts: ["Squawk Field traffic"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              { label: "Position", opts: ["overflying midfield at 1,500, teardrop for right downwind Runway 30", "turning final Runway 30"] },
              { label: "End", opts: ["Squawk Field", ""] },
            ],
          },
          {
            id: "td-fly-tear",
            kind: "taxi",
            routeHint: ["midfield_over", "teardrop_out", "entry_45", "dw_30"],
            prompt: "Fly ~2 miles northeast clear of the pattern, descend to 1,000 ft, and bank smoothly onto the 45° for Right Downwind 30 while Skyhawk 512K lands and clears!",
            choices: [
              {
                label: "Fly Teardrop → Descend to 1,000 ft → 45° Right Downwind 30",
                detail: "Watch Skyhawk 512K land and exit Runway 30 onto Alpha",
                correct: true,
                path: ["teardrop_out", "entry_45", "dw_30"],
                trafficMoves: [
                  { id: "td-c172", path: ["short_fin", "rwy_30_mid", "rwy_30_ex", "clear_mid"], durationMs: 5200 },
                ],
              },
            ],
            arrivalAtc: {
              role: "traffic1",
              trafficId: "td-c172",
              speaker: "CTAF (Skyhawk 512K) · 122.8",
              text: "Squawk Field traffic, Skyhawk Five One Two Kilo clear of Runway 30 on Alpha, Squawk Field.",
              tts: "Squawk Field traffic, Skyhawk five one two kilo clear of runway three zero on alfa, Squawk Field.",
              cue: "Skyhawk 512K has cleared Runway 30.",
            },
          },
          {
            id: "td-call-dw",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: `Skyhawk 512K is clear on Alpha! Announce entering Right Downwind Runway 30.`,
            hint: `Squawk Field traffic, ${cs.abbrevSpoken}, entering right downwind Runway 30, Squawk Field.`,
            evalSpec: {
              facility: ["squawk field"],
              facilityLabel: "Squawk Field traffic",
              callsign: true,
              allowAbbrev: true,
              runway: "30",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [
                { any: ["right downwind", "downwind"], label: "Right downwind", critical: true },
                intentSpec(isTnG, false, true),
              ],
            },
            builder: [
              { label: "Start", opts: ["Squawk Field traffic"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              { label: "Leg & Intent", opts: [`entering right downwind Runway 30`, "entering right downwind Runway 30", "downwind for the active"] },
              { label: "End", opts: ["Squawk Field", ""] },
            ],
          },
          ...buildFieldPatternTail(cs, isTnG, { intents: opts.intents || [], lap: 0, prefix: "td", fromExt: false }),
        ],
      };
    },
  },
];

// ==================== MULTI-VOICE TRAFFIC & RANDOM FLIGHT GENERATOR ====================

const TRAFFIC_ACTORS = [
  { id: "tr-cherokee", call: "Cherokee 412M", spoken: "Cherokee four one two mike", short: "Cherokee", model: "lowwing", role: "traffic1" },
  { id: "tr-bonanza",  call: "Bonanza 88B",   spoken: "Bonanza eight eight bravo",  short: "Bonanza",  model: "bonanza", role: "traffic2" },
  { id: "tr-skyhawk",  call: "Skyhawk 509K",  spoken: "Skyhawk five zero niner kilo", short: "Skyhawk", model: "c172",   role: "traffic3" },
  { id: "tr-mooney",   call: "Mooney 77X",    spoken: "Mooney seven seven x-ray",   short: "Mooney",   model: "lowwing", role: "traffic1" },
  { id: "tr-cub",      call: "Yellow Cub",    spoken: "yellow Cub",                 short: "Cub",      model: "cub",     role: "traffic2" },
];

const JET_ACTORS = [
  { id: "tr-sw",  call: "Express 412",  spoken: "Express four twelve",  short: "Express jet", model: "jet", role: "traffic1" },
  { id: "tr-qxe", call: "Express 845",  spoken: "Express eight forty five", short: "Horizon jet", model: "jet", role: "traffic2" },
  { id: "tr-cit", call: "Citation 92C", spoken: "Citation niner two charlie", short: "Citation", model: "jet", role: "traffic3" },
];

function pickDistinct(arr, n = 2) {
  const copy = [...arr];
  const out = [];
  while (out.length < n && copy.length) {
    out.push(copy.splice(Math.floor(Math.random() * copy.length), 1)[0]);
  }
  return out;
}

// Background radio calls from other pilots during "real" pace flights. Every aircraft heard here is
// also put into the 3D scene and onto the GPS (the `spawn` block) at the position the call states,
// so you can find it and plan around it.
export function pickAmbientChatter(airportId, freqKey, excludeLabels = []) {
  const pool = TRAFFIC_ACTORS.filter((a) => !excludeLabels.includes(a.call));
  if (!pool.length) return null;
  const actor = pool[Math.floor(Math.random() * pool.length)];
  const trafficId = `amb-${actor.id}`;
  const base = { trafficId, voiceRole: actor.role };
  if (airportId === "KSQR" && freqKey === "ground") {
    return {
      ...base,
      role: "ground",
      speaker: "Squawk Ground · 121.7",
      text: `${actor.call}, taxi to the FBO via Bravo.`,
      tts: `${actor.spoken}, taxi to the FBO via bravo.`,
      cue: `${actor.call} is taxiing on Taxiway Bravo toward the FBO ramp. Watch for it if you taxi on Bravo too.`,
      spawn: { id: trafficId, label: actor.call, model: actor.model, role: "ambient", nodeId: "twy_b_d", path: ["twy_b_c", "twy_b_f", "twy_b_w", "ramp"], durationMs: 26000 },
    };
  }
  if (airportId === "KSQR" && freqKey === "tower") {
    return {
      ...base,
      role: "tower",
      speaker: "Squawk Tower · 118.1",
      text: `${actor.call}, Runway 28 Right cleared touch and go, wind calm.`,
      tts: `${actor.spoken}, runway two eight right cleared touch and go.`,
      cue: `${actor.call} is on final for 28 Right doing a touch and go. If Tower sequences you behind it, you follow it.`,
      spawn: { id: trafficId, label: actor.call, model: actor.model, role: "ambient", nodeId: "final_2mi", path: ["final_28r", "short_fin", "rwy_28r_md", "upwind_28r"], durationMs: 22000 },
    };
  }
  if (airportId === "KSQF" && freqKey === "ctaf") {
    // 6 NM east (90 scene units per NM east of the field centre), 4,500 ft above the sea-level field.
    return {
      ...base,
      role: "ambient",
      speaker: `CTAF (${actor.call}) · 122.8`,
      text: `Squawk Field traffic, ${actor.call}, 6 miles east at 4,500, inbound right downwind Runway 30, Squawk Field.`,
      tts: `Squawk Field traffic, ${actor.spoken}, six miles east at four thousand five hundred, inbound right downwind runway three zero, Squawk Field.`,
      cue: `${actor.call} is 6 miles east, inbound for the same right downwind. Look for it, and if it gets to downwind ahead of you, follow it.`,
      spawn: { id: trafficId, label: actor.call, model: actor.model, role: "ambient", x: 540, y: 4500/22, z: 0, hdg: 270, path: [{ x: 300, y: 2500/22, z: -150, hdg: 300 }, "entry_45"], durationMs: 60000 },
    };
  }
  return null;
}

export function generateRandomMission(scope = "any") {
  const pickKind = scope === "towered" ? "towered" : scope === "nontowered" ? "nontowered" : Math.random() < 0.5 ? "towered" : "nontowered";
  const [actorA, actorB] = pickDistinct(TRAFFIC_ACTORS, 2);
  const [jetA] = pickDistinct(JET_ACTORS, 1);
  const id = `rand-${pickKind}-${Date.now().toString(36)}`;

  if (pickKind === "towered") {
    const isDep = Math.random() < 0.45;
    const inboundAlt = [4800, 5200, 5500, 6000][Math.floor(Math.random() * 4)];
    const doHoldShort = Math.random() < 0.7;
    const doGoAround = Math.random() < 0.55;

    if (isDep) {
      return {
        id,
        airportId: "KSQR",
        kind: "towered",
        isRandom: true,
        badge: "Random · KSQR Departure",
        level: "Live Generator",
        title: `Random Squawk Departure · ${doHoldShort ? "Hold Short 28R → 28L" : "Bravo → Runway 28R"}`,
        short: `Unscripted KSQR Class C departure with fresh ATIS, ${doHoldShort ? "parallel-runway hold short for a landing jet" : "straight taxi via Bravo"}, and live Tower clearance.`,
        duration: "4 min",
        skills: ["Fresh ATIS", doHoldShort ? "Hold short 28R" : "Bravo to 28R", "Squawk Tower 118.1"],
        build(cs, w, realism) {
          const real = realism === "real";
          const gndCall = real ? cs.slangSpoken : cs.abbrevSpoken;
          const gndTts = real ? cs.slangTts : cs.abbrevTts;
          const badAtis = wrongAtisWord(w.atisWord);
          const assignedRwy = doHoldShort ? "28L" : "28R";

          const steps = [
            {
              id: "rd-atis",
              kind: "listen",
              freqKey: "atis",
              prompt: "Copy fresh Squawk ATIS on 127.4 before calling Ground.",
              broadcast: buildAtisBroadcast({ name: "Squawk Regional", shortName: "Squawk Regional", type: "towered", activeRunway: "28R", freqs: { atis: { freq: "127.4" } } }, w, realism),
              nextLabel: "Switch to Squawk Ground (121.7)",
              autoTuneNext: "121.7",
            },
            {
              id: "rd-gnd",
              kind: "transmit",
              freqKey: "ground",
              prompt: "Call Squawk Ground (121.7) from the FBO with current ATIS ready to taxi VFR westbound.",
              hint: `Squawk Ground, ${cs.fullSpoken}, at the FBO with information ${w.atisWord}, ready to taxi, VFR west.`,
              evalSpec: {
                facility: ["squawk ground", "ground"],
                facilityLabel: "Squawk Ground",
                callsign: true,
                allowAbbrev: false,
                atis: true,
                keywords: [
                  { any: ["fbo", "ramp", "fbo"], label: "Position (the FBO)" },
                  { any: ["taxi", "west", "vfr", "departure"], label: "Request to taxi" },
                ],
              },
              builder: [
                { label: "Facility", opts: ["Squawk Ground", "Squawk Tower"] },
                { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
                { label: "Location & ATIS", opts: [`at the FBO with information ${w.atisWord}`, `at the FBO with information ${badAtis}`] },
                { label: "Request", opts: ["ready to taxi, VFR west", "ready for takeoff"] },
              ],
              atcReply: {
                role: "ground",
                speaker: "Squawk Ground · 121.7",
                text: doHoldShort
                  ? `${gndCall}, Squawk Ground, Runway 28 Left, taxi via Bravo, Foxtrot, hold short of Runway 28 Right — ${jetA.short} on final.`
                  : `${gndCall}, Squawk Ground, Runway 28 Right, taxi via Bravo.`,
                tts: doHoldShort
                  ? `${gndTts}, Squawk Ground, runway two eight left, taxi via bravo, foxtrot, hold short of runway two eight right.`
                  : `${gndTts}, Squawk Ground, runway two eight right, taxi via bravo.`,
                setsAbbrev: true,
              },
            },
            {
              id: "rd-rb-gnd",
              kind: "readback",
              freqKey: "ground",
              prompt: doHoldShort ? "MANDATORY READBACK: Read back Runway 28L, Bravo, Foxtrot, and hold short Runway 28R!" : "Read back Runway 28R via Bravo.",
              hint: doHoldShort ? `Runway 28 Left via Bravo, Foxtrot, hold short of Runway 28 Right, ${cs.abbrevSpoken}.` : `Runway 28 Right via Bravo, ${cs.abbrevSpoken}.`,
              evalSpec: {
                callsign: true,
                allowAbbrev: true,
                runway: assignedRwy,
                runwayCritical: true,
                taxiways: doHoldShort ? ["B", "F"] : ["B"],
                taxiCritical: true,
                ...(doHoldShort ? { holdShort: "28R" } : {}),
              },
              builder: [
                { label: "Route", opts: doHoldShort ? ["Runway 28 Left via Bravo, Foxtrot", "Runway 28 Right via Alpha"] : ["Runway 28 Right via Bravo", "Runway 28 Left via Alpha"] },
                ...(doHoldShort ? [{ label: "Hold Short", opts: ["hold short of Runway 28 Right", "cross Runway 28 Right"] }] : []),
                { label: "Callsign", opts: [cs.abbrevSpoken, "Roger"] },
              ],
            },
          ];

          if (doHoldShort) {
            steps.push(
              {
                id: "rd-taxi-hs",
                kind: "taxi",
                routeHint: ["ramp", "ramp_edge", "twy_b_w", "twy_b_f", "hs_28r_f"],
                prompt: `Taxi via Bravo & Foxtrot and hold short of Runway 28R while ${jetA.call} lands and clears!`,
                choices: [
                  {
                    label: "Hold Short of Runway 28R at Foxtrot",
                    detail: `Wait for ${jetA.call} to land and exit 28R`,
                    correct: true,
                    path: ["ramp_edge", "twy_b_w", "twy_b_f", "hs_28r_f"],
                    trafficMoves: [{ id: jetA.id, path: ["short_fin", "rwy_28r_md", "rwy_28r_w", "twy_b_w"], durationMs: 5600 }],
                  },
                ],
                arrivalAtc: {
                  role: "ground",
                  speaker: "Squawk Ground · 121.7",
                  text: `${gndCall}, ${jetA.short} is clear — cross Runway 28 Right at Foxtrot, Alpha to 28 Left, Tower eighteen-one.`,
                  tts: `${gndTts}, cross runway two eight right at foxtrot, alfa to two eight left, contact tower eighteen one.`,
                },
              },
              {
                id: "rd-rb-cross",
                kind: "readback",
                freqKey: "ground",
                prompt: "Read back crossing Runway 28R at Foxtrot!",
                hint: `Cross Runway 28 Right at Foxtrot, Alpha to 28 Left, Tower 118.1, ${cs.abbrevSpoken}.`,
                evalSpec: { callsign: true, allowAbbrev: true, crossRunway: "28R", freq: "118.1" },
                builder: [
                  { label: "Crossing", opts: ["Cross Runway 28 Right at Foxtrot, Alpha to 28 Left, Tower 118.1", "Hold short Runway 28 Right"] },
                  { label: "Callsign", opts: [cs.abbrevSpoken, "Wilco"] },
                ],
              },
              {
                id: "rd-taxi-28l",
                kind: "taxi",
                routeHint: ["hs_28r_f", "cross_28r", "twy_a_f", "twy_a_c", "twy_a_d", "twy_a_m", "hs_28l"],
                prompt: "Cross Runway 28R and continue via Alpha to hold short of Runway 28L.",
                choices: [{ label: "Cross 28R → Alpha → Hold Short 28L", detail: "Stop at 28L hold-short bar", correct: true, path: ["cross_28r", "twy_a_f", "twy_a_c", "twy_a_d", "twy_a_m", "hs_28l"] }],
              }
            );
          } else {
            steps.push({
              id: "rd-taxi-28r",
              kind: "taxi",
              routeHint: ["ramp", "ramp_edge", "twy_b_w", "twy_b_f", "twy_b_c", "twy_b_d", "twy_b_m", "hs_28r"],
              prompt: "Taxi east on Bravo to hold short of Runway 28R at Mike.",
              choices: [{ label: "Taxi via Bravo → Hold Short Runway 28R", detail: "Stop behind solid yellow lines", correct: true, path: ["ramp_edge", "twy_b_w", "twy_b_f", "twy_b_c", "twy_b_d", "twy_b_m", "hs_28r"] }],
            });
          }

          const rwySpoken = assignedRwy === "28L" ? "28 Left" : "28 Right";
          steps.push(
            {
              id: "rd-twr",
              kind: "transmit",
              freqKey: "tower",
              prompt: `Switch to Squawk Tower (118.1) and report holding short Runway ${assignedRwy}, ready for departure.`,
              hint: `Squawk Tower, ${cs.fullSpoken}, holding short Runway ${rwySpoken} at Mike, ready for departure.`,
              evalSpec: {
                facility: ["squawk tower", "tower"],
                facilityLabel: "Squawk Tower",
                callsign: true,
                allowAbbrev: false,
                runway: assignedRwy,
                runwayCritical: true,
                keywords: [{ any: ["ready", "departure", "holding short"], label: "Ready for departure" }],
              },
              builder: [
                { label: "Facility", opts: ["Squawk Tower", "Squawk Ground"] },
                { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
                { label: "Position", opts: [`holding short Runway ${rwySpoken} at Mike, ready for departure`, "ready to taxi"] },
              ],
              atcReply: {
                role: "tower",
                speaker: "Squawk Tower · 118.1",
                text: `${cs.abbrevSpoken}, Squawk Tower, Runway ${rwySpoken} cleared for takeoff, straight out approved.`,
                tts: `${cs.abbrevTts}, Squawk Tower, runway ${speakRunway(assignedRwy)}, cleared for takeoff.`,
                setsAbbrev: true,
              },
            },
            {
              id: "rd-rb-to",
              kind: "readback",
              freqKey: "tower",
              prompt: `Read back cleared for takeoff Runway ${assignedRwy}!`,
              hint: `Cleared for takeoff Runway ${rwySpoken}, ${cs.abbrevSpoken}.`,
              evalSpec: { callsign: true, allowAbbrev: true, runway: assignedRwy, runwayCritical: true, keywords: [{ any: ["cleared for takeoff", "cleared takeoff"], label: "Cleared for takeoff", critical: true }] },
              builder: [
                { label: "Clearance", opts: [`Cleared for takeoff Runway ${rwySpoken}`, `Holding short Runway ${rwySpoken}`] },
                { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              ],
            },
            {
              id: "rd-depart",
              kind: "taxi",
              routeHint: doHoldShort ? ["hs_28l", "rwy_28l_lu", "rwy_28l_md", "upwind_28l"] : ["hs_28r", "rwy_28r_lu", "rwy_28r_md", "upwind_28r", "dep_west"],
              prompt: `Take Runway ${assignedRwy} and climb out!`,
              choices: [
                {
                  label: `Takeoff Runway ${assignedRwy}`,
                  detail: "Rotate 55 kt, climb runway heading 280°",
                  correct: true,
                  path: doHoldShort ? ["rwy_28l_lu", "rwy_28l_md", "upwind_28l"] : ["rwy_28r_lu", "rwy_28r_md", "upwind_28r", "dep_west"],
                },
              ],
            }
          );

          return {
            startNode: "ramp",
            startFreq: "127.4",
            initialTraffic: [
              { id: jetA.id, nodeId: "final_2mi", model: "jet", role: jetA.role, label: jetA.call },
            ],
            steps,
          };
        },
      };
    }

    // Random KSQR Class C Arrival (randomized altitude + surprise go-around or choreographed landing traffic!)
    return {
      id,
      airportId: "KSQR",
      kind: "towered",
      isRandom: true,
      badge: "Random · KSQR Arrival",
      level: "Live Generator",
      title: `Random Squawk Regional Arrival (${inboundAlt.toLocaleString()} ft) · ${doGoAround ? "Surprise Go-Around" : "Traffic Sequencing"}`,
      short: "Unscripted Squawk Regional Class C arrival with randomized altitude, ATIS, choreographed landing traffic, and a sequencing twist.",
      duration: "5 min",
      skills: [`Altitude (${inboundAlt.toLocaleString()} ft)`, "Squawk Tower 118.1", doGoAround ? "Go-around" : "Sequencing", "Ground 121.7"],
      build(cs, w, realism, opts = {}) {
        const real = realism === "real";
        const isTnG = lapIntent(opts.intents, 0);
        const intent = intentPhrase(isTnG);
      const altIntent = intentPhrase(!isTnG);
        const shortCall = real ? cs.slangSpoken : cs.abbrevSpoken;
        const shortTts = real ? cs.slangTts : cs.abbrevTts;
        const badAtis = wrongAtisWord(w.atisWord);
        return {
          startNode: "outside",
          startFreq: "118.1",
          altitudeOverride: { outside: inboundAlt },
          initialTraffic: [
            { id: actorA.id, nodeId: "final_2mi", model: actorA.model, role: actorA.role, label: actorA.call },
          ],
          steps: [
            {
              id: "ra-in",
              kind: "transmit",
              freqKey: "tower",
              prompt: `Approach has handed you off to Tower. You are 12 miles east of Squawk Regional at ${inboundAlt.toLocaleString()} ft with ATIS Information ${w.atisWord}, inbound to land. Say your intentions (full stop or touch and go) and call Squawk Tower (118.1) — include your altitude!`,
              hint: `Squawk Tower, ${cs.fullSpoken}, 12 miles east at ${inboundAlt.toLocaleString()} with information ${w.atisWord}, inbound ${intent}.`,
              evalSpec: {
                facility: ["squawk tower", "tower"],
                facilityLabel: "Squawk Tower",
                callsign: true,
                allowAbbrev: false,
                atis: true,
                altitude: inboundAlt,
                keywords: [
                  { any: ["12 miles east", "12 east"], label: "Position (12 miles east)", critical: true },
                  intentSpec(isTnG, false),
                ],
              },
              builder: [
                { label: "Facility", opts: ["Squawk Tower", "Squawk Ground"] },
                { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
                { label: "Position & Altitude", opts: [`12 miles east at ${inboundAlt.toLocaleString()}`, "12 miles east (no altitude)"] },
                { label: "ATIS & Intent", opts: [`with information ${w.atisWord}, inbound ${intent}`, `with information ${w.atisWord}, inbound ${altIntent}`, `with information ${badAtis}, inbound ${intent}`] },
              ],
              atcReply: {
                role: "tower",
                speaker: "Squawk Tower · 118.1",
                text: `${cs.abbrevSpoken}, Squawk Tower, enter right downwind Runway 28 Right, number two following ${actorA.call} on final.`,
                tts: `${cs.abbrevTts}, Squawk Tower, enter right downwind runway two eight right, number two following a ${actorA.short} on final.`,
                setsAbbrev: true,
              },
            },
            {
              id: "ra-rb-ent",
              kind: "readback",
              freqKey: "tower",
              prompt: "Read back right downwind Runway 28R and traffic status.",
              hint: `Right downwind Runway 28 Right, looking for the ${actorA.short}, ${cs.abbrevSpoken}.`,
              evalSpec: { callsign: true, allowAbbrev: true, runway: "28R", runwayCritical: true, keywords: [{ any: ["right downwind", "downwind"], label: "Right downwind", critical: true }] },
              builder: [
                { label: "Entry", opts: ["Right downwind Runway 28 Right, traffic in sight", "Right downwind Runway 28 Right, looking for traffic", "Straight in Runway 10 Left"] },
                { label: "Callsign", opts: [cs.abbrevSpoken, "Roger"] },
              ],
            },
            {
              id: "ra-fly-dw",
              kind: "taxi",
              routeHint: ["outside", "dw_entry", "dw_mid", ...(doGoAround ? ["base_28r", "short_fin"] : [])],
              prompt: doGoAround
                ? `Fly right downwind, base, and short final Runway 28R while ${actorA.call} lands ahead!`
                : `Join midfield right downwind Runway 28R while ${actorA.call} lands and clears onto Charlie!`,
              choices: [
                {
                  label: doGoAround ? "Fly Downwind → Base → Short Final 28R" : "Join Midfield Right Downwind 28R",
                  detail: `Watch ${actorA.call} on Runway 28R`,
                  correct: true,
                  path: doGoAround ? ["dw_entry", "dw_mid", "base_28r", "short_fin"] : ["dw_entry", "dw_mid"],
                  trafficMoves: doGoAround
                    ? [{ id: actorA.id, path: ["short_fin", "rwy_28r_md"], durationMs: 5200 }]
                    : [{ id: actorA.id, path: ["short_fin", "rwy_28r_md", "clear_c_s"], durationMs: 5600 }],
                },
              ],
              arrivalAtc: doGoAround
                ? { role: "tower", speaker: "Squawk Tower · 118.1", text: `${shortCall}, GO AROUND! ${actorA.short} still rolling out on 28 Right — climb straight ahead, right traffic 28R.`, tts: `${shortTts}, go around! Traffic still on two eight right, climb straight ahead, right traffic two eight right.` }
                : {
                    role: "tower",
                    speaker: "Squawk Tower · 118.1",
                    text: isTnG
                      ? `${shortCall}, ${actorA.short} is clear — Runway 28 Right cleared touch and go, make right closed traffic, wind ${w.windDir} at ${w.windSpd}.`
                      : `${shortCall}, ${actorA.short} is clear — Runway 28 Right cleared to land, wind ${w.windDir} at ${w.windSpd}.`,
                    tts: isTnG
                      ? `${shortTts}, traffic is clear, runway two eight right cleared touch and go, right closed traffic.`
                      : `${shortTts}, traffic is clear, runway two eight right cleared to land.`,
                  },
            },
            ...(doGoAround
              ? [
                  {
                    id: "ra-rb-ga",
                    kind: "readback",
                    freqKey: "tower",
                    prompt: "Acknowledge the go-around cleanly while climbing out!",
                    hint: `Going around, right traffic 28 Right, ${cs.abbrevSpoken}.`,
                    evalSpec: { callsign: true, allowAbbrev: true, keywords: [{ any: ["go around", "going around"], label: "Going around", critical: true }] },
                    builder: [
                      { label: "Action", opts: ["Going around, right traffic 28 Right", "Cleared to land 28 Right"] },
                      { label: "Callsign", opts: [cs.abbrevSpoken, "Roger"] },
                    ],
                  },
                  {
                    id: "ra-fly-ga",
                    kind: "taxi",
                    routeHint: ["short_fin", "go_around", "crosswind", "dw_mid"],
                    prompt: `Execute go-around to right downwind 28R while ${actorA.call} exits onto Foxtrot!`,
                    choices: [
                      {
                        label: "Go Around → Right Downwind 28R",
                        detail: "Full power, climb, watch traffic clear 28R",
                        correct: true,
                        path: ["go_around", "crosswind", "dw_mid"],
                        trafficMoves: [{ id: actorA.id, path: ["rwy_28r_ex", "clear_f"], durationMs: 4400 }],
                      },
                    ],
                    arrivalAtc: {
                      role: "tower",
                      speaker: "Squawk Tower · 118.1",
                      text: isTnG
                        ? `${shortCall}, runway's clear — Runway 28 Right cleared touch and go, make right closed traffic.`
                        : `${shortCall}, runway's clear — Runway 28 Right cleared to land.`,
                      tts: isTnG
                        ? `${shortTts}, runway is clear, runway two eight right cleared touch and go, right closed traffic.`
                        : `${shortTts}, runway is clear, runway two eight right cleared to land.`,
                    },
                  },
                ]
              : []),
            {
              id: "ra-rb-land",
              kind: "readback",
              freqKey: "tower",
              prompt: isTnG
                ? "Read back cleared touch and go Runway 28R, right closed traffic."
                : "Read back cleared to land Runway 28R.",
              hint: isTnG
                ? `Runway 28 Right cleared touch and go, right closed traffic, ${cs.abbrevSpoken}.`
                : `Runway 28 Right cleared to land, ${cs.abbrevSpoken}.`,
              evalSpec: {
                callsign: true,
                allowAbbrev: true,
                runway: "28R",
                runwayCritical: true,
                keywords: isTnG
                  ? [{ any: ["touch and go", "touch n go", "cleared touch"], label: "Cleared touch and go", critical: true }]
                  : [{ any: ["cleared to land"], label: "Cleared to land", critical: true }],
              },
              builder: [
                {
                  label: "Clearance",
                  opts: isTnG
                    ? ["Runway 28 Right cleared touch and go, right closed traffic", "Holding short 28 Right"]
                    : ["Runway 28 Right cleared to land", "Holding short 28 Right"],
                },
                { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              ],
            },
            ...buildRegionalLandingTail(cs, w, realism, isTnG, { intents: opts.intents || [], lap: 0,
              prefix: "ra",
              fromNode: "dw_mid",
              includeGroundHandoff: true,
              includeFboTaxi: false,
            }),
          ],
        };
      },
    };
  }

  // Random Non-Towered KSQF Live Pattern (Choreographed Multi-Voice Traffic + Random Altitude!)
  const inboundAlt = [4200, 4500, 4800, 5000][Math.floor(Math.random() * 4)];
  const hasStraightIn = Math.random() < 0.7;

  return {
    id,
    airportId: "KSQF",
    kind: "nontowered",
    isRandom: true,
    badge: "Random · KSQF CTAF",
    level: "Live Generator",
    title: `Random Squawk Field (${inboundAlt.toLocaleString()} ft) · ${actorA.short} & ${actorB.short} in Pattern`,
    short: `Unscripted Squawk Field (KSQF) arrival on 122.8 with randomized altitude, choreographed high-poly traffic (${actorA.call} + ${actorB.call}), and full Right Pattern 30.`,
    duration: "5 min",
    skills: [`Altitude (${inboundAlt.toLocaleString()} ft)`, "CTAF 122.8", "Right Traffic 30", "Full Stop or Touch-and-Go"],
    build(cs, w, realism, opts = {}) {
      const isTnG = lapIntent(opts.intents, 0);
      const intent = intentPhrase(isTnG);
      const altIntent = intentPhrase(!isTnG);
      return {
        startNode: "inbound_ne",
        startFreq: "122.8",
        altitudeOverride: { inbound_ne: inboundAlt },
        initialTraffic: [
          { id: actorA.id, nodeId: "final_3mi", model: actorA.model, role: actorA.role, label: actorA.call },
          { id: actorB.id, nodeId: "cross_30", model: actorB.model, role: actorB.role, label: actorB.call },
        ],
        steps: [
          {
            id: "rk-listen",
            kind: "listen",
            freqKey: "ctaf",
            prompt: `You're 10 miles northeast of Squawk Field at ${inboundAlt.toLocaleString()} ft. Listen to ${actorB.call} on right crosswind first!`,
            broadcast: {
              role: actorB.role,
              trafficId: actorB.id,
              speaker: `CTAF (${actorB.call}) · 122.8`,
              text: `Squawk Field traffic, ${actorB.call}, turning right crosswind Runway 30, departing to the north, Squawk Field.`,
              tts: `Squawk Field traffic, ${actorB.spoken}, turning right crosswind runway three zero, departing north, Squawk Field.`,
              cue: `${actorB.call} is turning crosswind and leaving the pattern to the north. It's departing, so it won't be in your way if you fly your entry as planned.`,
            },
            nextLabel: "Frequency clear — make 10-mile call",
          },
          {
            id: "rk-10mi",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: `Make your 10-mile inbound CTAF call on 122.8: airport name, full callsign, 10 miles northeast at ${inboundAlt.toLocaleString()} ft, inbound right downwind Runway 30, airport name.`,
            hint: `Squawk Field traffic, ${cs.fullSpoken}, 10 miles northeast at ${inboundAlt.toLocaleString()}, inbound right downwind Runway 30, Squawk Field.`,
            evalSpec: {
              facility: ["squawk field"],
              facilityLabel: "Squawk Field traffic",
              callsign: true,
              allowAbbrev: false,
              altitude: inboundAlt,
              runway: "30",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [
                { any: ["10 miles northeast","10 northeast"], label: "Position (10 miles northeast)", critical: true },
                { any: ["right downwind"], label: "Inbound for right downwind Runway 30", critical: true },
              ],
            },
            builder: [
              { label: "Start", opts: ["Squawk Field traffic", "Squawk Field tower"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Position & Altitude", opts: [`10 miles northeast at ${inboundAlt.toLocaleString()}`, "10 miles northeast (no altitude)"] },
              { label: "Intent & End", opts: [`inbound right downwind Runway 30, Squawk Field`, "inbound for the active, please advise"] },
            ],
            atcReply: hasStraightIn
              ? {
                  role: actorA.role,
                  trafficId: actorA.id,
                  speaker: `CTAF (${actorA.call}) · 122.8`,
                  text: `Squawk Field traffic, ${actorA.call}, 3-mile straight-in final Runway 30, full stop, Squawk Field.`,
                  tts: `Squawk Field traffic, ${actorA.spoken}, three mile straight in final runway three zero, full stop, Squawk Field.`,
                  cue: `${actorA.call} is on a 3-mile straight-in final. Plan to follow it: let it land before you turn final.`,
                }
              : null,
          },
          {
            id: "rk-45",
            kind: "taxi",
            routeHint: ["inbound_ne", "entry_45", "dw_30"],
            prompt: `Descend to 1,000 ft and join the 45° entry to Right Downwind Runway 30 while ${actorB.call} departs north!`,
            choices: [
              {
                label: "45° Entry → Right Downwind Runway 30",
                detail: "Watch traffic ahead on final",
                correct: true,
                path: ["entry_45", "dw_30"],
                trafficMoves: [
                  { id: actorB.id, path: ["dep_ne"], durationMs: 5200, removeOnDone: true },
                ],
              },
            ],
          },
          {
            id: "rk-dw",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: hasStraightIn
              ? `You're right downwind 30 and spot ${actorA.call} on straight-in final. Announce right downwind 30 and extending to follow them number two!`
              : `Announce entering right downwind Runway 30 on 122.8.`,
            hint: hasStraightIn
              ? `Squawk Field traffic, ${cs.abbrevSpoken}, right downwind Runway 30, extending downwind to follow the ${actorA.short} number two, Squawk Field.`
              : `Squawk Field traffic, ${cs.abbrevSpoken}, entering right downwind Runway 30, Squawk Field.`,
            evalSpec: {
              facility: ["squawk field"],
              facilityLabel: "Squawk Field traffic",
              callsign: true,
              allowAbbrev: true,
              runway: "30",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [
                ...(hasStraightIn
                  ? [{ any: ["extend", "extending", "follow", "number two", "number 2", "sight"], label: "Extending / following traffic", critical: true }]
                  : [{ any: ["right downwind", "downwind"], label: "Right downwind", critical: true }]),
                intentSpec(isTnG, false, true),
              ],
            },
            builder: [
              { label: "Start", opts: ["Squawk Field traffic"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              {
                label: "Report",
                opts: hasStraightIn
                  ? [`right downwind 30, extending to follow the ${actorA.short} number two`, "turning base right now"]
                  : [`entering right downwind Runway 30`, "entering downwind for the active"],
              },
              { label: "End", opts: ["Squawk Field", ""] },
            ],
          },
          {
            id: "rk-to-base",
            kind: "taxi",
            routeHint: ["dw_30", "dw_30_ext"],
            prompt: hasStraightIn
              ? `Extend downwind to the base turn point while ${actorA.call} lands on 30 and clears onto Alpha!`
              : "Fly past the Runway 30 numbers to the base turn point while traffic clears onto Alpha.",
            choices: [
              {
                label: hasStraightIn ? `Extend to Base Turn Point (Watch ${actorA.short} Clear 30)` : "Fly to Base Turn Point (45° Past Numbers)",
                detail: "Scan final approach corridor before beginning your base turn",
                correct: true,
                path: ["dw_30_ext"],
                trafficMoves: [
                  { id: actorA.id, path: ["short_fin", "rwy_30_mid", "rwy_30_a3", "clear_a3"], durationMs: 5600 },
                ],
              },
            ],
            // actorA only calls clear AFTER physically rolling off Runway 30 onto Taxiway Alpha!
            arrivalAtc: {
              role: actorA.role,
              trafficId: actorA.id,
              speaker: `CTAF (${actorA.call}) · 122.8`,
              text: `Squawk Field traffic, ${actorA.call} clear of Runway 30 on Alpha, thanks for the spacing, Squawk Field.`,
              tts: `Squawk Field traffic, ${actorA.spoken} clear of runway three zero on alfa, thanks!`,
              cue: `${actorA.call} has cleared Runway 30.`,
            },
          },
          // We are now AT dw_30_ext (start of Right Base turn) — call turning right base BEFORE rolling across base!
          ...buildFieldPatternTail(cs, isTnG, { intents: opts.intents || [], lap: 0, prefix: "rk", fromExt: true }),
        ],
      };
    },
  };
}

// Cross-country legs use independent airport scenes and weather with one shared debrief.
export const journey={
  id:"field-to-regional",airportId:"KSQF",kind:"nontowered",level:"Complete flight",badge:"KSQF → KSQR",order:12,
  title:"Squawk Field to Regional",duration:"12–18 min",
  short:"Start at the ramp, depart on CTAF, request flight following and arrive at a Class C airport. Cruise is time-compressed.",
  skills:["Flight following","Squawk code","Traffic","Arrival"],
  build(cs,w,realism,options){return MISSION_CATALOG.find(m=>m.id==="sqf-dep").build(cs,w,realism,options)}
};
export const secondLeg={...journey,airportId:"KSQR",kind:"towered",arrival:true,
  build(cs,w,realism,options) {
    const arrival=MISSION_CATALOG.find(m=>m.id==="sqr-arrival").build(cs,w,realism,options);
    const atis=MISSION_CATALOG.find(m=>m.id==="sqr-cold-dep").build(cs,w,realism).steps[0];
    return {...arrival,startNode:"cruise",steps:[
      ...enroute(cs),
      {...atis,autoTuneNext:"124.6",nextLabel:"Return to Approach"},
      {id:"inbound-leg",kind:"taxi",prompt:"Fly toward Regional, staying outside Class C until communications are established.",
        choices:[{label:"Proceed to 12 miles east",correct:true,path:["outside"]}]},
      ...arrival.steps
    ]};
  }
};
MISSION_CATALOG.push(journey);
