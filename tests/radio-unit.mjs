// Unit & integrity tests for Squawk School Radio Trainer (/radio/).
// Verifies callsign formatting/randomization, airport graph nodes, mission builders,
// evaluator accuracy (mandatory readbacks, real-world slang, bad-habit coaching), and every mission hint passing.

import assert from "node:assert/strict";
import { AIRPORTS, randomWeather } from "../radio/data/airports.js";
import { MISSION_CATALOG } from "../radio/data/missions.js";
import { buildCallsign, randomTail, sanitizeTail, speakFreq } from "../radio/js/callsign.js";
import { evaluateTransmission } from "../radio/js/evaluator.js";

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
  } catch (err) {
    console.error(`FAIL: ${name}\n`, err);
    process.exitCode = 1;
  }
}

test("callsign sanitization & AIM 4-2-4 formatting", () => {
  assert.equal(sanitizeTail("n738kt"), "N738KT");
  assert.equal(sanitizeTail("418jd"), "N418JD");
  const cs = buildCallsign("N172SP", "Skyhawk");
  assert.equal(cs.fullSpoken, "Skyhawk One Seven Two Sierra Papa");
  assert.equal(cs.abbrevSpoken, "Skyhawk Two Sierra Papa");
  assert.equal(cs.slangSpoken, "Two Sierra Papa");

  const nov = buildCallsign("N914CA", "November");
  assert.equal(nov.fullSpoken, "November Niner One Four Charlie Alfa");

  for (let i = 0; i < 20; i++) {
    const rt = randomTail("N172SP");
    assert.match(rt, /^N[1-9][A-Z0-9]{2,4}$/);
    assert.notEqual(rt, "N172SP");
  }
});

test("slang frequency formatting", () => {
  assert.equal(speakFreq("119.1", { slang: false }), "one one niner point one");
  assert.equal(speakFreq("119.1", { slang: true }), "nineteen one");
  assert.equal(speakFreq("121.9", { slang: true, groundShort: true }), "point niner");
});

test("mandatory hold-short readback enforcement", () => {
  const cs = buildCallsign("N738KT", "Skyhawk");
  const w = randomWeather("KSQK");
  const m = MISSION_CATALOG.find((x) => x.id === "ksqk-holdshort-hs1");
  const run = m.build(cs, w, "real");
  const hsStep = run.steps.find((s) => s.id === "readback-hs18");

  // Missing hold short -> MUST fail with needsReadback = true
  const bad = evaluateTransmission("Runway 27 via Alpha, Skyhawk 8KT", hsStep.evalSpec, {
    callsign: cs, weather: w, airport: AIRPORTS.KSQK, abbrevAllowed: true,
  });
  assert.equal(bad.passed, false);
  assert.equal(bad.needsReadback, true);

  // Spoken real-world readback -> MUST pass
  const good = evaluateTransmission("Runway two seven via alpha, hold short of runway one eight, Skyhawk eight kilo tango", hsStep.evalSpec, {
    callsign: cs, weather: w, airport: AIRPORTS.KSQK, abbrevAllowed: true,
  });
  assert.equal(good.passed, true);
  assert.equal(good.needsReadback, false);
});

test("real-world slang acceptance & bad-habit coaching", () => {
  const cs = buildCallsign("N172SP", "Skyhawk");
  const w = { atisCode: "B", atisWord: "Bravo", altimeter: "30.02", windDir: 270, windSpd: 9 };

  // "Ground point niner" passes 121.9 frequency check
  const mArr = MISSION_CATALOG.find((x) => x.id === "ksqk-arrival").build(cs, w, "real");
  const p9 = mArr.steps.find((s) => s.id === "readback-point-niner");
  const resP9 = evaluateTransmission("Ground point niner, Skyhawk 2SP", p9.evalSpec, {
    callsign: cs, weather: w, airport: AIRPORTS.KSQK, abbrevAllowed: true,
  });
  assert.equal(resP9.passed, true);

  // "with the numbers" triggers ATIS polish tip
  const mDep = MISSION_CATALOG.find((x) => x.id === "ksqk-cold-dep").build(cs, w, "guided");
  const gnd = mDep.steps.find((s) => s.id === "call-ground");
  const resNums = evaluateTransmission("Squawk Ground, Skyhawk 172SP, at the FBO ramp with the numbers, ready to taxi west", gnd.evalSpec, {
    callsign: cs, weather: w, airport: AIRPORTS.KSQK, abbrevAllowed: false,
  });
  assert.ok(resNums.polishTips.some((t) => t.includes("with the numbers")));

  // "clear of the active" triggers CTAF coaching tip
  const mKcdc = MISSION_CATALOG.find((x) => x.id === "kcdc-inbound").build(cs, w, "guided");
  const clr = mKcdc.steps.find((s) => s.id === "ctaf-clear");
  const resAct = evaluateTransmission("Cedar Creek traffic, Skyhawk 2SP, clear of the active, Cedar Creek", clr.evalSpec, {
    callsign: cs, weather: w, airport: AIRPORTS.KCDC, abbrevAllowed: true,
  });
  assert.ok(resAct.polishTips.some((t) => t.includes("the active")));
});

test("every mission node, frequency, and example hint is valid across both modes & custom tails", () => {
  const tails = [
    ["N172SP", "Skyhawk"],
    ["N418JD", "Archer"],
    ["N7392K", "November"],
  ];

  for (const [tail, type] of tails) {
    const cs = buildCallsign(tail, type);
    for (const realism of ["guided", "real"]) {
      for (const m of MISSION_CATALOG) {
        const ap = AIRPORTS[m.airportId];
        assert.ok(ap, `Airport ${m.airportId} exists`);
        const w = randomWeather(m.airportId);
        const run = m.build(cs, w, realism);
        assert.ok(ap.nodes[run.startNode], `${m.id}: startNode ${run.startNode} exists`);

        let abbrevAllowed = false;
        for (const step of run.steps) {
          if (step.freqKey) {
            assert.ok(ap.freqs[step.freqKey], `${m.id}/${step.id}: freqKey ${step.freqKey} exists`);
          }
          if (step.routeHint) {
            for (const nid of step.routeHint) {
              assert.ok(ap.nodes[nid], `${m.id}/${step.id}: routeHint node ${nid} exists`);
            }
          }
          if (step.kind === "taxi") {
            assert.ok(step.choices.some((c) => c.correct), `${m.id}/${step.id}: has at least one correct choice`);
            for (const ch of step.choices) {
              if (ch.path) {
                for (const nid of ch.path) {
                  assert.ok(ap.nodes[nid], `${m.id}/${step.id}: path node ${nid} exists`);
                }
              }
            }
          }
          if (step.kind === "transmit" || step.kind === "readback") {
            assert.ok(step.hint, `${m.id}/${step.id}: has hint`);
            const res = evaluateTransmission(step.hint, step.evalSpec, {
              callsign: cs, weather: w, airport: ap, abbrevAllowed,
            });
            assert.equal(
              res.passed,
              true,
              `${m.id}/${step.id} (${tail}, ${realism}) hint failed: "${step.hint}" -> ${res.summary} (missing crit: ${res.missingCritical}, std: ${res.missingStandard})`
            );
            if (step.atcReply?.setsAbbrev) abbrevAllowed = true;
          }
        }
      }
    }
  }
});

if (!process.exitCode) {
  console.log(`radio-unit: ${passed} test suites passed (${MISSION_CATALOG.length} missions verified).`);
}
