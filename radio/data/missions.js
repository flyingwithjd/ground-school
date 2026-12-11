// 7 Interactive Aviation Radio Missions for Squawk School Radio Trainer.
// 4 Towered Class D missions (KSQK — Squawk Regional) + 3 Non-Towered CTAF missions (KCDC — Cedar Creek).
// Every mission dynamically adapts to the pilot's chosen/random tail number, randomized ATIS/weather,
// and Guided (clean AIM) vs Real-World (fast cadence, slang frequencies, abbreviated callsigns) mode.

import {
  speakRunway,
  speakFreq,
  speakAltimeter,
  PHONETIC,
} from "../js/callsign.js?v=32a4b1676f";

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
          ? `${airport.name} information ${w.atisWord}, wind ${windSpoken}, sky clear, temp ${w.temp}, dew point ${w.dew}, altimeter ${w.altimeter}. Landing and departing runway ${airport.activeRunway}. Notice to airmen, Taxiway Alpha crosses Runway 18-36 at Hot Spot 1. Advise on initial contact you have ${w.atisWord}.`
          : `${airport.name} Airport information ${w.atisWord}. Wind ${w.windDir} at ${w.windSpd}. Visibility 10, sky clear. Temperature ${w.temp}, dew point ${w.dew}. Altimeter ${w.altimeter}. Visual approaches in use, landing and departing Runway ${airport.activeRunway}. Advise on initial contact you have information ${w.atisWord}.`,
      tts:
        `${airport.name} information ${w.atisWord}. Wind ${windSpoken}. Visibility one zero, sky clear. Altimeter ${altSpoken}. Landing and departing runway ${speakRunway(airport.activeRunway)}. Advise on initial contact you have information ${w.atisWord}.`,
    };
  }
  return {
    role: "awos",
    speaker: `${airport.shortName} AWOS · ${airport.freqs.awos.freq}`,
    text: `${airport.name} automated weather observation. Wind ${String(w.windDir).padStart(3, "0")} at ${w.windSpd}. Visibility 10, sky clear. Temperature ${w.temp}, dew point ${w.dew}. Altimeter ${w.altimeter}.`,
    tts: `${airport.name} automated weather observation. Wind ${windSpoken}. Visibility one zero, sky clear. Altimeter ${altSpoken}.`,
  };
}

export const MISSION_CATALOG = [
  // ======================== TOWERED (KSQK) ========================
  {
    id: "ksqk-cold-dep",
    airportId: "KSQK",
    kind: "towered",
    badge: "Class D · Departure",
    level: "Fundamentals",
    title: "Cold Departure to Runway 27",
    short: "ATIS, Ground taxi clearance, run-up, Tower handoff, and straight-out departure.",
    duration: "4 min",
    skills: ["ATIS read-in", "Ground taxi call", "Taxiway readback", "Tower handoff", "Takeoff clearance"],
    build(cs, w, realism) {
      const badAtis = wrongAtisWord(w.atisWord);
      const real = realism === "real";
      const gndCall = real ? cs.slangSpoken : cs.abbrevSpoken;
      const gndTts = real ? cs.slangTts : cs.abbrevTts;
      const twrFreqSay = speakFreq("119.1", { slang: real });

      return {
        startNode: "ramp",
        startFreq: "124.85",
        initialTraffic: [
          { x: -160, y: 0, z: 102, hdg: 0, label: "C172" },
        ],
        steps: [
          {
            id: "atis",
            kind: "listen",
            freqKey: "atis",
            prompt: "Listen to ATIS on 124.85. Note the ATIS letter, wind, altimeter, and active runway on your kneeboard.",
            broadcast: buildAtisBroadcast({ name: "Squawk Regional", shortName: "Squawk", type: "towered", activeRunway: "27", freqs: { atis: { freq: "124.85" } } }, w, realism),
            nextLabel: "Switch to Ground (121.9)",
            autoTuneNext: "121.9",
            coaching: "Always grab ATIS before calling Ground so you can confirm the current information letter on initial contact.",
          },
          {
            id: "call-ground",
            kind: "transmit",
            freqKey: "ground",
            prompt: "You're at the FBO Ramp ready to taxi VFR to the west. Call Squawk Ground with who you are, where you are, ATIS letter, and what you want.",
            hint: `Squawk Ground, ${cs.fullSpoken}, at the FBO ramp with information ${w.atisWord}, ready to taxi, VFR west.`,
            evalSpec: {
              facility: ["squawk ground", "ground"],
              facilityLabel: "Squawk Ground",
              callsign: true,
              allowAbbrev: false,
              atis: true,
              keywords: [
                { any: ["ramp", "fbo", "parking"], label: "Your location (FBO ramp)" },
                { any: ["taxi", "vfr", "west", "departure", "departing"], label: "Request to taxi" },
              ],
            },
            builder: [
              { label: "Facility", opts: ["Squawk Ground", "Squawk Tower", "Squawk Traffic"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Location & ATIS", opts: [`at the FBO ramp with information ${w.atisWord}`, `at the FBO ramp with information ${badAtis}`, `at the FBO ramp with the numbers`] },
              { label: "Request", opts: ["ready to taxi, VFR west", "ready for takeoff Runway 27"] },
            ],
            atcReply: {
              role: "ground",
              speaker: "Squawk Ground · 121.9",
              text: real
                ? `${gndCall}, Squawk Ground, Runway 27, taxi via Alpha, cross Runway 18.`
                : `${cs.abbrevSpoken}, Squawk Ground, Runway 27, taxi via Alpha, cross Runway 18.`,
              tts: `${gndTts}, Squawk Ground, runway two seven, taxi via alfa, cross runway one eight.`,
              setsAbbrev: true,
            },
          },
          {
            id: "readback-taxi",
            kind: "readback",
            freqKey: "ground",
            prompt: "Read back Ground's taxi clearance — including the assigned runway, taxiway, and runway crossing.",
            hint: `Runway 27 via Alpha, cross Runway 18, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway: "27",
              runwayCritical: true,
              taxiways: ["A"],
              taxiCritical: true,
              crossRunway: "18",
            },
            readbackChallenge: {
              role: "ground",
              speaker: "Squawk Ground · 121.9",
              text: `${gndCall}, verify Runway 27 via Alpha and crossing Runway 18.`,
              tts: `${gndTts}, verify runway two seven via alfa, and crossing runway one eight.`,
            },
            builder: [
              { label: "Runway & Route", opts: ["Runway 27 via Alpha", "Runway 18 via Bravo", "Taxi to the active"] },
              { label: "Crossing", opts: ["cross Runway 18", "hold short of Runway 18"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, "Roger"] },
            ],
            atcConfirm: {
              role: "ground",
              speaker: "Squawk Ground · 121.9",
              text: real ? `${gndCall}, readback correct.` : `${cs.abbrevSpoken}, readback correct.`,
              tts: `${gndTts}, readback correct.`,
            },
          },
          {
            id: "taxi-to-runup",
            kind: "taxi",
            routeHint: ["ramp", "ramp_edge", "twy_a_w", "twy_a_c", "hs_18_w", "cross_18", "twy_a_e", "twy_a_b", "runup"],
            prompt: "You're cleared onto Alpha, across Runway 18, to Runway 27. Taxi out from the FBO Ramp.",
            choices: [
              {
                label: "Taxi onto Alpha, cross Rwy 18 → Run-up Pad",
                detail: "Cleared via Alpha, crossing Rwy 18",
                correct: true,
                path: ["ramp_edge", "twy_a_w", "twy_a_c", "hs_18_w", "cross_18", "twy_a_e", "twy_a_b", "runup"],
                durationMs: 4200,
              },
              {
                label: "Turn left onto Charlie toward Runway 27",
                detail: "Shortcut straight to the runway",
                correct: false,
                incursion: true,
                atcScold: {
                  role: "ground",
                  speaker: "Squawk Ground · 121.9",
                  text: `${gndCall}, stop! You are NOT cleared onto Charlie or Runway 27. Follow Alpha east to the approach end of 27.`,
                  tts: `${gndTts}, stop immediately. You are not cleared onto charlie or runway two seven. Stay on alfa.`,
                },
                lesson: "Never enter a runway mid-field or deviate from your cleared taxi route. Always follow the assigned taxiways.",
              },
            ],
          },
          {
            id: "taxi-to-hold27",
            kind: "taxi",
            routeHint: ["runup", "twy_a_end", "hs_27"],
            prompt: "Run-up complete, mags & controls checked. Pull up to the Runway 27 hold-short line on Alpha.",
            choices: [
              {
                label: "Taxi to Runway 27 Hold Short (solid lines)",
                detail: "Stop before the double solid yellow lines",
                correct: true,
                path: ["twy_a_end", "hs_27"],
                durationMs: 2200,
              },
              {
                label: "Pull directly onto Runway 27",
                detail: "Line up and wait for Tower",
                correct: false,
                incursion: true,
                atcScold: {
                  role: "tower",
                  speaker: "Squawk Tower · 119.1",
                  text: `${cs.displayShort}, hold position! You entered Runway 27 without a clearance — possible pilot deviation.`,
                  tts: `${gndTts}, hold position! You crossed the hold short line for runway two seven without clearance.`,
                },
                lesson: "A taxi clearance to a runway NEVER authorizes you to cross the hold-short line of that departure runway. Always stop on the solid-line side and call Tower.",
              },
            ],
          },
          {
            id: "call-tower",
            kind: "transmit",
            freqKey: "tower",
            prompt: `Switch COM1 to Squawk Tower (119.1) and report holding short of Runway 27, ready for VFR departure to the west.`,
            hint: `Squawk Tower, ${cs.fullSpoken}, holding short Runway 27 at Alpha, ready for departure, VFR west.`,
            evalSpec: {
              facility: ["squawk tower", "tower"],
              facilityLabel: "Squawk Tower",
              callsign: true,
              allowAbbrev: false, // New controller (Tower) -> full callsign on initial contact!
              runway: "27",
              runwayCritical: true,
              keywords: [
                { any: ["ready", "departure", "takeoff", "holding short", "hold short"], label: "Holding short / ready for departure" },
              ],
            },
            builder: [
              { label: "Facility", opts: ["Squawk Tower", "Squawk Ground"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Position", opts: ["holding short Runway 27 at Alpha", "holding short Runway 18 at Bravo"] },
              { label: "Intentions", opts: ["ready for departure, VFR west", "ready to taxi"] },
            ],
            atcReply: {
              role: "tower",
              speaker: "Squawk Tower · 119.1",
              text: real
                ? `${cs.abbrevSpoken}, Squawk Tower, wind ${w.windDir} at ${w.windSpd}, Runway 27, cleared for takeoff, straight out approved.`
                : `${cs.abbrevSpoken}, Squawk Tower, wind ${w.windDir} at ${w.windSpd}, Runway 27, cleared for takeoff, make straight-out departure.`,
              tts: `${cs.abbrevTts}, Squawk Tower, wind ${String(w.windDir).split("").join(" ")} at ${w.windSpd}, runway two seven, cleared for takeoff, straight out approved.`,
              setsAbbrev: true,
            },
          },
          {
            id: "readback-takeoff",
            kind: "readback",
            freqKey: "tower",
            prompt: "Read back your takeoff clearance before crossing the hold-short line.",
            hint: `Cleared for takeoff Runway 27, straight out, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway: "27",
              runwayCritical: true,
              keywords: [
                { any: ["cleared for takeoff", "cleared takeoff", "takeoff"], label: "Cleared for takeoff", critical: true },
              ],
            },
            readbackChallenge: {
              role: "tower",
              speaker: "Squawk Tower · 119.1",
              text: `${gndCall}, confirm cleared for takeoff Runway 27.`,
              tts: `${gndTts}, confirm cleared for takeoff runway two seven.`,
            },
            builder: [
              { label: "Clearance", opts: ["Cleared for takeoff Runway 27", "Line up and wait Runway 27", "Roger, taking the active"] },
              { label: "Departure", opts: ["straight out", "left closed traffic"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
            ],
            atcConfirm: null,
          },
          {
            id: "takeoff-roll",
            kind: "taxi",
            routeHint: ["hs_27", "rwy_27_lu", "rwy_27_mid", "upwind_27", "dep_west"],
            prompt: "You're cleared for takeoff Runway 27, straight out. Check final, take the runway, and depart!",
            choices: [
              {
                label: "Take Runway 27 & Depart Straight Out",
                detail: "Full power, rotate 55 kt, climb 74 kt",
                correct: true,
                path: ["rwy_27_lu", "rwy_27_mid", "upwind_27", "dep_west"],
                durationMs: 4200,
              },
            ],
          },
        ],
      };
    },
  },

  {
    id: "ksqk-holdshort-hs1",
    airportId: "KSQK",
    kind: "towered",
    badge: "Class D · Hot Spot",
    level: "Intermediate",
    title: "Hold Short & Hot Spot HS 1",
    short: "Mandatory hold-short readback at intersecting Runway 18/36, 'no delay' crossing, and Line Up and Wait.",
    duration: "5 min",
    skills: ["Mandatory hold-short readback", "Hot Spot awareness", "Runway crossing clearance", "Line Up and Wait"],
    build(cs, w, realism) {
      const real = realism === "real";
      const gndCall = real ? cs.slangSpoken : cs.abbrevSpoken;
      const gndTts = real ? cs.slangTts : cs.abbrevTts;
      const badAtis = wrongAtisWord(w.atisWord);

      return {
        startNode: "ramp",
        startFreq: "121.9",
        initialTraffic: [
          // Frozen situational traffic on short final for intersecting Runway 18
          { x: 30, y: 26, z: -245, hdg: 180, label: "Cherokee · Final 18" },
        ],
        steps: [
          {
            id: "call-ground-hs",
            kind: "transmit",
            freqKey: "ground",
            prompt: `You already copied ATIS Information ${w.atisWord} (Altimeter ${w.altimeter}, Runway 27 in use). Call Squawk Ground from the FBO Ramp for taxi.`,
            hint: `Squawk Ground, ${cs.fullSpoken}, at the FBO ramp with information ${w.atisWord}, ready to taxi.`,
            evalSpec: {
              facility: ["squawk ground", "ground"],
              facilityLabel: "Squawk Ground",
              callsign: true,
              allowAbbrev: false,
              atis: true,
              keywords: [{ any: ["taxi", "ramp", "fbo"], label: "Location & request to taxi" }],
            },
            builder: [
              { label: "Facility", opts: ["Squawk Ground", "Squawk Tower"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "ATIS", opts: [`at the FBO ramp with information ${w.atisWord}`, `at the ramp with information ${badAtis}`] },
              { label: "Request", opts: ["ready to taxi", "request progressive"] },
            ],
            atcReply: {
              role: "ground",
              speaker: "Squawk Ground · 121.9",
              text: real
                ? `${gndCall}, Squawk Ground, Runway 27, taxi via Alpha, hold short of Runway 18 — Cherokee short final 18.`
                : `${cs.abbrevSpoken}, Squawk Ground, Runway 27, taxi via Alpha, hold short of Runway 18 for landing traffic.`,
              tts: `${gndTts}, Squawk Ground, runway two seven, taxi via alfa, hold short of runway one eight, traffic short final one eight.`,
              setsAbbrev: true,
            },
          },
          {
            id: "readback-hs18",
            kind: "readback",
            freqKey: "ground",
            prompt: "CRITICAL READBACK: Ground issued a hold-short instruction for Runway 18. Read it back accurately!",
            hint: `Runway 27 via Alpha, hold short of Runway 18, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway: "27",
              runwayCritical: true,
              taxiways: ["A"],
              taxiCritical: true,
              holdShort: "18",
            },
            readbackChallenge: {
              role: "ground",
              speaker: "Squawk Ground · 121.9",
              text: `${gndCall}, read back hold short Runway 18!`,
              tts: `${gndTts}, read back hold short runway one eight!`,
            },
            builder: [
              { label: "Route", opts: ["Runway 27 via Alpha", "Runway 18 via Alpha"] },
              { label: "Mandatory Hold", opts: ["hold short of Runway 18", "cross Runway 18", "wilco"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, "Roger"] },
            ],
            atcConfirm: {
              role: "ground",
              speaker: "Squawk Ground · 121.9",
              text: `${gndCall}, readback correct.`,
              tts: `${gndTts}, readback correct.`,
            },
          },
          {
            id: "taxi-to-hs18",
            kind: "taxi",
            routeHint: ["ramp", "ramp_edge", "twy_a_w", "twy_a_c", "hs_18_w"],
            prompt: "Taxi out onto Alpha approaching Hot Spot HS 1 (Runway 18/36 intersection). Watch the red 18-36 sign!",
            choices: [
              {
                label: "Taxi on Alpha and HOLD SHORT of Runway 18/36",
                detail: "Stop before the double solid yellow lines at HS 1",
                correct: true,
                path: ["ramp_edge", "twy_a_w", "twy_a_c", "hs_18_w"],
                durationMs: 3200,
              },
              {
                label: "Continue across Runway 18/36 to Runway 27",
                detail: "Keep rolling down Alpha",
                correct: false,
                incursion: true,
                atcScold: {
                  role: "ground",
                  speaker: "Squawk Ground · 121.9",
                  text: `${gndCall}, STOP! HOLD POSITION! You were instructed to hold short of Runway 18 — Cherokee is landing on 18!`,
                  tts: `${gndTts}, stop! Hold position! You were instructed to hold short of runway one eight!`,
                },
                lesson: "Hot Spot HS 1: Whenever ATC gives a hold-short instruction, stop with the entire airplane behind the double solid yellow lines until explicitly cleared across.",
              },
            ],
            arrivalAtc: {
              role: "ground",
              speaker: "Squawk Ground · 121.9",
              text: real
                ? `${gndCall}, Cherokee's clear — cross Runway 18 at Alpha, no delay, continue to 27, contact tower nineteen-one at the end.`
                : `${cs.abbrevSpoken}, cross Runway 18 on Alpha, continue taxi to Runway 27, contact Tower one one niner point one when ready.`,
              tts: real
                ? `${gndTts}, cross runway one eight at alfa, no delay, continue to two seven, contact tower nineteen one at the end.`
                : `${cs.abbrevTts}, cross runway one eight on alfa, continue taxi to runway two seven, contact tower one one niner point one when ready.`,
            },
          },
          {
            id: "readback-cross18",
            kind: "readback",
            freqKey: "ground",
            prompt: "Ground cleared you across Runway 18 and gave you the Tower frequency. Read back the crossing and frequency!",
            hint: `Cross Runway 18 on Alpha, continue to 27, Tower 119.1, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              crossRunway: "18",
              freq: "119.1",
              freqCritical: false,
            },
            readbackChallenge: {
              role: "ground",
              speaker: "Squawk Ground · 121.9",
              text: `${gndCall}, confirm crossing Runway 18 at Alpha.`,
              tts: `${gndTts}, confirm crossing runway one eight at alfa.`,
            },
            builder: [
              { label: "Crossing", opts: ["Cross Runway 18 on Alpha", "Hold short Runway 18"] },
              { label: "Continue & Freq", opts: ["continue to 27, Tower 119.1", "continue to 27, Ground 121.9"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, "Thanks, see ya"] },
            ],
            atcConfirm: null,
          },
          {
            id: "taxi-across-18",
            kind: "taxi",
            routeHint: ["hs_18_w", "cross_18", "twy_a_e", "twy_a_b", "twy_a_end", "hs_27"],
            prompt: "Check both ways on Runway 18/36, cross promptly, and continue down Alpha to Runway 27.",
            choices: [
              {
                label: "Cross Rwy 18 on Alpha → Hold Short Rwy 27",
                detail: "Stay on Alpha past Bravo all the way to 27",
                correct: true,
                path: ["cross_18", "twy_a_e", "twy_a_b", "twy_a_end", "hs_27"],
                durationMs: 3600,
              },
              {
                label: "Turn left onto Bravo toward Runway 27",
                detail: "Intersection departure at Bravo",
                correct: false,
                incursion: false,
                atcScold: {
                  role: "ground",
                  speaker: "Squawk Ground · 121.9",
                  text: `${gndCall}, looks like you're turning onto Bravo — stay on Alpha all the way to the approach end of 27.`,
                  tts: `${gndTts}, looks like you turned onto bravo. Stay on alfa to the approach end of two seven.`,
                },
                lesson: "Unless you request and receive an intersection departure, stay on your cleared taxiway to the full-length approach end.",
              },
            ],
          },
          {
            id: "tower-luaw-call",
            kind: "transmit",
            freqKey: "tower",
            prompt: "Tune Tower (119.1) and report holding short of Runway 27 at Alpha, ready for takeoff.",
            hint: `Squawk Tower, ${cs.fullSpoken}, holding short Runway 27 at Alpha, ready for departure.`,
            evalSpec: {
              facility: ["squawk tower", "tower"],
              facilityLabel: "Squawk Tower",
              callsign: true,
              allowAbbrev: false,
              runway: "27",
              runwayCritical: true,
              keywords: [{ any: ["ready", "departure", "takeoff", "holding short"], label: "Ready for departure" }],
            },
            builder: [
              { label: "Facility", opts: ["Squawk Tower", "Squawk Ground"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Position", opts: ["holding short Runway 27 at Alpha, ready for departure", "crossing Runway 18"] },
            ],
            atcReply: {
              role: "tower",
              speaker: "Squawk Tower · 119.1",
              text: real
                ? `${cs.abbrevSpoken}, Squawk Tower, Runway 27, line up and wait — traffic departing Runway 18.`
                : `${cs.abbrevSpoken}, Squawk Tower, Runway 27, line up and wait. Traffic departing intersecting Runway 18.`,
              tts: `${cs.abbrevTts}, Squawk Tower, runway two seven, line up and wait. Traffic departing runway one eight.`,
              setsAbbrev: true,
            },
          },
          {
            id: "readback-luaw",
            kind: "readback",
            freqKey: "tower",
            prompt: "Tower said 'Line up and wait' — NOT cleared for takeoff! Read back the instruction accurately.",
            hint: `Runway 27, line up and wait, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway: "27",
              runwayCritical: true,
              keywords: [{ any: ["line up and wait", "line up"], label: "Line up and wait", critical: true }],
            },
            readbackChallenge: {
              role: "tower",
              speaker: "Squawk Tower · 119.1",
              text: `${gndCall}, hold on the runway — read back Runway 27, line up and wait.`,
              tts: `${gndTts}, read back runway two seven, line up and wait.`,
            },
            builder: [
              { label: "Instruction", opts: ["Runway 27, line up and wait", "Cleared for takeoff Runway 27", "Holding short Runway 27"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, "Wilco"] },
            ],
          },
          {
            id: "lineup-move",
            kind: "taxi",
            routeHint: ["hs_27", "rwy_27_lu"],
            prompt: "Pull onto Runway 27 and hold in position — do NOT start your takeoff roll yet!",
            choices: [
              {
                label: "Line up on Runway 27 and WAIT",
                detail: "Align on centerline, brakes held, wait for takeoff clearance",
                correct: true,
                path: ["rwy_27_lu"],
                durationMs: 2000,
              },
              {
                label: "Line up and immediately take off",
                detail: "Full throttle down Runway 27",
                correct: false,
                incursion: true,
                atcScold: {
                  role: "tower",
                  speaker: "Squawk Tower · 119.1",
                  text: `${gndCall}, ABORT! You were ONLY cleared to line up and wait — NOT cleared for takeoff!`,
                  tts: `${gndTts}, cancel takeoff, hold position! You were only cleared to line up and wait!`,
                },
                lesson: "AIM 4-3-14: 'Line up and wait' authorizes taxiing onto the runway to await takeoff clearance — NEVER takeoff.",
              },
            ],
            arrivalAtc: {
              role: "tower",
              speaker: "Squawk Tower · 119.1",
              text: `${gndCall}, Runway 27, cleared for takeoff, fly runway heading.`,
              tts: `${gndTts}, runway two seven, cleared for takeoff, fly runway heading.`,
            },
          },
          {
            id: "readback-luaw-to",
            kind: "readback",
            freqKey: "tower",
            prompt: "Now you're cleared! Read back cleared for takeoff Runway 27.",
            hint: `Cleared for takeoff Runway 27, runway heading, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway: "27",
              runwayCritical: true,
              keywords: [{ any: ["cleared for takeoff", "takeoff"], label: "Cleared for takeoff", critical: true }],
            },
            builder: [
              { label: "Clearance", opts: ["Cleared for takeoff Runway 27, runway heading", "Line up and wait Runway 27"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
            ],
          },
          {
            id: "depart-hs1",
            kind: "taxi",
            routeHint: ["rwy_27_lu", "rwy_27_mid", "upwind_27"],
            prompt: "Cleared for takeoff Runway 27 — roll and climb out!",
            choices: [
              {
                label: "Takeoff Runway 27",
                detail: "Climb runway heading",
                correct: true,
                path: ["rwy_27_mid", "upwind_27"],
                durationMs: 3200,
              },
            ],
          },
        ],
      };
    },
  },

  {
    id: "ksqk-arrival",
    airportId: "KSQK",
    kind: "towered",
    badge: "Class D · Arrival",
    level: "Intermediate",
    title: "Inbound Arrival, Extend Downwind & Ramp Taxi",
    short: "10-mile initial call to Tower, midfield report, 'extend downwind', landing, 'contact ground point niner', and taxi to FBO.",
    duration: "5 min",
    skills: ["Inbound Tower call", "Sequencing & traffic", "Landing clearance", "'Point niner' handoff", "Post-landing Ground call"],
    build(cs, w, realism) {
      const real = realism === "real";
      const shortCall = real ? cs.slangSpoken : cs.abbrevSpoken;
      const shortTts = real ? cs.slangTts : cs.abbrevTts;
      const badAtis = wrongAtisWord(w.atisWord);

      return {
        startNode: "inbound_e",
        startFreq: "119.1",
        initialTraffic: [
          { x: 380, y: 34, z: -55, hdg: 270, label: "Cherokee · 2mi Final" },
        ],
        steps: [
          {
            id: "inbound-tower",
            kind: "transmit",
            freqKey: "tower",
            prompt: `You're 10 miles east at 3,500 ft with ATIS Information ${w.atisWord}, inbound for a full-stop landing at Squawk Regional. Call Squawk Tower (119.1).`,
            hint: `Squawk Tower, ${cs.fullSpoken}, 10 miles east at 3,500 with information ${w.atisWord}, inbound full stop.`,
            evalSpec: {
              facility: ["squawk tower", "tower"],
              facilityLabel: "Squawk Tower",
              callsign: true,
              allowAbbrev: false,
              atis: true,
              altitude: 3500,
              keywords: [
                { any: ["10 miles", "east", "inbound"], label: "Position (10 miles east)", critical: true },
                { any: ["full stop", "landing", "land"], label: "Intentions (full stop / landing)", critical: true },
              ],
            },
            builder: [
              { label: "Facility", opts: ["Squawk Tower", "Squawk Ground", "Squawk Traffic"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Position & Altitude", opts: [`10 miles east at 3,500`, `10 miles east (no altitude)`] },
              { label: "ATIS & Intent", opts: [`with information ${w.atisWord}, inbound full stop`, `with information ${badAtis}, inbound full stop`, `with the numbers, inbound`] },
            ],
            atcReply: {
              role: "tower",
              speaker: "Squawk Tower · 119.1",
              text: real
                ? `${cs.abbrevSpoken}, Squawk Tower, enter right downwind Runway 27, report midfield.`
                : `${cs.abbrevSpoken}, Squawk Tower, make right traffic Runway 27, report midfield right downwind.`,
              tts: `${cs.abbrevTts}, Squawk Tower, enter right downwind runway two seven, report midfield.`,
              setsAbbrev: true,
            },
          },
          {
            id: "readback-entry",
            kind: "readback",
            freqKey: "tower",
            prompt: "Acknowledge the pattern entry instruction and reporting point.",
            hint: `Enter right downwind Runway 27, report midfield, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway: "27",
              runwayCritical: true,
              keywords: [{ any: ["right downwind", "downwind", "midfield", "wilco"], label: "Right downwind / report midfield" }],
            },
            builder: [
              { label: "Entry", opts: ["Right downwind Runway 27, report midfield", "Left downwind Runway 09", "Straight in Runway 27"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, "Roger"] },
            ],
          },
          {
            id: "fly-midfield",
            kind: "taxi",
            routeHint: ["inbound_e", "dw_entry", "dw_mid"],
            prompt: "Descend to pattern altitude (1,840 ft MSL) and enter right downwind Runway 27.",
            choices: [
              {
                label: "Fly to Midfield Right Downwind (Rwy 27)",
                detail: "Pattern altitude north of Runway 27",
                correct: true,
                path: ["dw_entry", "dw_mid"],
                durationMs: 3200,
              },
            ],
          },
          {
            id: "report-midfield",
            kind: "transmit",
            freqKey: "tower",
            prompt: "You're abeam midfield on right downwind. Make your required midfield report to Tower.",
            hint: `Squawk Tower, ${cs.abbrevSpoken}, midfield right downwind Runway 27.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              keywords: [{ any: ["midfield", "downwind"], label: "Midfield downwind report", critical: true }],
            },
            builder: [
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              { label: "Report", opts: ["midfield right downwind Runway 27", "turning final Runway 27"] },
            ],
            atcReply: {
              role: "tower",
              speaker: "Squawk Tower · 119.1",
              text: real
                ? `${shortCall}, extend downwind, I'll call your base — number two following a Cherokee on two-mile final.`
                : `${cs.abbrevSpoken}, extend downwind, I will call your base. You are number two following a Cherokee on a two-mile final.`,
              tts: `${shortTts}, extend downwind, I'll call your base. Number two following a Cherokee on two mile final.`,
            },
          },
          {
            id: "readback-extend",
            kind: "readback",
            freqKey: "tower",
            prompt: "Read back 'extend downwind' and let Tower know if you're looking for (or see) the Cherokee.",
            hint: `Extend downwind, looking for the Cherokee, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              keywords: [{ any: ["extend", "downwind", "wilco", "looking", "traffic in sight"], label: "Extend downwind / traffic status", critical: true }],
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
            prompt: "Keep flying east on extended downwind — don't turn base until Tower calls it.",
            choices: [
              {
                label: "Extend Right Downwind & Watch the Cherokee",
                detail: "Maintain pattern altitude until Tower calls base",
                correct: true,
                path: ["dw_ext"],
                durationMs: 2200,
              },
              {
                label: "Turn Base Immediately",
                detail: "Cut in ahead of the Cherokee",
                correct: false,
                incursion: true,
                atcScold: {
                  role: "tower",
                  speaker: "Squawk Tower · 119.1",
                  text: `${shortCall}, I said EXTEND downwind! Roll back out on downwind — Cherokee is right below you on final!`,
                  tts: `${shortTts}, roll back out on downwind! I instructed you to extend downwind!`,
                },
                lesson: "When Tower says 'Extend downwind, I'll call your base,' keep flying the downwind heading until explicitly cleared to turn base.",
              },
            ],
            arrivalAtc: {
              role: "tower",
              speaker: "Squawk Tower · 119.1",
              text: real
                ? `${shortCall}, turn base now, wind ${w.windDir} at ${w.windSpd}, Runway 27 cleared to land.`
                : `${cs.abbrevSpoken}, turn right base now, Runway 27 cleared to land, wind ${w.windDir} at ${w.windSpd}.`,
              tts: `${shortTts}, turn base now, runway two seven, cleared to land.`,
            },
          },
          {
            id: "readback-land",
            kind: "readback",
            freqKey: "tower",
            prompt: "Read back your landing clearance!",
            hint: `Turn base, Runway 27 cleared to land, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway: "27",
              runwayCritical: true,
              keywords: [{ any: ["cleared to land", "land"], label: "Cleared to land", critical: true }],
            },
            builder: [
              { label: "Clearance", opts: ["Runway 27, cleared to land", "Runway 27, cleared touch and go", "Roger"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
            ],
          },
          {
            id: "land-and-exit",
            kind: "taxi",
            routeHint: ["dw_ext", "base_27", "final_27", "rwy_27_mid", "rwy_27_ex", "clear_c"],
            prompt: "Fly base and final, land on Runway 27, and exit left onto Charlie — crossing fully past the hold-short lines.",
            choices: [
              {
                label: "Land Runway 27 & Exit onto Charlie (clear of hold bar)",
                detail: "Touch down, brake, roll completely past the dashed/solid hold lines on Charlie",
                correct: true,
                path: ["base_27", "final_27", "rwy_27_mid", "rwy_27_ex", "clear_c"],
                durationMs: 4500,
              },
            ],
            arrivalAtc: {
              role: "tower",
              speaker: "Squawk Tower · 119.1",
              text: real
                ? `${shortCall}, contact ground point niner, good day.`
                : `${cs.abbrevSpoken}, contact Squawk Ground one two one point niner.`,
              tts: real
                ? `${shortTts}, contact ground point niner, good day.`
                : `${cs.abbrevTts}, contact ground one two one point niner.`,
            },
          },
          {
            id: "readback-point-niner",
            kind: "readback",
            freqKey: "tower",
            prompt: real
              ? `Tower said "contact ground point niner" — real-world shorthand for 121.9! Acknowledge and switch.`
              : `Acknowledge Tower's handoff to Ground on 121.9.`,
            hint: `Ground point niner, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              freq: "121.9",
              freqCritical: true,
            },
            builder: [
              { label: "Handoff", opts: ["Ground point niner", "Ground 121.9", "Tower 119.1"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, "Good day"] },
            ],
          },
          {
            id: "call-ground-ramp",
            kind: "transmit",
            freqKey: "ground",
            prompt: "Switch COM1 to Ground (121.9). Report clear of Runway 27 at Charlie and request taxi to the FBO Ramp.",
            hint: `Squawk Ground, ${cs.fullSpoken}, clear of Runway 27 at Charlie, taxi to the FBO ramp.`,
            evalSpec: {
              facility: ["squawk ground", "ground"],
              facilityLabel: "Squawk Ground",
              callsign: true,
              allowAbbrev: true,
              taxiways: ["C"],
              keywords: [{ any: ["ramp", "fbo", "parking", "taxi"], label: "Taxi to FBO ramp" }],
            },
            builder: [
              { label: "Facility", opts: ["Squawk Ground", "Squawk Tower"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Location & Request", opts: ["clear of 27 at Charlie, taxi to the FBO ramp", "at the ramp ready to taxi"] },
            ],
            atcReply: {
              role: "ground",
              speaker: "Squawk Ground · 121.9",
              text: `${shortCall}, Squawk Ground, taxi to the ramp via Alpha.`,
              tts: `${shortTts}, Squawk Ground, taxi to the ramp via alfa.`,
            },
          },
          {
            id: "taxi-to-fbo",
            kind: "taxi",
            routeHint: ["clear_c", "twy_a_c", "twy_a_w", "ramp_edge", "ramp"],
            prompt: "Taxi via Alpha back to the FBO Ramp to complete the flight.",
            choices: [
              {
                label: "Taxi Right onto Alpha → FBO Ramp",
                detail: "Charlie → Alpha west → Non-movement ramp",
                correct: true,
                path: ["twy_a_c", "twy_a_w", "ramp_edge", "ramp"],
                durationMs: 3200,
              },
            ],
          },
        ],
      };
    },
  },

  {
    id: "ksqk-pattern-slang",
    airportId: "KSQK",
    kind: "towered",
    badge: "Class D · Real-World",
    level: "Challenging",
    title: "Pattern Work: Short Approach, Option & Go-Around",
    short: "Fast real-world Tower cadence: 'make short approach', 'cleared for the option', and a sudden Tower-ordered go-around.",
    duration: "4 min",
    skills: ["Short approach", "Cleared for the option", "Go-around readback", "High-workload comms"],
    build(cs, w, realism) {
      const shortCall = realism === "real" ? cs.slangSpoken : cs.abbrevSpoken;
      const shortTts = realism === "real" ? cs.slangTts : cs.abbrevTts;

      return {
        startNode: "dw_mid",
        startFreq: "119.1",
        initialTraffic: [
          { x: 185, y: 0, z: -55, hdg: 270, label: "C152 · On Rwy" },
        ],
        steps: [
          {
            id: "opt-request",
            kind: "transmit",
            freqKey: "tower",
            prompt: "You're midfield right downwind for Runway 27 in closed traffic. Tell Tower you're midfield downwind and request 'the option' (touch-and-go / stop-and-go / full stop).",
            hint: `Squawk Tower, ${cs.abbrevSpoken}, midfield right downwind Runway 27, request the option.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway: "27",
              keywords: [{ any: ["option", "touch and go", "downwind", "midfield"], label: "Midfield downwind / request option" }],
            },
            builder: [
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              { label: "Position", opts: ["midfield right downwind Runway 27", "turning final Runway 27"] },
              { label: "Request", opts: ["request the option", "request taxi to ramp"] },
            ],
            atcReply: {
              role: "tower",
              speaker: "Squawk Tower · 119.1",
              text: `${shortCall}, make short approach, Runway 27 cleared for the option — got a jet on a six-mile final.`,
              tts: `${shortTts}, make short approach, runway two seven cleared for the option, traffic is a jet on a six mile final.`,
              setsAbbrev: true,
            },
          },
          {
            id: "readback-option",
            kind: "readback",
            freqKey: "tower",
            prompt: "Tower asked for a short approach and cleared you for the option! Read it back (or say 'unable' if you can't safely make a short approach).",
            hint: `Make short approach, Runway 27 cleared for the option, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway: "27",
              runwayCritical: true,
              keywords: [
                { any: ["option", "short approach", "unable"], label: "Cleared for the option / short approach", critical: true },
              ],
            },
            builder: [
              { label: "Clearance", opts: ["Short approach, Runway 27 cleared for the option", "Cleared to land Runway 09", "Roger wilco"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
            ],
          },
          {
            id: "fly-short-final",
            kind: "taxi",
            routeHint: ["dw_mid", "base_27", "short_fin"],
            prompt: "Tighten your base turn for a short approach onto Runway 27. Keep your eyes on the runway!",
            choices: [
              {
                label: "Fly Short Approach to Short Final (Rwy 27)",
                detail: "Watch the C152 still rolling on the runway!",
                correct: true,
                path: ["base_27", "short_fin"],
                durationMs: 2800,
              },
            ],
            arrivalAtc: {
              role: "tower",
              speaker: "Squawk Tower · 119.1",
              text: `${shortCall}, GO AROUND! Traffic still on the runway — climb straight ahead, make right traffic Runway 27.`,
              tts: `${shortTts}, go around! Traffic still on the runway. Climb straight ahead, make right traffic runway two seven.`,
            },
          },
          {
            id: "readback-goaround",
            kind: "readback",
            freqKey: "tower",
            prompt: "AVIATE FIRST — then communicate! Acknowledge the go-around (short and crisp, you're busy flying the airplane).",
            hint: `Going around, right traffic 27, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              keywords: [{ any: ["go around", "going around"], label: "Going around", critical: true }],
            },
            builder: [
              { label: "Action", opts: ["Going around, right traffic 27", "Cleared to land 27", "Holding short 27"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, "Roger"] },
            ],
          },
          {
            id: "fly-goaround",
            kind: "taxi",
            routeHint: ["short_fin", "go_around", "crosswind", "dw_mid"],
            prompt: "Full power, carb heat off, flaps up incrementally — sidestep slightly right so you keep the runway traffic in sight and climb back into right traffic!",
            choices: [
              {
                label: "Execute Go-Around & Re-enter Right Downwind",
                detail: "Climb safely above the C152, turn right crosswind → downwind",
                correct: true,
                path: ["go_around", "crosswind", "dw_mid"],
                durationMs: 3800,
              },
              {
                label: "Continue Landing Behind the C152",
                detail: "Try to land anyway",
                correct: false,
                incursion: true,
                atcScold: {
                  role: "tower",
                  speaker: "Squawk Tower · 119.1",
                  text: `${shortCall}, GO AROUND IMMEDIATELY! Runway 27 is occupied — your landing clearance was cancelled!`,
                  tts: `${shortTts}, go around immediately! Runway two seven is occupied!`,
                },
                lesson: "A go-around instruction is mandatory. Cram (full power), climb, clean up flaps in stages, and talk only once the aircraft is climbing safely.",
              },
            ],
            arrivalAtc: {
              role: "tower",
              speaker: "Squawk Tower · 119.1",
              text: `${shortCall}, nice job — runway's clear now, Runway 27 cleared to land, full stop.`,
              tts: `${shortTts}, nice job, runway is clear, runway two seven cleared to land.`,
            },
          },
          {
            id: "readback-final-land",
            kind: "readback",
            freqKey: "tower",
            prompt: "Read back cleared to land Runway 27.",
            hint: `Runway 27 cleared to land, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway: "27",
              runwayCritical: true,
              keywords: [{ any: ["cleared to land", "land"], label: "Cleared to land", critical: true }],
            },
            builder: [
              { label: "Clearance", opts: ["Runway 27, cleared to land", "Going around"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
            ],
          },
          {
            id: "finish-land",
            kind: "taxi",
            routeHint: ["dw_mid", "base_27", "final_27", "rwy_27_mid", "rwy_27_ex", "clear_c"],
            prompt: "Bring it in for a smooth full-stop landing on Runway 27 and clear at Charlie.",
            choices: [
              {
                label: "Land Runway 27 & Exit at Charlie",
                detail: "Full stop, clear of the runway",
                correct: true,
                path: ["base_27", "final_27", "rwy_27_mid", "rwy_27_ex", "clear_c"],
                durationMs: 4200,
              },
            ],
          },
        ],
      };
    },
  },

  // ======================== NON-TOWERED (KCDC) ========================
  {
    id: "kcdc-dep",
    airportId: "KCDC",
    kind: "nontowered",
    badge: "Non-Towered · CTAF",
    level: "Fundamentals",
    title: "Non-Towered Departure (Runway 32)",
    short: "AWOS weather check, taxi self-announce, checking final before taking the runway, and departing the pattern.",
    duration: "4 min",
    skills: ["AWOS wind check", "CTAF sandwich format", "Taxi self-announce", "Taking-the-runway call", "No 'active runway'"],
    build(cs, w, realism) {
      return {
        startNode: "ramp",
        startFreq: "118.325",
        initialTraffic: [],
        steps: [
          {
            id: "awos",
            kind: "listen",
            freqKey: "awos",
            prompt: "Listen to Cedar Creek AWOS (118.325) to pick the best runway for the wind and set your altimeter.",
            broadcast: buildAtisBroadcast({ name: "Cedar Creek", shortName: "Cedar Creek", type: "nontowered", activeRunway: "32", freqs: { awos: { freq: "118.325" } } }, w, realism),
            nextLabel: "Switch to CTAF (122.8)",
            autoTuneNext: "122.8",
            coaching: `Wind ${w.windDir}° favors Runway 32. Notice there's no ATIS letter at a non-towered AWOS!`,
          },
          {
            id: "ctaf-taxi",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: "On CTAF (122.8), announce taxiing from the ramp to Runway 32. Remember the AIM 4-1-9 sandwich: start AND end with 'Cedar Creek'!",
            hint: `Cedar Creek traffic, ${cs.fullSpoken}, taxiing from the ramp to Runway 32 via Alpha, Cedar Creek.`,
            evalSpec: {
              facility: ["cedar creek"],
              facilityLabel: "Cedar Creek traffic",
              callsign: true,
              allowAbbrev: false,
              runway: "32",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [{ any: ["taxi", "taxiing", "ramp"], label: "Taxiing from ramp" }],
            },
            builder: [
              { label: "Start", opts: ["Cedar Creek traffic", "Cedar Creek Ground", "Any traffic in the area"] },
              { label: "Callsign", opts: [cs.fullSpoken, "White high-wing"] },
              { label: "Action", opts: ["taxiing to Runway 32 via Alpha", "taxiing to the active runway", "ready for takeoff"] },
              { label: "End", opts: ["Cedar Creek", "please advise"] },
            ],
          },
          {
            id: "taxi-kcdc-32",
            kind: "taxi",
            routeHint: ["ramp", "twy_a_w", "twy_a_mid", "runup", "twy_a_e", "hs_32"],
            prompt: "Taxi out on Alpha, complete your run-up, and hold short of Runway 32.",
            choices: [
              {
                label: "Taxi via Alpha → Run-Up → Hold Short Rwy 32",
                detail: "Check both approach ends visually while holding short",
                correct: true,
                path: ["twy_a_w", "twy_a_mid", "runup", "twy_a_e", "hs_32"],
                durationMs: 3600,
              },
            ],
          },
          {
            id: "ctaf-depart",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: "Final and base are visually clear! Self-announce taking Runway 32 for a left crosswind departure to the southwest.",
            hint: `Cedar Creek traffic, ${cs.fullSpoken}, departing Runway 32, left crosswind departure to the southwest, Cedar Creek.`,
            evalSpec: {
              facility: ["cedar creek"],
              facilityLabel: "Cedar Creek traffic",
              callsign: true,
              allowAbbrev: true,
              runway: "32",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [
                { any: ["departing", "taking runway", "takeoff", "departure"], label: "Departing Runway 32", critical: true },
                { any: ["southwest", "crosswind", "straight out", "west", "south"], label: "Direction of departure" },
              ],
            },
            builder: [
              { label: "Start", opts: ["Cedar Creek traffic", "Cedar Creek Tower"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Action", opts: ["departing Runway 32, southwest departure", "taking the active runway"] },
              { label: "End", opts: ["Cedar Creek", "any traffic please advise"] },
            ],
          },
          {
            id: "kcdc-takeoff",
            kind: "taxi",
            routeHint: ["hs_32", "rwy_32_lu", "rwy_32_mid", "upwind_32", "cross_32", "dep_sw"],
            prompt: "Take Runway 32, climb out, and turn left crosswind to depart southwest!",
            choices: [
              {
                label: "Depart Runway 32 → Left Crosswind Southwest",
                detail: "Climb to TPA-300 ft before turning crosswind",
                correct: true,
                path: ["rwy_32_lu", "rwy_32_mid", "upwind_32", "cross_32", "dep_sw"],
                durationMs: 4200,
              },
            ],
          },
        ],
      };
    },
  },

  {
    id: "kcdc-inbound",
    airportId: "KCDC",
    kind: "nontowered",
    badge: "Non-Towered · Pattern",
    level: "Fundamentals",
    title: "Inbound 45° Entry & Full Pattern",
    short: "10-mile inbound CTAF call, 45° entry to left downwind Runway 32, base, final, and 'clear of Runway 32'.",
    duration: "5 min",
    skills: ["10-mile call", "45° downwind entry", "Base & final calls", "Clear of runway call"],
    build(cs, w) {
      return {
        startNode: "inbound_s",
        startFreq: "122.8",
        initialTraffic: [],
        steps: [
          {
            id: "ctaf-10mi",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: `You checked AWOS (wind ${w.windDir} at ${w.windSpd}) and are 10 miles south at 3,000 ft. Make your 10-mile inbound CTAF call for left downwind Runway 32.`,
            hint: `Cedar Creek traffic, ${cs.fullSpoken}, 10 miles south at 3,000, inbound for left downwind Runway 32, Cedar Creek.`,
            evalSpec: {
              facility: ["cedar creek"],
              facilityLabel: "Cedar Creek traffic",
              callsign: true,
              allowAbbrev: false,
              altitude: 3000,
              runway: "32",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [
                { any: ["10 miles", "south", "inbound"], label: "Position (10 miles south)", critical: true },
                { any: ["downwind", "left downwind", "45", "landing"], label: "Intentions (left downwind 32)", critical: true },
              ],
            },
            builder: [
              { label: "Start", opts: ["Cedar Creek traffic", "Cedar Creek Tower"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Position & Altitude", opts: ["10 miles south at 3,000", "10 miles south (no altitude)"] },
              { label: "Intent & End", opts: ["inbound left downwind Runway 32, Cedar Creek", "inbound for the active, please advise"] },
            ],
          },
          {
            id: "fly-45-dw",
            kind: "taxi",
            routeHint: ["inbound_s", "entry_45", "dw_32"],
            prompt: "Descend to pattern altitude (2,120 ft MSL) and join the 45° entry to midfield left downwind Runway 32.",
            choices: [
              {
                label: "Join 45° Entry → Left Downwind Runway 32",
                detail: "Standard AIM / AC 90-66C non-towered entry",
                correct: true,
                path: ["entry_45", "dw_32"],
                durationMs: 3000,
              },
            ],
          },
          {
            id: "ctaf-dw",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: "You're entering midfield left downwind for Runway 32. Make your downwind call.",
            hint: `Cedar Creek traffic, ${cs.abbrevSpoken}, entering left downwind Runway 32, Cedar Creek.`,
            evalSpec: {
              facility: ["cedar creek"],
              facilityLabel: "Cedar Creek traffic",
              callsign: true,
              allowAbbrev: true,
              runway: "32",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [{ any: ["downwind", "left downwind"], label: "Left downwind", critical: true }],
            },
            builder: [
              { label: "Start", opts: ["Cedar Creek traffic"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              { label: "Leg", opts: ["left downwind Runway 32", "right downwind Runway 14"] },
              { label: "End", opts: ["Cedar Creek", "over"] },
            ],
          },
          {
            id: "fly-base-kcdc",
            kind: "taxi",
            routeHint: ["dw_32", "base_32"],
            prompt: "Abeam the numbers, reduce power, add 10° flaps, and turn left base for Runway 32.",
            choices: [
              {
                label: "Turn Left Base — Runway 32",
                detail: "Check for straight-in traffic before turning!",
                correct: true,
                path: ["base_32"],
                durationMs: 2400,
              },
            ],
          },
          {
            id: "ctaf-base",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: "Announce turning left base Runway 32 (full stop).",
            hint: `Cedar Creek traffic, ${cs.abbrevSpoken}, turning left base Runway 32, full stop, Cedar Creek.`,
            evalSpec: {
              facility: ["cedar creek"],
              facilityLabel: "Cedar Creek traffic",
              callsign: true,
              allowAbbrev: true,
              runway: "32",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [{ any: ["base", "left base"], label: "Left base", critical: true }],
            },
            builder: [
              { label: "Start", opts: ["Cedar Creek traffic"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              { label: "Leg", opts: ["turning left base Runway 32, full stop", "turning base for the active"] },
              { label: "End", opts: ["Cedar Creek"] },
            ],
          },
          {
            id: "fly-turn-final",
            kind: "taxi",
            routeHint: ["base_32", "final_32"],
            prompt: "Roll out onto final approach for Runway 32 — confirm runway clear and wings level.",
            choices: [
              {
                label: "Turn Final — Runway 32",
                detail: "Align with Runway 32 centerline, 65 kt, flaps 30°",
                correct: true,
                path: ["final_32"],
                durationMs: 2200,
              },
            ],
          },
          {
            id: "ctaf-final",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: "You're turning final for Runway 32. Make your final approach CTAF call (include 'full stop'!).",
            hint: `Cedar Creek traffic, ${cs.abbrevSpoken}, turning final Runway 32, full stop, Cedar Creek.`,
            evalSpec: {
              facility: ["cedar creek"],
              facilityLabel: "Cedar Creek traffic",
              callsign: true,
              allowAbbrev: true,
              runway: "32",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [
                { any: ["final", "short final"], label: "Final approach", critical: true },
                { any: ["full stop", "landing", "land"], label: "Full stop", critical: false },
              ],
            },
            builder: [
              { label: "Start", opts: ["Cedar Creek traffic"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              { label: "Leg", opts: ["turning final Runway 32, full stop", "final for the active"] },
              { label: "End", opts: ["Cedar Creek", "any traffic please advise"] },
            ],
          },
          {
            id: "fly-final-land",
            kind: "taxi",
            routeHint: ["final_32", "rwy_32_mid", "rwy_32_ex", "clear_mid"],
            prompt: "Touch down smoothly on Runway 32 and exit left onto Alpha at midfield, rolling fully past the hold-short lines.",
            choices: [
              {
                label: "Land Runway 32 & Exit onto Alpha",
                detail: "Cross completely past the Runway 32 hold-short bar",
                correct: true,
                path: ["rwy_32_mid", "rwy_32_ex", "clear_mid"],
                durationMs: 3600,
              },
            ],
          },
          {
            id: "ctaf-clear",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: "You're completely past the hold-short line on Alpha. Announce clear of Runway 32 — avoid saying 'clear of the active'!",
            hint: `Cedar Creek traffic, ${cs.abbrevSpoken}, clear of Runway 32 on Alpha, taxiing to the ramp, Cedar Creek.`,
            evalSpec: {
              facility: ["cedar creek"],
              facilityLabel: "Cedar Creek traffic",
              callsign: true,
              allowAbbrev: true,
              runway: "32",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [{ any: ["clear of", "clear"], label: "Clear of Runway 32", critical: true }],
            },
            builder: [
              { label: "Start", opts: ["Cedar Creek traffic"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              { label: "Report", opts: ["clear of Runway 32 on Alpha", "clear of the active"] },
              { label: "End", opts: ["Cedar Creek"] },
            ],
          },
        ],
      };
    },
  },

  {
    id: "kcdc-busy-saturday",
    airportId: "KCDC",
    kind: "nontowered",
    badge: "Non-Towered · Busy CTAF",
    level: "Challenging",
    title: "Busy Saturday Pattern (Real-World Slang)",
    short: "Listen before keying, hear casual real-world pilots ('white high-wing', '5-mile straight-in', 'clear of the active'), and fit cleanly into the pattern.",
    duration: "5 min",
    skills: ["Don't step on calls", "Decoding casual CTAF", "Spacing behind straight-in", "Assertive clear calls"],
    build(cs) {
      return {
        startNode: "dw_32",
        startFreq: "122.8",
        initialTraffic: [
          { x: 430, y: 38, z: -35, hdg: 270, role: "traffic1", label: "Bonanza 44B" },
          { x: -10, y: 0, z: -35, hdg: 270, role: "traffic2", label: "Yellow Cub" },
        ],
        steps: [
          {
            id: "listen-busy-1",
            kind: "listen",
            freqKey: "ctaf",
            prompt: "Busy Saturday on 122.8! Listen to traffic FIRST before pressing PTT — never step on another pilot's transmission.",
            broadcast: {
              role: "traffic1",
              speaker: "CTAF Traffic (Bonanza 44B) · 122.8",
              text: "Cedar Creek traffic, Bonanza Four Four Bravo, three-mile straight-in Runway 32, full stop, Cedar Creek.",
              tts: "Cedar Creek traffic, Bonanza four four bravo, three mile straight in runway three two, full stop, Cedar Creek.",
            },
            nextLabel: "Frequency clear — respond to Bonanza",
            coaching: "Even though AC 90-66C recommends a 45° downwind entry, fast twins and Bonanzas regularly fly straight-in finals in real life. Listen, spot them, and sequence safely!",
          },
          {
            id: "ctaf-sequence",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: "You're on left downwind Runway 32 and spot the fast Bonanza on a 3-mile straight-in. Tell Cedar Creek traffic you'll extend downwind to follow the Bonanza number two.",
            hint: `Cedar Creek traffic, ${cs.abbrevSpoken}, left downwind Runway 32, extending downwind to follow the Bonanza on final, number two, Cedar Creek.`,
            evalSpec: {
              facility: ["cedar creek"],
              facilityLabel: "Cedar Creek traffic",
              callsign: true,
              allowAbbrev: true,
              runway: "32",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [
                { any: ["extend", "extending", "follow", "following", "number two", "number 2", "bonanza", "sight"], label: "Extending downwind / following Bonanza", critical: true },
              ],
            },
            builder: [
              { label: "Start", opts: ["Cedar Creek traffic"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              { label: "Plan", opts: ["left downwind 32, extending to follow the Bonanza number two", "turning base 32 right now, I have right of way"] },
              { label: "End", opts: ["Cedar Creek"] },
            ],
            atcReply: {
              role: "traffic1",
              speaker: "CTAF Traffic (Bonanza 44B) · 122.8",
              text: `Appreciate that ${cs.type}, Bonanza Four Four Bravo's short final 32, see ya on the ramp.`,
              tts: `Appreciate that ${cs.type}, Bonanza four four bravo short final three two.`,
            },
          },
          {
            id: "extend-kcdc-move",
            kind: "taxi",
            routeHint: ["dw_32", "dw_32_ext"],
            prompt: "Extend your left downwind to give the Bonanza room to land and clear the runway.",
            choices: [
              {
                label: "Extend Left Downwind (Give Bonanza Spacing)",
                detail: "Wait until Bonanza passes abeam & calls clear",
                correct: true,
                path: ["dw_32_ext"],
                durationMs: 2400,
              },
              {
                label: "Turn Base Right in Front of the Bonanza",
                detail: "Cut inside the 3-mile straight-in",
                correct: false,
                incursion: true,
                atcScold: {
                  role: "traffic1",
                  speaker: "CTAF Traffic (Bonanza 44B) · 122.8",
                  text: `Whoa — ${cs.type} on base, Bonanza 44B going around, you turned right inside me!`,
                  tts: `Whoa! ${cs.type} on base, Bonanza four four bravo going around!`,
                },
                lesson: "Being 'right' about right-of-way isn't worth a midair. Extending downwind by 20 seconds keeps everyone safe and smooth.",
              },
            ],
            arrivalAtc: {
              role: "traffic2",
              speaker: "CTAF Traffic (Yellow Cub) · 122.8",
              text: "Cedar Creek, yellow Cub clear of the active, back to the hangar.",
              tts: "Cedar Creek, yellow Cub clear of the active, heading to the hangar.",
            },
          },
          {
            id: "fly-base-busy",
            kind: "taxi",
            routeHint: ["dw_32_ext", "base_32"],
            prompt: "Bonanza and Cub are clear! Turn left base for Runway 32.",
            choices: [
              { label: "Turn Left Base — Runway 32", detail: "Scan final before turning", correct: true, path: ["base_32"], durationMs: 2200 },
            ],
          },
          {
            id: "ctaf-base-final",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: "Notice how the Cub used casual slang ('clear of the active') — you stay crisp! Announce turning left base Runway 32, full stop.",
            hint: `Cedar Creek traffic, ${cs.abbrevSpoken}, turning left base for Runway 32, full stop, Cedar Creek.`,
            evalSpec: {
              facility: ["cedar creek"],
              facilityLabel: "Cedar Creek traffic",
              callsign: true,
              allowAbbrev: true,
              runway: "32",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [{ any: ["base", "left base"], label: "Left base", critical: true }],
            },
            builder: [
              { label: "Start", opts: ["Cedar Creek traffic"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, "White Skyhawk"] },
              { label: "Leg", opts: ["turning left base Runway 32, full stop", "turning base for the active"] },
              { label: "End", opts: ["Cedar Creek", "any traffic please advise"] },
            ],
          },
          {
            id: "fly-final-busy",
            kind: "taxi",
            routeHint: ["base_32", "final_32"],
            prompt: "Roll out onto final approach for Runway 32.",
            choices: [
              { label: "Turn Final — Runway 32", detail: "Stabilized approach, runway clear", correct: true, path: ["final_32"], durationMs: 2200 },
            ],
          },
          {
            id: "ctaf-final-busy",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: "Make your final approach call on CTAF (Runway 32, full stop).",
            hint: `Cedar Creek traffic, ${cs.abbrevSpoken}, turning final Runway 32, full stop, Cedar Creek.`,
            evalSpec: {
              facility: ["cedar creek"],
              facilityLabel: "Cedar Creek traffic",
              callsign: true,
              allowAbbrev: true,
              runway: "32",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [{ any: ["final", "short final"], label: "Final approach", critical: true }],
            },
            builder: [
              { label: "Start", opts: ["Cedar Creek traffic"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              { label: "Leg", opts: ["turning final Runway 32, full stop", "final for the active"] },
              { label: "End", opts: ["Cedar Creek"] },
            ],
          },
          {
            id: "land-busy",
            kind: "taxi",
            routeHint: ["final_32", "rwy_32_mid", "rwy_32_ex", "clear_mid"],
            prompt: "Land on Runway 32 and exit onto Alpha, completely past the hold-short line.",
            choices: [
              {
                label: "Land Runway 32 & Exit onto Alpha",
                detail: "Clear past the hold-short bar",
                correct: true,
                path: ["rwy_32_mid", "rwy_32_ex", "clear_mid"],
                durationMs: 3600,
              },
            ],
          },
          {
            id: "ctaf-clear-busy",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: "Make your final crisp call: clear of Runway 32 on Alpha, taxiing to the ramp.",
            hint: `Cedar Creek traffic, ${cs.abbrevSpoken}, clear of Runway 32 on Alpha, taxiing to the ramp, Cedar Creek.`,
            evalSpec: {
              facility: ["cedar creek"],
              facilityLabel: "Cedar Creek traffic",
              callsign: true,
              allowAbbrev: true,
              runway: "32",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [{ any: ["clear of", "clear"], label: "Clear of Runway 32", critical: true }],
            },
            builder: [
              { label: "Start", opts: ["Cedar Creek traffic"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              { label: "Report", opts: ["clear of Runway 32 on Alpha, taxiing to the ramp", "clear of the active"] },
              { label: "End", opts: ["Cedar Creek"] },
            ],
          },
        ],
      };
    },
  },

  {
    id: "ksqk-standby-trap",
    airportId: "KSQK",
    kind: "towered",
    badge: "Class D · 14 CFR 91.129",
    level: "Challenging",
    title: "Class D 'Standby' Trap & Traffic Callouts",
    short: "Know when 'Standby' lets you enter Class D vs. when you MUST remain outside, respond to traffic advisories, and fly a right 360 for spacing.",
    duration: "5 min",
    skills: ["'Aircraft calling, standby' trap", "Class D two-way comms", "Traffic in sight / Negative contact", "Right 360 for spacing"],
    build(cs, w, realism) {
      const real = realism === "real";
      const shortCall = real ? cs.slangSpoken : cs.abbrevSpoken;
      const shortTts = real ? cs.slangTts : cs.abbrevTts;
      const badAtis = wrongAtisWord(w.atisWord);

      return {
        startNode: "inbound_e",
        startFreq: "119.1",
        initialTraffic: [
          { x: 165, y: 62, z: -185, hdg: 90, label: "Mooney 77X" },
          { x: 375, y: 30, z: -55, hdg: 270, label: "Cherokee 412M" },
        ],
        steps: [
          {
            id: "st-call1",
            kind: "transmit",
            freqKey: "tower",
            prompt: `You're 10 miles east at 3,500 ft approaching Squawk's 4 NM Class D ring (dashed blue circle on GPS) with ATIS Information ${w.atisWord}. Call Squawk Tower (119.1).`,
            hint: `Squawk Tower, ${cs.fullSpoken}, 10 miles east at 3,500 with information ${w.atisWord}, inbound full stop.`,
            evalSpec: {
              facility: ["squawk tower", "tower"],
              facilityLabel: "Squawk Tower",
              callsign: true,
              allowAbbrev: false,
              atis: true,
              altitude: 3500,
              keywords: [
                { any: ["10 miles", "east", "inbound"], label: "Position (10 miles east)", critical: true },
                { any: ["full stop", "landing", "land"], label: "Intentions (full stop)", critical: true },
              ],
            },
            builder: [
              { label: "Facility", opts: ["Squawk Tower", "Squawk Ground"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Position & Altitude", opts: ["10 miles east at 3,500", "10 miles east (no altitude)"] },
              { label: "ATIS & Intent", opts: [`with information ${w.atisWord}, inbound full stop`, `with information ${badAtis}, inbound`] },
            ],
            atcReply: {
              role: "tower",
              speaker: "Squawk Tower · 119.1",
              text: "Aircraft calling, standby — Tower's busy.",
              tts: "Aircraft calling, standby.",
            },
          },
          {
            id: "st-decision",
            kind: "taxi",
            routeHint: [],
            prompt: `TRAP (14 CFR 91.129): Tower said "Aircraft calling, standby" — WITHOUT your callsign! Can you enter the 4 NM Class D ring right now?`,
            choices: [
              {
                label: "Remain OUTSIDE Class D (Orbit / Slow Down)",
                detail: "No callsign heard = two-way comms NOT established!",
                correct: true,
                path: ["inbound_e"],
                durationMs: 1400,
              },
              {
                label: "Continue straight into Class D airspace",
                detail: "Tower answered me, so two-way comms are established",
                correct: false,
                incursion: true,
                atcScold: {
                  role: "tower",
                  speaker: "Squawk Tower · 119.1",
                  text: "Unidentified aircraft east of the field — you entered Class D without establishing two-way communications! Remain outside until I say your callsign!",
                  tts: "Unidentified aircraft east of the field, you entered Class Delta without two way communications!",
                },
                lesson: "14 CFR 91.129 & AIM 3-2-5: 'Skyhawk 2SP, standby' establishes two-way comms (you heard your callsign). 'Aircraft calling, standby' does NOT — stay outside the Class D ring!",
              },
            ],
            arrivalAtc: {
              role: "tower",
              speaker: "Squawk Tower · 119.1",
              text: `${cs.abbrevSpoken}, Squawk Tower, thanks for waiting — enter right downwind Runway 27. Traffic 11 o'clock, 2 miles, Mooney midfield downwind at 1,800.`,
              tts: `${cs.abbrevTts}, Squawk Tower, enter right downwind runway two seven. Traffic eleven o'clock, two miles, Mooney midfield downwind at one thousand eight hundred.`,
              setsAbbrev: true,
            },
          },
          {
            id: "st-rb-traffic",
            kind: "readback",
            freqKey: "tower",
            prompt: "Now Tower said your callsign! Read back right downwind Runway 27 AND answer the traffic callout ('traffic in sight' or 'negative contact / looking').",
            hint: `Right downwind Runway 27, traffic in sight, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway: "27",
              runwayCritical: true,
              keywords: [
                { any: ["right downwind", "downwind"], label: "Right downwind", critical: true },
                { any: ["traffic in sight", "in sight", "negative contact", "looking"], label: "Traffic status (in sight / looking)", critical: true },
              ],
            },
            builder: [
              { label: "Entry", opts: ["Right downwind Runway 27", "Left downwind Runway 09"] },
              { label: "Traffic Advisory", opts: ["traffic in sight", "negative contact, looking", "roger"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
            ],
          },
          {
            id: "st-fly-dw",
            kind: "taxi",
            routeHint: ["inbound_e", "dw_entry", "dw_mid"],
            prompt: "Two-way comms established! Descend to 1,840 ft and enter right downwind Runway 27.",
            choices: [
              { label: "Enter Midfield Right Downwind — Rwy 27", detail: "Keep the Mooney in sight ahead", correct: true, path: ["dw_entry", "dw_mid"], durationMs: 3200 },
            ],
            arrivalAtc: {
              role: "tower",
              speaker: "Squawk Tower · 119.1",
              text: `${shortCall}, make a right 360 for spacing behind the Mooney, report rolling back on downwind.`,
              tts: `${shortTts}, make a right three sixty for spacing behind the Mooney.`,
            },
          },
          {
            id: "st-rb-360",
            kind: "readback",
            freqKey: "tower",
            prompt: "Real-world Tower spacing call! Read back 'right 360 for spacing' (or 'unable' if unsafe).",
            hint: `Right 360 for spacing, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              keywords: [{ any: ["360", "three sixty", "unable"], label: "Right 360 / Unable", critical: true }],
            },
            builder: [
              { label: "Instruction", opts: ["Right 360 for spacing", "Left 360", "Turning base now"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, "Wilco"] },
            ],
          },
          {
            id: "st-fly-land",
            kind: "taxi",
            routeHint: ["dw_mid", "dw_ext", "base_27", "final_27"],
            prompt: "Complete your spacing turn — Tower clears you to land as you roll onto base/final.",
            choices: [
              { label: "Complete Spacing → Turn Base & Final Rwy 27", detail: "Keep eyes on the Mooney clearing ahead", correct: true, path: ["dw_ext", "base_27", "final_27"], durationMs: 3200 },
            ],
            arrivalAtc: {
              role: "tower",
              speaker: "Squawk Tower · 119.1",
              text: `${shortCall}, Runway 27 cleared to land, wind ${w.windDir} at ${w.windSpd}.`,
              tts: `${shortTts}, runway two seven, cleared to land.`,
            },
          },
          {
            id: "st-rb-land",
            kind: "readback",
            freqKey: "tower",
            prompt: "Read back Runway 27 cleared to land.",
            hint: `Runway 27 cleared to land, ${cs.abbrevSpoken}.`,
            evalSpec: {
              callsign: true,
              allowAbbrev: true,
              runway: "27",
              runwayCritical: true,
              keywords: [{ any: ["cleared to land", "land"], label: "Cleared to land", critical: true }],
            },
            builder: [
              { label: "Clearance", opts: ["Runway 27 cleared to land", "Cleared touch and go"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
            ],
          },
          {
            id: "st-rollout",
            kind: "taxi",
            routeHint: ["final_27", "rwy_27_mid", "rwy_27_ex", "clear_c"],
            prompt: "Land Runway 27 and exit onto Charlie.",
            choices: [
              { label: "Land Runway 27 & Clear at Charlie", detail: "Roll fully past hold-short line", correct: true, path: ["rwy_27_mid", "rwy_27_ex", "clear_c"], durationMs: 3400 },
            ],
          },
        ],
      };
    },
  },

  {
    id: "kcdc-teardrop",
    airportId: "KCDC",
    kind: "nontowered",
    badge: "Non-Towered · AC 90-66C",
    level: "Intermediate",
    title: "Opposite-Side Midfield Teardrop Entry",
    short: "Arrive from the upwind side (north), overfly midfield 500 ft above TPA, teardrop onto the 45°, and call every leg to touchdown.",
    duration: "6 min",
    skills: ["Opposite-side entry", "Midfield overflight (TPA + 500)", "45° teardrop", "Every leg called (DW/Base/Final/Clear)"],
    build(cs, w) {
      return {
        startNode: "inbound_n",
        startFreq: "122.8",
        initialTraffic: [
          { x: -85, y: 62, z: 120, hdg: 90, role: "traffic1", label: "C172 · Downwind" },
        ],
        steps: [
          {
            id: "td-8mi",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: `You're 8 miles north at 3,000 ft — on the OPPOSITE side from left downwind Runway 32! Announce inbound to overfly midfield at 2,620 ft (TPA + 500 ft) for the teardrop to left downwind 32.`,
            hint: `Cedar Creek traffic, ${cs.fullSpoken}, 8 miles north at 3,000, inbound to overfly midfield at 2,600 for left downwind Runway 32, Cedar Creek.`,
            evalSpec: {
              facility: ["cedar creek"],
              facilityLabel: "Cedar Creek traffic",
              callsign: true,
              allowAbbrev: false,
              altitude: 3000,
              runway: "32",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [
                { any: ["8 miles", "north", "inbound"], label: "Position (8 miles north)", critical: true },
                { any: ["midfield", "overfly", "teardrop", "downwind"], label: "Midfield overflight / left downwind 32", critical: true },
              ],
            },
            builder: [
              { label: "Start", opts: ["Cedar Creek traffic", "Cedar Creek Tower"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Position & Alt", opts: ["8 miles north at 3,000", "8 miles north (no altitude)"] },
              { label: "Intent & End", opts: ["overflying midfield for left downwind Runway 32, Cedar Creek", "entering right downwind 32, Cedar Creek"] },
            ],
          },
          {
            id: "td-fly-mid",
            kind: "taxi",
            routeHint: ["inbound_n", "midfield_over"],
            prompt: "AC 90-66C: Overfly midfield at least 500 ft ABOVE traffic pattern altitude (2,620 ft) — never descend through the active pattern!",
            choices: [
              { label: "Overfly Midfield at 2,620 ft (TPA + 500)", detail: "Observe windsock & pattern traffic safely above TPA", correct: true, path: ["midfield_over"], durationMs: 2600 },
              { label: "Descend to TPA & cut straight across to final", detail: "Shortcut through active pattern", correct: false, incursion: true, atcScold: { role: "traffic1", speaker: "CTAF (C172) · 122.8", text: `Whoa — ${cs.type} descending over the field, Cessna on downwind 32 right underneath you!`, tts: `Whoa! Traffic descending over the field, I am right beneath you on downwind!` }, lesson: "AC 90-66C: Cross midfield at least 500 ft above TPA, fly ~2 miles clear of downwind, THEN descend to TPA before turning back onto the 45°." },
            ],
          },
          {
            id: "td-call-mid",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: "Announce crossing midfield at 2,600 ft to teardrop onto the 45° for left downwind Runway 32.",
            hint: `Cedar Creek traffic, ${cs.abbrevSpoken}, overflying midfield at 2,600, teardrop for left downwind Runway 32, Cedar Creek.`,
            evalSpec: {
              facility: ["cedar creek"],
              facilityLabel: "Cedar Creek traffic",
              callsign: true,
              allowAbbrev: true,
              altitude: 2600,
              runway: "32",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [{ any: ["midfield", "overflying", "crossing", "teardrop"], label: "Overflying midfield / teardrop", critical: true }],
            },
            builder: [
              { label: "Start", opts: ["Cedar Creek traffic"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              { label: "Report", opts: ["overflying midfield at 2,600 for left downwind Runway 32", "crossing midfield (no altitude)"] },
              { label: "End", opts: ["Cedar Creek"] },
            ],
          },
          {
            id: "td-fly-45",
            kind: "taxi",
            routeHint: ["midfield_over", "teardrop_out", "entry_45", "dw_32"],
            prompt: "Fly clear of downwind, descend to 2,120 ft (TPA), and turn right onto the 45° entry to left downwind Runway 32.",
            choices: [
              { label: "Teardrop Clear → Descend to TPA → 45° Left Downwind 32", detail: "Textbook AC 90-66C entry", correct: true, path: ["teardrop_out", "entry_45", "dw_32"], durationMs: 3600 },
            ],
          },
          {
            id: "td-dw",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: "Call entering left downwind Runway 32.",
            hint: `Cedar Creek traffic, ${cs.abbrevSpoken}, entering left downwind Runway 32, Cedar Creek.`,
            evalSpec: {
              facility: ["cedar creek"], facilityLabel: "Cedar Creek traffic", callsign: true, allowAbbrev: true,
              runway: "32", runwayCritical: true, ctafClosing: true,
              keywords: [{ any: ["downwind", "left downwind"], label: "Left downwind", critical: true }],
            },
            builder: [
              { label: "Start", opts: ["Cedar Creek traffic"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              { label: "Leg", opts: ["entering left downwind Runway 32", "entering downwind for the active"] },
              { label: "End", opts: ["Cedar Creek"] },
            ],
          },
          {
            id: "td-fly-base",
            kind: "taxi",
            routeHint: ["dw_32", "base_32"],
            prompt: "Abeam the numbers, slow down, add flaps, and turn left base Runway 32.",
            choices: [{ label: "Turn Left Base — Runway 32", detail: "Scan final approach corridor", correct: true, path: ["base_32"], durationMs: 2200 }],
          },
          {
            id: "td-base",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: "Call turning left base Runway 32, full stop.",
            hint: `Cedar Creek traffic, ${cs.abbrevSpoken}, turning left base Runway 32, full stop, Cedar Creek.`,
            evalSpec: {
              facility: ["cedar creek"], facilityLabel: "Cedar Creek traffic", callsign: true, allowAbbrev: true,
              runway: "32", runwayCritical: true, ctafClosing: true,
              keywords: [{ any: ["base", "left base"], label: "Left base", critical: true }],
            },
            builder: [
              { label: "Start", opts: ["Cedar Creek traffic"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              { label: "Leg", opts: ["turning left base Runway 32, full stop", "turning base for the active"] },
              { label: "End", opts: ["Cedar Creek"] },
            ],
          },
          {
            id: "td-fly-final",
            kind: "taxi",
            routeHint: ["base_32", "final_32"],
            prompt: "Turn final for Runway 32.",
            choices: [{ label: "Turn Final — Runway 32", detail: "Wings level, 65 kt, flaps 30°", correct: true, path: ["final_32"], durationMs: 2200 }],
          },
          {
            id: "td-final",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: "Call turning final Runway 32, full stop.",
            hint: `Cedar Creek traffic, ${cs.abbrevSpoken}, turning final Runway 32, full stop, Cedar Creek.`,
            evalSpec: {
              facility: ["cedar creek"], facilityLabel: "Cedar Creek traffic", callsign: true, allowAbbrev: true,
              runway: "32", runwayCritical: true, ctafClosing: true,
              keywords: [{ any: ["final", "short final"], label: "Final approach", critical: true }],
            },
            builder: [
              { label: "Start", opts: ["Cedar Creek traffic"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              { label: "Leg", opts: ["turning final Runway 32, full stop", "final for the active"] },
              { label: "End", opts: ["Cedar Creek"] },
            ],
          },
          {
            id: "td-land",
            kind: "taxi",
            routeHint: ["final_32", "rwy_32_mid", "rwy_32_ex", "clear_mid"],
            prompt: "Land Runway 32 and exit onto Alpha, clear of the hold-short line.",
            choices: [{ label: "Land Runway 32 & Exit on Alpha", detail: "Cross fully past hold-short bar", correct: true, path: ["rwy_32_mid", "rwy_32_ex", "clear_mid"], durationMs: 3400 }],
          },
          {
            id: "td-clear",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: "Announce clear of Runway 32 on Alpha.",
            hint: `Cedar Creek traffic, ${cs.abbrevSpoken}, clear of Runway 32 on Alpha, Cedar Creek.`,
            evalSpec: {
              facility: ["cedar creek"], facilityLabel: "Cedar Creek traffic", callsign: true, allowAbbrev: true,
              runway: "32", runwayCritical: true, ctafClosing: true,
              keywords: [{ any: ["clear of", "clear"], label: "Clear of Runway 32", critical: true }],
            },
            builder: [
              { label: "Start", opts: ["Cedar Creek traffic"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              { label: "Report", opts: ["clear of Runway 32 on Alpha", "clear of the active"] },
              { label: "End", opts: ["Cedar Creek"] },
            ],
          },
        ],
      };
    },
  },
];

// Multi-voice ambient pattern/ground traffic pools (spoken in distinct voices to make frequencies feel alive)
const TRAFFIC_ACTORS = [
  { call: "Cherokee 412M", spoken: "Cherokee four one two mike", short: "Cherokee", role: "traffic1" },
  { call: "Bonanza 88B", spoken: "Bonanza eight eight bravo", short: "Bonanza", role: "traffic2" },
  { call: "Mooney 77X", spoken: "Mooney seven seven x-ray", short: "Mooney", role: "traffic3" },
  { call: "Warrior 604J", spoken: "Warrior six zero four juliett", short: "Warrior", role: "traffic1" },
  { call: "Cessna 509K", spoken: "Cessna five zero niner kilo", short: "Cessna", role: "traffic2" },
  { call: "Yellow Cub", spoken: "Yellow Cub", short: "Cub", role: "traffic3" },
];

export function pickAmbientChatter(airportId, freqKey) {
  const actor = TRAFFIC_ACTORS[Math.floor(Math.random() * TRAFFIC_ACTORS.length)];
  if (airportId === "KSQK" && freqKey === "ground") {
    const lines = [
      { role: actor.role, speaker: `${actor.call} · 121.9`, text: `Squawk Ground, ${actor.call}, clear of 27 at Charlie, taxi to the south hangars.`, tts: `Squawk Ground, ${actor.spoken}, clear of two seven at charlie, taxi to the south hangars.` },
      { role: "ground", speaker: `Squawk Ground · 121.9`, text: `${actor.call}, taxi to the south hangars via Alpha, hold short Runway 18.`, tts: `${actor.spoken}, taxi to the south hangars via alfa, hold short runway one eight.` },
    ];
    return lines[Math.floor(Math.random() * lines.length)];
  }
  if (airportId === "KSQK" && freqKey === "tower") {
    const lines = [
      { role: actor.role, speaker: `${actor.call} · 119.1`, text: `Squawk Tower, ${actor.call}, midfield right downwind Runway 27, touch and go.`, tts: `Squawk Tower, ${actor.spoken}, midfield right downwind runway two seven, touch and go.` },
      { role: "tower", speaker: `Squawk Tower · 119.1`, text: `${actor.call}, Runway 27 cleared touch and go, wind calm.`, tts: `${actor.spoken}, runway two seven, cleared touch and go.` },
    ];
    return lines[Math.floor(Math.random() * lines.length)];
  }
  if (airportId === "KCDC" && freqKey === "ctaf") {
    const lines = [
      { role: actor.role, speaker: `CTAF (${actor.call}) · 122.8`, text: `Cedar Creek traffic, ${actor.call}, turning left crosswind Runway 32, departing to the north, Cedar Creek.`, tts: `Cedar Creek traffic, ${actor.spoken}, turning left crosswind runway three two, departing north, Cedar Creek.` },
      { role: actor.role, speaker: `CTAF (${actor.call}) · 122.8`, text: `Cedar Creek traffic, ${actor.call}, 5 miles west at 2,800, inbound for left downwind 32, Cedar Creek.`, tts: `Cedar Creek traffic, ${actor.spoken}, five miles west at two thousand eight hundred, inbound left downwind three two, Cedar Creek.` },
      { role: actor.role, speaker: `CTAF (${actor.call}) · 122.8`, text: `Cedar Creek traffic, ${actor.call}, clear of Runway 32 on Alpha, Cedar Creek.`, tts: `Cedar Creek traffic, ${actor.spoken}, clear of runway three two on alfa, Cedar Creek.` },
    ];
    return lines[Math.floor(Math.random() * lines.length)];
  }
  return null;
}

/**
 * Dynamic Random Flight Generator!
 * Synthesizes a fresh, unscripted sequence of aviation events every run — random airport,
 * random inbound altitude, random hold-short vs. clear crossing, random Line Up & Wait vs.
 * immediate takeoff, random extend-downwind vs. surprise go-around, and multi-voice AI traffic.
 */
export function generateRandomMission(scope = "any") {
  const airportId =
    scope === "towered"
      ? "KSQK"
      : scope === "nontowered"
        ? "KCDC"
        : Math.random() < 0.55 ? "KSQK" : "KCDC";

  const roll = Math.random();
  const actorA = TRAFFIC_ACTORS[Math.floor(Math.random() * 3)];
  const actorB = TRAFFIC_ACTORS[3 + Math.floor(Math.random() * 3)];
  const id = `random-${airportId.toLowerCase()}-${Date.now().toString(36)}`;

  if (airportId === "KSQK") {
    const isDeparture = roll < 0.5;
    const holdShort18 = Math.random() < 0.6;
    const doLuaw = Math.random() < 0.5;
    const doGoAround = Math.random() < 0.45;
    const inboundAlt = [2500, 3000, 3500, 4000][Math.floor(Math.random() * 4)];

    if (isDeparture) {
      return {
        id,
        airportId: "KSQK",
        kind: "towered",
        isRandom: true,
        badge: "Random · Class D Departure",
        level: "Live Generator",
        title: `Random Departure · ${holdShort18 ? "Hold Short 18" : "Cross 18"} + ${doLuaw ? "LUAW" : "Direct Takeoff"}`,
        short: "Dynamically generated departure sequence with randomized ATIS, hold-short curveballs, and multi-voice pattern traffic.",
        duration: "4 min",
        skills: ["Random ATIS", holdShort18 ? "Hold short 18" : "Runway crossing", doLuaw ? "Line up and wait" : "Takeoff clearance"],
        build(cs, w, realism) {
          const real = realism === "real";
          const gndCall = real ? cs.slangSpoken : cs.abbrevSpoken;
          const gndTts = real ? cs.slangTts : cs.abbrevTts;
          const badAtis = wrongAtisWord(w.atisWord);
          const depDir = Math.random() < 0.5 ? "west" : "north";

          const steps = [
            {
              id: "r-atis",
              kind: "listen",
              freqKey: "atis",
              prompt: `Random flight generated! Copy ATIS on 124.85 — note the ATIS letter, wind, and altimeter on your kneeboard.`,
              broadcast: buildAtisBroadcast({ name: "Squawk Regional", shortName: "Squawk", type: "towered", activeRunway: "27", freqs: { atis: { freq: "124.85" } } }, w, realism),
              nextLabel: "Switch to Ground (121.9)",
              autoTuneNext: "121.9",
            },
            {
              id: "r-call-gnd",
              kind: "transmit",
              freqKey: "ground",
              prompt: `You're at the FBO Ramp departing VFR ${depDir}. Call Squawk Ground with your full callsign, location, ATIS Information ${w.atisWord}, and request to taxi.`,
              hint: `Squawk Ground, ${cs.fullSpoken}, at the FBO ramp with information ${w.atisWord}, ready to taxi, VFR ${depDir}.`,
              evalSpec: {
                facility: ["squawk ground", "ground"],
                facilityLabel: "Squawk Ground",
                callsign: true,
                allowAbbrev: false,
                atis: true,
                keywords: [
                  { any: ["ramp", "fbo"], label: "Location (FBO ramp)", critical: true },
                  { any: ["taxi", depDir, "vfr", "departure"], label: "Taxi request", critical: true },
                ],
              },
              builder: [
                { label: "Facility", opts: ["Squawk Ground", "Squawk Tower"] },
                { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
                { label: "Location & ATIS", opts: [`at the FBO ramp with information ${w.atisWord}`, `at the FBO ramp with information ${badAtis}`, `at the ramp with the numbers`] },
                { label: "Request", opts: [`ready to taxi, VFR ${depDir}`, "ready for takeoff"] },
              ],
              atcReply: holdShort18
                ? {
                    role: "ground",
                    speaker: "Squawk Ground · 121.9",
                    text: `${gndCall}, Squawk Ground, Runway 27, taxi via Alpha, hold short of Runway 18 — ${actorA.short} landing 18.`,
                    tts: `${gndTts}, Squawk Ground, runway two seven, taxi via alfa, hold short of runway one eight, ${actorA.short} landing one eight.`,
                    setsAbbrev: true,
                  }
                : {
                    role: "ground",
                    speaker: "Squawk Ground · 121.9",
                    text: `${gndCall}, Squawk Ground, Runway 27, taxi via Alpha, cross Runway 18.`,
                    tts: `${gndTts}, Squawk Ground, runway two seven, taxi via alfa, cross runway one eight.`,
                    setsAbbrev: true,
                  },
            },
            {
              id: "r-rb-gnd",
              kind: "readback",
              freqKey: "ground",
              prompt: holdShort18
                ? "Read back your taxi clearance — including the MANDATORY hold short of Runway 18!"
                : "Read back your taxi clearance — including Runway 27, Alpha, and crossing Runway 18.",
              hint: holdShort18
                ? `Runway 27 via Alpha, hold short of Runway 18, ${cs.abbrevSpoken}.`
                : `Runway 27 via Alpha, cross Runway 18, ${cs.abbrevSpoken}.`,
              evalSpec: {
                callsign: true,
                allowAbbrev: true,
                runway: "27",
                runwayCritical: true,
                taxiways: ["A"],
                taxiCritical: true,
                ...(holdShort18 ? { holdShort: "18" } : { crossRunway: "18" }),
              },
              readbackChallenge: {
                role: "ground",
                speaker: "Squawk Ground · 121.9",
                text: holdShort18
                  ? `${gndCall}, read back hold short Runway 18!`
                  : `${gndCall}, confirm Runway 27 via Alpha, cross Runway 18.`,
                tts: holdShort18
                  ? `${gndTts}, read back hold short runway one eight!`
                  : `${gndTts}, confirm runway two seven via alfa, cross runway one eight.`,
              },
              builder: [
                { label: "Route", opts: ["Runway 27 via Alpha", "Runway 18 via Bravo"] },
                { label: "Runway 18", opts: ["hold short of Runway 18", "cross Runway 18", "wilco"] },
                { label: "Callsign", opts: [cs.abbrevSpoken, "Roger"] },
              ],
            },
          ];

          if (holdShort18) {
            steps.push(
              {
                id: "r-taxi-hs18",
                kind: "taxi",
                routeHint: ["ramp", "ramp_edge", "twy_a_w", "twy_a_c", "hs_18_w"],
                prompt: `Taxi onto Alpha and hold short of Runway 18 while ${actorA.call} lands.`,
                choices: [
                  { label: "Taxi on Alpha → HOLD SHORT Runway 18/36", detail: "Stop behind the double solid yellow lines", correct: true, path: ["ramp_edge", "twy_a_w", "twy_a_c", "hs_18_w"], durationMs: 3000 },
                  { label: "Cross Runway 18/36 immediately", detail: "Continue down Alpha without clearance", correct: false, incursion: true, atcScold: { role: "ground", speaker: "Squawk Ground · 121.9", text: `${gndCall}, HOLD POSITION! You were told to hold short of Runway 18!`, tts: `${gndTts}, hold position! You were instructed to hold short of runway one eight!` }, lesson: "Never cross a runway hold-short line without an explicit crossing clearance." },
                ],
                arrivalAtc: {
                  role: "ground",
                  speaker: "Squawk Ground · 121.9",
                  text: real
                    ? `${gndCall}, ${actorA.short}'s clear — cross 18 on Alpha, continue to 27, tower nineteen-one at the end.`
                    : `${cs.abbrevSpoken}, cross Runway 18 on Alpha, continue to Runway 27, contact Tower 119.1 at the end.`,
                  tts: real
                    ? `${gndTts}, cross one eight on alfa, continue to two seven, tower nineteen one at the end.`
                    : `${cs.abbrevTts}, cross runway one eight on alfa, continue to runway two seven, contact tower one one niner point one.`,
                },
              },
              {
                id: "r-rb-cross18",
                kind: "readback",
                freqKey: "ground",
                prompt: "Read back crossing Runway 18 and the Tower frequency (119.1).",
                hint: `Cross Runway 18 on Alpha, Tower 119.1, ${cs.abbrevSpoken}.`,
                evalSpec: { callsign: true, allowAbbrev: true, crossRunway: "18", freq: "119.1", freqCritical: true },
                builder: [
                  { label: "Crossing", opts: ["Cross Runway 18 on Alpha", "Hold short Runway 18"] },
                  { label: "Tower", opts: ["Tower 119.1", "Tower nineteen-one", "Ground 121.9"] },
                  { label: "Callsign", opts: [cs.abbrevSpoken, "See ya"] },
                ],
              },
              {
                id: "r-taxi-27",
                kind: "taxi",
                routeHint: ["hs_18_w", "cross_18", "twy_a_e", "twy_a_b", "twy_a_end", "hs_27"],
                prompt: "Cross Runway 18 and continue on Alpha to hold short of Runway 27.",
                choices: [
                  { label: "Cross Rwy 18 → Hold Short Rwy 27 on Alpha", detail: "Stay on Alpha past Bravo to approach end 27", correct: true, path: ["cross_18", "twy_a_e", "twy_a_b", "twy_a_end", "hs_27"], durationMs: 3200 },
                ],
              }
            );
          } else {
            steps.push({
              id: "r-taxi-direct",
              kind: "taxi",
              routeHint: ["ramp", "ramp_edge", "twy_a_w", "twy_a_c", "hs_18_w", "cross_18", "twy_a_e", "twy_a_b", "twy_a_end", "hs_27"],
              prompt: "Cleared via Alpha across Runway 18. Taxi out and hold short of Runway 27.",
              choices: [
                { label: "Taxi via Alpha, cross Rwy 18 → Hold Short Rwy 27", detail: "Stop behind the double solid lines at Runway 27", correct: true, path: ["ramp_edge", "twy_a_w", "twy_a_c", "hs_18_w", "cross_18", "twy_a_e", "twy_a_b", "twy_a_end", "hs_27"], durationMs: 3800 },
                { label: "Pull straight onto Runway 27", detail: "Skip calling Tower", correct: false, incursion: true, atcScold: { role: "tower", speaker: "Squawk Tower · 119.1", text: `${gndCall}, STOP! You entered Runway 27 without Tower clearance!`, tts: `${gndTts}, stop! You entered runway two seven without clearance!` }, lesson: "Always stop at the departure runway hold-short line and switch to Tower." },
              ],
            });
          }

          steps.push({
            id: "r-call-twr",
            kind: "transmit",
            freqKey: "tower",
            prompt: `Tune Squawk Tower (119.1) and call holding short of Runway 27 at Alpha, ready for VFR departure ${depDir}.`,
            hint: `Squawk Tower, ${cs.fullSpoken}, holding short Runway 27 at Alpha, ready for departure ${depDir}.`,
            evalSpec: {
              facility: ["squawk tower", "tower"],
              facilityLabel: "Squawk Tower",
              callsign: true,
              allowAbbrev: false,
              runway: "27",
              runwayCritical: true,
              keywords: [{ any: ["ready", "departure", "takeoff", "holding short"], label: "Ready for departure", critical: true }],
            },
            builder: [
              { label: "Facility", opts: ["Squawk Tower", "Squawk Ground"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Position", opts: [`holding short Runway 27 at Alpha, ready for departure ${depDir}`, "crossing Runway 18"] },
            ],
            atcReply: doLuaw
              ? { role: "tower", speaker: "Squawk Tower · 119.1", text: `${cs.abbrevSpoken}, Squawk Tower, Runway 27, line up and wait — ${actorB.short} clearing 18.`, tts: `${cs.abbrevTts}, Squawk Tower, runway two seven, line up and wait.`, setsAbbrev: true }
              : { role: "tower", speaker: "Squawk Tower · 119.1", text: `${cs.abbrevSpoken}, Squawk Tower, Runway 27 cleared for takeoff, ${depDir === "west" ? "straight out approved" : "right crosswind approved"}.`, tts: `${cs.abbrevTts}, Squawk Tower, runway two seven, cleared for takeoff.`, setsAbbrev: true },
          });

          if (doLuaw) {
            steps.push(
              {
                id: "r-rb-luaw",
                kind: "readback",
                freqKey: "tower",
                prompt: "Tower issued 'Line up and wait' — read it back cleanly (NOT cleared for takeoff yet).",
                hint: `Runway 27, line up and wait, ${cs.abbrevSpoken}.`,
                evalSpec: { callsign: true, allowAbbrev: true, runway: "27", runwayCritical: true, keywords: [{ any: ["line up and wait", "line up"], label: "Line up and wait", critical: true }] },
                builder: [
                  { label: "Instruction", opts: ["Runway 27, line up and wait", "Cleared for takeoff Runway 27"] },
                  { label: "Callsign", opts: [cs.abbrevSpoken, "Roger"] },
                ],
              },
              {
                id: "r-luaw-move",
                kind: "taxi",
                routeHint: ["hs_27", "rwy_27_lu"],
                prompt: "Taxi onto Runway 27 centerline and hold in position.",
                choices: [
                  { label: "Line Up on Runway 27 and WAIT", detail: "Hold brakes on centerline for takeoff clearance", correct: true, path: ["rwy_27_lu"], durationMs: 1800 },
                  { label: "Take off immediately", detail: "Full throttle without clearance", correct: false, incursion: true, atcScold: { role: "tower", speaker: "Squawk Tower · 119.1", text: `${gndCall}, ABORT! You were only cleared to line up and wait!`, tts: `${gndTts}, abort takeoff, you were only cleared to line up and wait!` }, lesson: "Line up and wait NEVER authorizes takeoff." },
                ],
                arrivalAtc: { role: "tower", speaker: "Squawk Tower · 119.1", text: `${gndCall}, Runway 27 cleared for takeoff, straight out.`, tts: `${gndTts}, runway two seven, cleared for takeoff.` },
              }
            );
          }

          steps.push(
            {
              id: "r-rb-to",
              kind: "readback",
              freqKey: "tower",
              prompt: "Read back your takeoff clearance for Runway 27.",
              hint: `Cleared for takeoff Runway 27, ${cs.abbrevSpoken}.`,
              evalSpec: { callsign: true, allowAbbrev: true, runway: "27", runwayCritical: true, keywords: [{ any: ["cleared for takeoff", "takeoff"], label: "Cleared for takeoff", critical: true }] },
              builder: [
                { label: "Clearance", opts: ["Cleared for takeoff Runway 27", "Line up and wait Runway 27"] },
                { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              ],
            },
            {
              id: "r-depart",
              kind: "taxi",
              routeHint: ["rwy_27_lu", "rwy_27_mid", "upwind_27", "dep_west"],
              prompt: "Take Runway 27 and climb out!",
              choices: [{ label: "Takeoff Runway 27", detail: "Rotate 55 kt, climb 74 kt", correct: true, path: ["rwy_27_lu", "rwy_27_mid", "upwind_27", "dep_west"], durationMs: 3600 }],
            }
          );

          return {
            startNode: "ramp",
            startFreq: "124.85",
            initialTraffic: [
              { x: 30, y: 24, z: -230, hdg: 180, role: actorA.role, label: actorA.call },
              { x: 180, y: 62, z: -185, hdg: 90, role: actorB.role, label: actorB.call },
            ],
            steps,
          };
        },
      };
    }

    // Randomized KSQK Inbound Arrival (with randomized altitude + random go-around or extend downwind!)
    return {
      id,
      airportId: "KSQK",
      kind: "towered",
      isRandom: true,
      badge: "Random · Class D Arrival",
      level: "Live Generator",
      title: `Random Arrival (${inboundAlt.toLocaleString()} ft) · ${doGoAround ? "Surprise Go-Around" : "Traffic Sequencing"}`,
      short: "Unscripted Tower arrival with randomized altitude, ATIS, multi-voice pattern traffic, and a surprise sequencing twist.",
      duration: "5 min",
      skills: [`Altitude (${inboundAlt.toLocaleString()} ft)`, "Pattern entry", doGoAround ? "Go-around" : "Extend downwind", "Ground handoff"],
      build(cs, w, realism) {
        const real = realism === "real";
        const shortCall = real ? cs.slangSpoken : cs.abbrevSpoken;
        const shortTts = real ? cs.slangTts : cs.abbrevTts;
        const badAtis = wrongAtisWord(w.atisWord);
        return {
          startNode: "inbound_e",
          startFreq: "119.1",
          altitudeOverride: { inbound_e: inboundAlt },
          initialTraffic: [
            { x: 380, y: 32, z: -55, hdg: 270, role: actorA.role, label: actorA.call },
            { x: -120, y: 62, z: -185, hdg: 90, role: actorB.role, label: actorB.call },
          ],
          steps: [
            {
              id: "ra-in",
              kind: "transmit",
              freqKey: "tower",
              prompt: `You're 10 miles east at ${inboundAlt.toLocaleString()} ft with ATIS Information ${w.atisWord}, inbound full stop. Call Squawk Tower (119.1) — don't forget your altitude!`,
              hint: `Squawk Tower, ${cs.fullSpoken}, 10 miles east at ${inboundAlt.toLocaleString()} with information ${w.atisWord}, inbound full stop.`,
              evalSpec: {
                facility: ["squawk tower", "tower"],
                facilityLabel: "Squawk Tower",
                callsign: true,
                allowAbbrev: false,
                atis: true,
                altitude: inboundAlt,
                keywords: [
                  { any: ["10 miles", "east", "inbound"], label: "Position (10 miles east)", critical: true },
                  { any: ["full stop", "landing", "land"], label: "Intentions (full stop)", critical: true },
                ],
              },
              builder: [
                { label: "Facility", opts: ["Squawk Tower", "Squawk Ground"] },
                { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
                { label: "Position & Altitude", opts: [`10 miles east at ${inboundAlt.toLocaleString()}`, "10 miles east (no altitude)"] },
                { label: "ATIS & Intent", opts: [`with information ${w.atisWord}, inbound full stop`, `with information ${badAtis}, inbound full stop`] },
              ],
              atcReply: {
                role: "tower",
                speaker: "Squawk Tower · 119.1",
                text: `${cs.abbrevSpoken}, Squawk Tower, enter right downwind Runway 27, number two following a ${actorA.short} on final.`,
                tts: `${cs.abbrevTts}, Squawk Tower, enter right downwind runway two seven, number two following a ${actorA.short} on final.`,
                setsAbbrev: true,
              },
            },
            {
              id: "ra-rb-ent",
              kind: "readback",
              freqKey: "tower",
              prompt: "Read back right downwind Runway 27 and traffic status.",
              hint: `Right downwind Runway 27, looking for the ${actorA.short}, ${cs.abbrevSpoken}.`,
              evalSpec: { callsign: true, allowAbbrev: true, runway: "27", runwayCritical: true, keywords: [{ any: ["right downwind", "downwind"], label: "Right downwind", critical: true }] },
              builder: [
                { label: "Entry", opts: [`Right downwind Runway 27, traffic in sight`, `Right downwind Runway 27, looking for traffic`, "Straight in Runway 09"] },
                { label: "Callsign", opts: [cs.abbrevSpoken, "Roger"] },
              ],
            },
            {
              id: "ra-fly-dw",
              kind: "taxi",
              routeHint: ["inbound_e", "dw_entry", "dw_mid", ...(doGoAround ? ["base_27", "short_fin"] : [])],
              prompt: doGoAround
                ? "Enter right downwind, turn base and short final for Runway 27 — stay alert for runway traffic!"
                : "Descend to pattern altitude (1,840 ft) and join midfield right downwind Runway 27.",
              choices: [
                {
                  label: doGoAround ? "Fly Downwind → Base → Short Final Rwy 27" : "Join Midfield Right Downwind Rwy 27",
                  detail: "Watch traffic ahead on Runway 27",
                  correct: true,
                  path: doGoAround ? ["dw_entry", "dw_mid", "base_27", "short_fin"] : ["dw_entry", "dw_mid"],
                  durationMs: 3600,
                },
              ],
              arrivalAtc: doGoAround
                ? { role: "tower", speaker: "Squawk Tower · 119.1", text: `${shortCall}, GO AROUND! ${actorA.short} still rolling out on 27 — climb straight ahead, right traffic 27.`, tts: `${shortTts}, go around! Traffic still on two seven, climb straight ahead, right traffic two seven.` }
                : { role: "tower", speaker: "Squawk Tower · 119.1", text: `${shortCall}, Runway 27 cleared to land, wind ${w.windDir} at ${w.windSpd}.`, tts: `${shortTts}, runway two seven, cleared to land.` },
            },
            ...(doGoAround
              ? [
                  {
                    id: "ra-rb-ga",
                    kind: "readback",
                    freqKey: "tower",
                    prompt: "Acknowledge the go-around cleanly while climbing out!",
                    hint: `Going around, right traffic 27, ${cs.abbrevSpoken}.`,
                    evalSpec: { callsign: true, allowAbbrev: true, keywords: [{ any: ["go around", "going around"], label: "Going around", critical: true }] },
                    builder: [
                      { label: "Action", opts: ["Going around, right traffic 27", "Cleared to land 27"] },
                      { label: "Callsign", opts: [cs.abbrevSpoken, "Roger"] },
                    ],
                  },
                  {
                    id: "ra-fly-ga",
                    kind: "taxi",
                    routeHint: ["short_fin", "go_around", "crosswind", "dw_mid"],
                    prompt: "Execute go-around and re-enter right downwind Runway 27.",
                    choices: [{ label: "Go Around → Right Downwind 27", detail: "Full power, climb, flaps up in stages", correct: true, path: ["go_around", "crosswind", "dw_mid"], durationMs: 3400 }],
                    arrivalAtc: { role: "tower", speaker: "Squawk Tower · 119.1", text: `${shortCall}, runway's clear — Runway 27 cleared to land.`, tts: `${shortTts}, runway is clear, runway two seven cleared to land.` },
                  },
                ]
              : []),
            {
              id: "ra-rb-land",
              kind: "readback",
              freqKey: "tower",
              prompt: "Read back cleared to land Runway 27.",
              hint: `Runway 27 cleared to land, ${cs.abbrevSpoken}.`,
              evalSpec: { callsign: true, allowAbbrev: true, runway: "27", runwayCritical: true, keywords: [{ any: ["cleared to land", "land"], label: "Cleared to land", critical: true }] },
              builder: [
                { label: "Clearance", opts: ["Runway 27 cleared to land", "Holding short 27"] },
                { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              ],
            },
            {
              id: "ra-land",
              kind: "taxi",
              routeHint: ["dw_mid", "base_27", "final_27", "rwy_27_mid", "rwy_27_ex", "clear_c"],
              prompt: "Land on Runway 27 and clear onto Charlie.",
              choices: [{ label: "Land Runway 27 & Exit at Charlie", detail: "Cross completely past the hold-short line", correct: true, path: ["base_27", "final_27", "rwy_27_mid", "rwy_27_ex", "clear_c"], durationMs: 4000 }],
              arrivalAtc: { role: "tower", speaker: "Squawk Tower · 119.1", text: `${shortCall}, contact ground point niner, good day.`, tts: `${shortTts}, contact ground point niner, good day.` },
            },
            {
              id: "ra-rb-gnd",
              kind: "readback",
              freqKey: "tower",
              prompt: "Acknowledge Tower's handoff to Ground ('point niner' = 121.9).",
              hint: `Ground point niner, ${cs.abbrevSpoken}.`,
              evalSpec: { callsign: true, allowAbbrev: true, freq: "121.9", freqCritical: true },
              builder: [
                { label: "Handoff", opts: ["Ground point niner", "Ground 121.9", "Tower 119.1"] },
                { label: "Callsign", opts: [cs.abbrevSpoken, "Good day"] },
              ],
            },
          ],
        };
      },
    };
  }

  // Randomized Non-Towered KCDC Live Pattern (Multi-Voice Traffic + Random Altitude!)
  const inboundAlt = [2800, 3000, 3200, 3500][Math.floor(Math.random() * 4)];
  const hasStraightIn = Math.random() < 0.65;

  return {
    id,
    airportId: "KCDC",
    kind: "nontowered",
    isRandom: true,
    badge: "Random · Busy CTAF",
    level: "Live Generator",
    title: `Random Cedar Creek (${inboundAlt.toLocaleString()} ft) · ${actorA.short} & ${actorB.short} in Pattern`,
    short: `Unscripted non-towered arrival with randomized altitude, AWOS winds, and multi-voice CTAF traffic (${actorA.call} + ${actorB.call}).`,
    duration: "5 min",
    skills: [`Altitude (${inboundAlt.toLocaleString()} ft)`, "Multi-voice CTAF", "45° entry", hasStraightIn ? "Extend for straight-in" : "Full pattern"],
    build(cs, w, realism) {
      return {
        startNode: "inbound_s",
        startFreq: "122.8",
        altitudeOverride: { inbound_s: inboundAlt },
        initialTraffic: [
          { x: 430, y: 36, z: -35, hdg: 270, role: actorA.role, label: actorA.call },
          { x: -195, y: 58, z: 85, hdg: 180, role: actorB.role, label: actorB.call },
        ],
        steps: [
          {
            id: "rk-listen",
            kind: "listen",
            freqKey: "ctaf",
            prompt: `You're 10 miles south at ${inboundAlt.toLocaleString()} ft. Listen to Cedar Creek traffic first so you build the mental picture before keying!`,
            broadcast: {
              role: actorB.role,
              speaker: `CTAF (${actorB.call}) · 122.8`,
              text: `Cedar Creek traffic, ${actorB.call}, turning left crosswind Runway 32, departing to the northwest, Cedar Creek.`,
              tts: `Cedar Creek traffic, ${actorB.spoken}, turning left crosswind runway three two, departing northwest, Cedar Creek.`,
            },
            nextLabel: "Frequency clear — make 10-mile call",
          },
          {
            id: "rk-10mi",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: `Make your 10-mile inbound CTAF call: airport name, full callsign, 10 miles south at ${inboundAlt.toLocaleString()} ft, inbound left downwind Runway 32, airport name.`,
            hint: `Cedar Creek traffic, ${cs.fullSpoken}, 10 miles south at ${inboundAlt.toLocaleString()}, inbound left downwind Runway 32, Cedar Creek.`,
            evalSpec: {
              facility: ["cedar creek"],
              facilityLabel: "Cedar Creek traffic",
              callsign: true,
              allowAbbrev: false,
              altitude: inboundAlt,
              runway: "32",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [
                { any: ["10 miles", "south", "inbound"], label: "Position (10 miles south)", critical: true },
                { any: ["downwind", "left downwind", "45"], label: "Intentions (left downwind 32)", critical: true },
              ],
            },
            builder: [
              { label: "Start", opts: ["Cedar Creek traffic", "Cedar Creek Tower"] },
              { label: "Callsign", opts: [cs.fullSpoken, cs.abbrevSpoken] },
              { label: "Position & Altitude", opts: [`10 miles south at ${inboundAlt.toLocaleString()}`, "10 miles south (no altitude)"] },
              { label: "Intent & End", opts: ["inbound left downwind Runway 32, Cedar Creek", "inbound for the active, please advise"] },
            ],
            atcReply: hasStraightIn
              ? {
                  role: actorA.role,
                  speaker: `CTAF (${actorA.call}) · 122.8`,
                  text: `Cedar Creek traffic, ${actorA.call}, 3-mile straight-in final Runway 32, full stop, Cedar Creek.`,
                  tts: `Cedar Creek traffic, ${actorA.spoken}, three mile straight in final runway three two, full stop, Cedar Creek.`,
                }
              : null,
          },
          {
            id: "rk-45",
            kind: "taxi",
            routeHint: ["inbound_s", "entry_45", "dw_32"],
            prompt: "Descend to pattern altitude (2,120 ft) and join the 45° entry to left downwind Runway 32.",
            choices: [{ label: "45° Entry → Left Downwind Runway 32", detail: "Keep scanning final for traffic", correct: true, path: ["entry_45", "dw_32"], durationMs: 3000 }],
          },
          {
            id: "rk-dw",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: hasStraightIn
              ? `You're left downwind 32 and spot ${actorA.call} on straight-in final. Announce left downwind 32 and extending to follow them number two!`
              : "Announce entering left downwind Runway 32 on CTAF.",
            hint: hasStraightIn
              ? `Cedar Creek traffic, ${cs.abbrevSpoken}, left downwind Runway 32, extending downwind to follow the ${actorA.short} number two, Cedar Creek.`
              : `Cedar Creek traffic, ${cs.abbrevSpoken}, entering left downwind Runway 32, Cedar Creek.`,
            evalSpec: {
              facility: ["cedar creek"],
              facilityLabel: "Cedar Creek traffic",
              callsign: true,
              allowAbbrev: true,
              runway: "32",
              runwayCritical: true,
              ctafClosing: true,
              keywords: hasStraightIn
                ? [{ any: ["extend", "extending", "follow", "number two", "number 2", "sight"], label: "Extending / following traffic", critical: true }]
                : [{ any: ["downwind", "left downwind"], label: "Left downwind", critical: true }],
            },
            builder: [
              { label: "Start", opts: ["Cedar Creek traffic"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              { label: "Report", opts: hasStraightIn ? [`left downwind 32, extending to follow the ${actorA.short} number two`, "turning base right now"] : ["entering left downwind Runway 32", "entering downwind for the active"] },
              { label: "End", opts: ["Cedar Creek"] },
            ],
            atcReply: hasStraightIn
              ? { role: actorA.role, speaker: `CTAF (${actorA.call}) · 122.8`, text: `Cedar Creek, ${actorA.call} clear of Runway 32 on Alpha, thanks for the spacing!`, tts: `Cedar Creek, ${actorA.spoken} clear of runway three two on alfa, thanks!` }
              : null,
          },
          {
            id: "rk-fly-base",
            kind: "taxi",
            routeHint: ["dw_32", ...(hasStraightIn ? ["dw_32_ext"] : []), "base_32"],
            prompt: hasStraightIn
              ? `${actorA.call} is clear! Extend as needed, then turn left base for Runway 32.`
              : "Abeam the numbers, slow down, add flaps, and turn left base for Runway 32.",
            choices: [
              {
                label: "Turn Left Base — Runway 32",
                detail: "Scan final approach corridor before turning",
                correct: true,
                path: [...(hasStraightIn ? ["dw_32_ext"] : []), "base_32"],
                durationMs: 2600,
              },
            ],
          },
          {
            id: "rk-base",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: "Make your left base CTAF call for Runway 32, full stop.",
            hint: `Cedar Creek traffic, ${cs.abbrevSpoken}, turning left base Runway 32, full stop, Cedar Creek.`,
            evalSpec: {
              facility: ["cedar creek"],
              facilityLabel: "Cedar Creek traffic",
              callsign: true,
              allowAbbrev: true,
              runway: "32",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [{ any: ["base", "left base"], label: "Left base", critical: true }],
            },
            builder: [
              { label: "Start", opts: ["Cedar Creek traffic"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              { label: "Leg", opts: ["turning left base Runway 32, full stop", "turning base for the active"] },
              { label: "End", opts: ["Cedar Creek"] },
            ],
          },
          {
            id: "rk-fly-final",
            kind: "taxi",
            routeHint: ["base_32", "final_32"],
            prompt: "Roll out onto final approach for Runway 32.",
            choices: [
              {
                label: "Turn Final — Runway 32",
                detail: "Wings level, 65 kt, flaps 30°",
                correct: true,
                path: ["final_32"],
                durationMs: 2200,
              },
            ],
          },
          {
            id: "rk-final",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: "Make your final approach CTAF call for Runway 32, full stop.",
            hint: `Cedar Creek traffic, ${cs.abbrevSpoken}, turning final Runway 32, full stop, Cedar Creek.`,
            evalSpec: {
              facility: ["cedar creek"],
              facilityLabel: "Cedar Creek traffic",
              callsign: true,
              allowAbbrev: true,
              runway: "32",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [{ any: ["final", "short final"], label: "Final approach", critical: true }],
            },
            builder: [
              { label: "Start", opts: ["Cedar Creek traffic"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              { label: "Leg", opts: ["turning final Runway 32, full stop", "final for the active"] },
              { label: "End", opts: ["Cedar Creek"] },
            ],
          },
          {
            id: "rk-land",
            kind: "taxi",
            routeHint: ["final_32", "rwy_32_mid", "rwy_32_ex", "clear_mid"],
            prompt: "Runway 32 is clear! Touch down and exit left onto Alpha past the hold-short bar.",
            choices: [
              {
                label: "Land Runway 32 & Exit on Alpha",
                detail: "Cross fully past the hold-short bar",
                correct: true,
                path: ["rwy_32_mid", "rwy_32_ex", "clear_mid"],
                durationMs: 3600,
              },
            ],
          },
          {
            id: "rk-clear",
            kind: "transmit",
            freqKey: "ctaf",
            prompt: "Announce clear of Runway 32 on Alpha (never 'the active'!).",
            hint: `Cedar Creek traffic, ${cs.abbrevSpoken}, clear of Runway 32 on Alpha, Cedar Creek.`,
            evalSpec: {
              facility: ["cedar creek"],
              facilityLabel: "Cedar Creek traffic",
              callsign: true,
              allowAbbrev: true,
              runway: "32",
              runwayCritical: true,
              ctafClosing: true,
              keywords: [{ any: ["clear of", "clear"], label: "Clear of Runway 32", critical: true }],
            },
            builder: [
              { label: "Start", opts: ["Cedar Creek traffic"] },
              { label: "Callsign", opts: [cs.abbrevSpoken, cs.fullSpoken] },
              { label: "Report", opts: ["clear of Runway 32 on Alpha", "clear of the active"] },
              { label: "End", opts: ["Cedar Creek"] },
            ],
          },
        ],
      };
    },
  };
}

