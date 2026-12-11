// Aviation Radio Evaluator & Web Speech Recognition Wrapper.
// Understands ICAO phonetics, spoken numbers, real-world slang ("nineteen one", "point niner", "wilco"),
// mandatory readback enforcement (AIM 4-4-7), and common student-pilot polish items.

import { PHONETIC } from "./callsign.js?v=062634110c";

const WORD_TO_DIGIT = {
  zero: "0", oh: "0", o: "0",
  one: "1", wun: "1", won: "1",
  two: "2", to: "2", too: "2",
  three: "3", tree: "3",
  four: "4", fower: "4", for: "4",
  five: "5", fife: "5",
  six: "6",
  seven: "7",
  eight: "8", ait: "8", ate: "8",
  nine: "9", niner: "9",
};

const COMPOUND_NUMS = {
  ten: "10", eleven: "11", twelve: "12", thirteen: "13", fourteen: "14",
  fifteen: "15", sixteen: "16", seventeen: "17", eighteen: "18", nineteen: "19",
  twenty: "20", thirty: "30",
};

const PHONETIC_TO_CHAR = {};
for (const [ch, word] of Object.entries(PHONETIC)) {
  PHONETIC_TO_CHAR[word.toLowerCase()] = ch.toLowerCase();
}
// Common ASR spellings of ICAO phonetics
Object.assign(PHONETIC_TO_CHAR, {
  alpha: "a", alfa: "a",
  bravo: "b",
  charlie: "c",
  delta: "d",
  echo: "e",
  foxtrot: "f",
  golf: "g",
  hotel: "h",
  india: "i",
  juliet: "j", juliett: "j",
  kilo: "k",
  lima: "l",
  mike: "m",
  november: "n",
  oscar: "o",
  papa: "p", poppa: "p",
  quebec: "q",
  romeo: "r",
  sierra: "s",
  tango: "t",
  uniform: "u",
  victor: "v",
  whiskey: "w", whisky: "w",
  xray: "x", "x-ray": "x",
  yankee: "y",
  zulu: "z",
});

/**
 * Normalize raw spoken or tapped aviation transcript into lowercase clean text + compact token stream
 * so "Runway two seven", "runway 27", and "twenty-seven" all match cleanly.
 */
export function normalizeAviationText(raw) {
  let s = String(raw || "").toLowerCase();
  s = s.replace(/[.,!?;:"'()]/g, " ");
  s = s.replace(/-/g, " ");
  // Common ASR mishearings in aviation
  s = s
    .replace(/\bnine\s*er\b/g, "niner")
    .replace(/\bhold\s+shorts?\b/g, "hold short")
    .replace(/\bline\s+up\s+in\s+weight\b/g, "line up and wait")
    .replace(/\bline\s+up\s+and\s+weight\b/g, "line up and wait")
    .replace(/\btouch\s+and\s+goes?\b/g, "touch and go")
    .replace(/\bgo\s+around\b/g, "go around")
    .replace(/\bgoing\s+around\b/g, "go around")
    .replace(/\bmid\s+field\b/g, "midfield")
    .replace(/\bdown\s+wind\b/g, "downwind")
    .replace(/\bcross\s+wind\b/g, "crosswind")
    .replace(/\bup\s+wind\b/g, "upwind")
    .replace(/\bback\s+taxi\w*\b/g, "back taxi")
    .replace(/\bstraight\s+out\b/g, "straight out")
    .replace(/\bstraight\s+in\b/g, "straight in")
    .replace(/\bfull\s+stop\b/g, "full stop")
    .replace(/\bcleared\s+for\s+the\s+option\b/g, "cleared for the option")
    .replace(/\bclear\s+of\b/g, "clear of")
    .replace(/\bcedar\s+creek\b/g, "cedar creek")
    .replace(/\bsquawk\s+regional\b/g, "squawk")
    .replace(/\bsquawk\s+ground\b/g, "squawk ground")
    .replace(/\bsquawk\s+tower\b/g, "squawk tower")
    .replace(/\btake\s+off\b/g, "takeoff")
    .replace(/\s+/g, " ")
    .trim();

  // Build a phonetic/digit-collapsed version for callsign & number matching
  const words = s.split(" ").filter(Boolean);
  const compactTokens = words.map((w) => {
    if (WORD_TO_DIGIT[w] !== undefined) return WORD_TO_DIGIT[w];
    if (PHONETIC_TO_CHAR[w] !== undefined) return PHONETIC_TO_CHAR[w];
    if (COMPOUND_NUMS[w] !== undefined) return COMPOUND_NUMS[w];
    return w;
  });

  // Also convert spoken number sequences ("two seven" -> "27", "one one niner point one" -> "119.1")
  let digitText = words
    .map((w) => {
      if (w === "point" || w === "decimal") return ".";
      if (WORD_TO_DIGIT[w] !== undefined) return WORD_TO_DIGIT[w];
      if (COMPOUND_NUMS[w] !== undefined) return COMPOUND_NUMS[w];
      return w;
    })
    .join(" ");

  // Collapse adjacent single digits separated by spaces: "2 7" -> "27", "1 1 9 . 1" -> "119.1", "point 9" -> ".9"
  digitText = digitText
    .replace(/(\d)\s+(?=\d)/g, "$1")
    .replace(/(\d)\s*\.\s*(\d)/g, "$1.$2")
    .replace(/\.\s+(\d)/g, ".$1")
    .replace(/\b20\s*(\d)\b/g, "2$1")
    .replace(/\b30\s*(\d)\b/g, "3$1");

  // Join single-char phonetic/digit runs for tail matching ("1 7 2 s p" -> "172sp")
  const compactFlat = compactTokens
    .join(" ")
    .replace(/\b([a-z0-9])\s+(?=[a-z0-9]\b)/g, "$1")
    .replace(/\b([a-z0-9])\s+(?=[a-z0-9]\b)/g, "$1");

  return { raw: String(raw || ""), text: s, digitText, compactFlat, words };
}

function matchesCallsign(norm, callsign, allowAbbrev = true) {
  const flat = norm.compactFlat.replace(/\s+/g, "");
  const body = callsign.bodyLower;       // e.g. "172sp"
  const short3 = callsign.shortLower;    // e.g. "2sp"
  const last2 = body.slice(-2);          // fallback for noisy ASR if type is present

  const hasFull = flat.includes(body) || norm.digitText.includes(body);
  const hasShort = flat.includes(short3) || norm.digitText.includes(short3);
  const hasType =
    norm.text.includes(callsign.typeLower) ||
    norm.text.includes("skyhawk") ||
    norm.text.includes("cessna");

  if (hasFull) return { ok: true, usedAbbrev: false };
  if (hasShort) return { ok: allowAbbrev, usedAbbrev: true, earlyAbbrev: !allowAbbrev };
  // Tolerant ASR match if pilot said aircraft type + last 2 characters
  if (hasType && last2.length === 2 && flat.includes(last2)) {
    return { ok: true, usedAbbrev: true, earlyAbbrev: !allowAbbrev };
  }
  return { ok: false, usedAbbrev: false };
}

function matchesRunway(norm, rwy) {
  const r = String(rwy).toLowerCase();
  const numOnly = r.replace(/^0/, "");
  const patterns = [
    new RegExp(`\\b${r}\\b`),
    new RegExp(`\\b${numOnly}\\b`),
  ];
  // Handle "27" spoken as "twenty seven" -> digitText already turns it into "27"
  return patterns.some((re) => re.test(norm.digitText) || re.test(norm.text));
}

function matchesFreq(norm, freq) {
  const f = String(freq); // e.g., "119.1", "121.9"
  const [mhz, khz] = f.split(".");
  if (norm.digitText.includes(f)) return { ok: true, usedSlang: false };
  // Slang: "nineteen one" ("19 1" / "19.1") for 119.1, or "point niner" (". 9" / "point 9") for 121.9
  const shortMhz = mhz.slice(1); // "19"
  if (
    norm.digitText.includes(`${shortMhz}.${khz}`) ||
    norm.digitText.includes(`${shortMhz} ${khz}`) ||
    norm.digitText.includes(`${shortMhz}${khz}`)
  ) {
    return { ok: true, usedSlang: true };
  }
  if (
    mhz === "121" &&
    (norm.digitText.includes(`.${khz}`) ||
      new RegExp(`\\bpoint\\s*${khz}\\b`).test(norm.digitText) ||
      new RegExp(`\\bpoint\\s*${khz}\\b`).test(norm.text))
  ) {
    return { ok: true, usedSlang: true };
  }
  return { ok: false, usedSlang: false };
}

function matchesTaxiway(norm, twy) {
  const letter = String(twy).toLowerCase();
  const word = (PHONETIC[letter.toUpperCase()] || letter).toLowerCase();
  const altWord = letter === "a" ? "alpha" : word;
  return (
    norm.text.includes(word) ||
    norm.text.includes(altWord) ||
    new RegExp(`\\b(via|taxiway|on|at|to)\\s+${letter}\\b`).test(norm.text)
  );
}

/**
 * Evaluate a pilot transmission (from voice or Tap-to-Build) against step expectations.
 * Returns { passed, needsReadback, missingCritical, missingStandard, polishTips, summary, score }.
 */
export function evaluateTransmission(rawText, spec, ctx) {
  const norm = normalizeAviationText(rawText);
  const { callsign, weather, airport, abbrevAllowed } = ctx;

  // Handle explicit real-world "say again" / "unable" / "student pilot" requests
  if (/\bsay again\b|\brepeat\b/.test(norm.text) && norm.words.length <= 8) {
    return {
      passed: false,
      sayAgain: true,
      needsReadback: false,
      missingCritical: [],
      missingStandard: [],
      polishTips: ["Good habit — never guess an ATC instruction. Asking 'say again' is always the safe move."],
      summary: "Requested ATC to say again.",
      score: null,
    };
  }

  const missingCritical = [];
  const missingStandard = [];
  const polishTips = [];
  let totalWeight = 0;
  let earnedWeight = 0;

  const checkItem = (ok, label, critical = false) => {
    const w = critical ? 2 : 1;
    totalWeight += w;
    if (ok) {
      earnedWeight += w;
    } else if (critical) {
      missingCritical.push(label);
    } else {
      missingStandard.push(label);
    }
  };

  // 1. Facility / Airport name at start
  if (spec.facility) {
    const opts = [].concat(spec.facility).map((x) => x.toLowerCase());
    const ok = opts.some((o) => norm.text.includes(o));
    checkItem(ok, spec.facilityLabel || `Facility (${opts[0]})`, false);
  }

  // 2. Callsign check (with AIM 4-2-4 initial-contact abbreviation coaching)
  if (spec.callsign !== false) {
    const cs = matchesCallsign(norm, callsign, spec.allowAbbrev ?? abbrevAllowed);
    checkItem(cs.ok || Boolean(cs.earlyAbbrev), `Your callsign (${callsign.displayFull})`, Boolean(spec.callsignCritical));
    if (cs.earlyAbbrev) {
      polishTips.push(
        `AIM 4-2-4: Use your full callsign (${callsign.fullSpoken}) on initial contact — only abbreviate after ATC abbreviates it first.`
      );
    }
  }

  // 3. ATIS letter check
  if (spec.atis) {
    const letter = weather.atisCode.toLowerCase();
    const word = weather.atisWord.toLowerCase();
    const hasLetter =
      norm.text.includes(word) ||
      new RegExp(`\\b(information|info|atis|with|have)\\s+${letter}\\b`).test(norm.text);
    checkItem(hasLetter, `ATIS Information ${weather.atisWord}`, false);
    if (!hasLetter && /\bwith the numbers\b|\bgot the numbers\b/.test(norm.text)) {
      polishTips.push(
        `Avoid saying "with the numbers" — state the actual ATIS letter ("Information ${weather.atisWord}") so Ground knows you heard the current broadcast.`
      );
    }
  }

  // 4. Runway assignment / readback
  if (spec.runway) {
    const ok = matchesRunway(norm, spec.runway);
    checkItem(ok, `Runway ${spec.runway}`, Boolean(spec.runwayCritical));
  }

  // 5. Taxiway(s)
  if (spec.taxiways && spec.taxiways.length) {
    for (const tw of spec.taxiways) {
      const ok = matchesTaxiway(norm, tw);
      checkItem(ok, `Taxiway ${PHONETIC[tw.toUpperCase()] || tw}`, Boolean(spec.taxiCritical));
    }
  }

  // 6. Mandatory Hold Short readback (AIM 4-4-7: MUST include "hold short" + runway number!)
  if (spec.holdShort) {
    const hasHold = /\bhold\s+short\b|\bholding\s+short\b/.test(norm.text);
    const hasRwy = matchesRunway(norm, spec.holdShort);
    checkItem(hasHold && hasRwy, `Hold short Runway ${spec.holdShort}`, true);
  }

  // 7. Runway crossing readback
  if (spec.crossRunway) {
    const hasCross = /\bcross\b|\bcrossing\b/.test(norm.text);
    const hasRwy = matchesRunway(norm, spec.crossRunway);
    checkItem(hasCross && hasRwy, `Cross Runway ${spec.crossRunway}`, true);
  }

  // 8. Frequency readback
  if (spec.freq) {
    const fr = matchesFreq(norm, spec.freq);
    checkItem(fr.ok, `Frequency ${spec.freq}`, Boolean(spec.freqCritical));
    if (fr.ok && fr.usedSlang) {
      polishTips.push(`Nice real-world shorthand — ATC knows "${spec.freq}" from that call.`);
    }
  }

  // 9. Keyword groups (any-of phrase sets, e.g. ["cleared for takeoff", "takeoff"] or ["wilco", "roger", "extend downwind"])
  for (const kw of spec.keywords || []) {
    const ok = kw.any.some((phrase) => {
      const p = phrase.toLowerCase();
      return norm.text.includes(p) || norm.digitText.includes(p);
    });
    checkItem(ok, kw.label, Boolean(kw.critical));
  }

  // 10. CTAF closing airport name (AIM 4-1-9: start AND end with airport name)
  if (spec.ctafClosing && airport) {
    const short = airport.shortName.toLowerCase();
    const parts = norm.text.split(short);
    const appearsTwice = parts.length >= 3;
    const endsWithApt = norm.text.endsWith(short) || norm.text.endsWith(`${short} traffic`);
    if (!appearsTwice && !endsWithApt) {
      polishTips.push(
        `AIM 4-1-9: End CTAF calls with "${airport.name}" too — nearby airports often share 122.8 MHz.`
      );
    }
  }

  // Catch common real-world CTAF anti-patterns
  if (airport && airport.type === "nontowered") {
    if (/\bthe active\b|\bactive runway\b/.test(norm.text)) {
      polishTips.push(
        `Skip "the active" — always state the specific runway number (Runway ${airport.activeRunway}) so there's zero confusion on CTAF.`
      );
    }
    if (/\bplease advise\b/.test(norm.text)) {
      polishTips.push(
        `AIM 4-1-9 discourages "any traffic in the area, please advise" — just state your position and intentions clearly.`
      );
    }
  }

  const score = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 100;
  const needsReadback = missingCritical.length > 0;
  // Pass if all critical readbacks are present and at least 55% of non-critical elements are present
  const passed = !needsReadback && (missingStandard.length === 0 || score >= 60);

  let summary = "Clean transmission.";
  if (needsReadback) {
    summary = `Missing mandatory readback: ${missingCritical.join(", ")}.`;
  } else if (!passed) {
    summary = `Missing key info: ${missingStandard.join(", ")}.`;
  } else if (missingStandard.length > 0) {
    summary = `Cleared to proceed — minor omission: ${missingStandard.join(", ")}.`;
  }

  return {
    passed,
    needsReadback,
    missingCritical,
    missingStandard,
    polishTips,
    summary,
    score,
  };
}

/**
 * Browser Web Speech Recognition wrapper (gracefully detects support).
 */
export function createSpeechRecognizer() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    return { supported: false, start: () => {}, stop: () => {} };
  }

  let rec = null;
  let active = false;

  return {
    supported: true,
    isListening: () => active,
    start({ onInterim, onFinal, onError, onEnd } = {}) {
      if (active && rec) {
        try { rec.stop(); } catch (e) {}
      }
      rec = new SR();
      rec.lang = "en-US";
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 2;
      active = true;

      let finalTranscript = "";

      rec.onresult = (event) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const t = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalTranscript += (finalTranscript ? " " : "") + t;
          } else {
            interim += t;
          }
        }
        const combined = (finalTranscript + (interim ? " " + interim : "")).trim();
        if (onInterim) onInterim(combined);
      };

      rec.onerror = (event) => {
        active = false;
        if (onError) onError(event.error || "speech-error");
      };

      rec.onend = () => {
        active = false;
        if (onFinal && finalTranscript.trim()) onFinal(finalTranscript.trim());
        if (onEnd) onEnd(finalTranscript.trim());
      };

      try {
        rec.start();
      } catch (e) {
        active = false;
        if (onError) onError("start-failed");
      }
    },
    stop() {
      if (rec && active) {
        try { rec.stop(); } catch (e) {}
      }
      active = false;
    },
  };
}
