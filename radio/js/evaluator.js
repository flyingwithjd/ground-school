// Aviation Radio Evaluator & Web Speech Recognition Wrapper.
// Understands ICAO phonetics, spoken numbers & altitudes ("three thousand five hundred", "thirty-five hundred"),
// real-world slang ("nineteen one", "point niner", "wilco"), mandatory readbacks (AIM 4-4-7),
// and returns a full item-by-item checklist for crisp retryable feedback.

import {matchFieldName,matchRadioPhrases,startsRadioPhrase,linksManeuver,WORD_TO_DIGIT,COMPOUND_NUMS} from "./radio-lexicon.js?v=1daeae206a";
import {altitudeWords} from "./phraseology.js?v=1daeae206a";
import { PHONETIC, speakRunway } from "./callsign.js?v=1daeae206a";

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
  foxtrot: "f", "fox trot": "f",
  golf: "g", gulf: "g",
  hotel: "h",
  india: "i",
  juliet: "j", juliett: "j",
  kilo: "k",
  lima: "l",
  mike: "m", mic: "m",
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


// ---------- Speech-recognition repair (v7) ----------
// Browsers' speech engines don't know aviation words: "downwind" comes back as "down when",
// "base" as "bass", "touch and go" as "touching go". We repair common mis-hearings, join split words,
// and allow a small edit distance against an aviation vocabulary. Left/right and leg names are never
// swapped for each other, so a genuinely wrong leg or side still fails.
const MISHEARD = [
  [/\bx\s+ray\b/g,"xray"],
  [/\b(?:squawk|squat|squak|skwak|squock)\s*(?:field|filled|feeld)\b/g, "squawk field"],
  [/\bfox trot\b/g,"foxtrot"],
  [/\b(?:28|two eight|twenty eight)\s*(?:left|right|l|r) correction (?:runway )?((?:28|two eight|twenty eight)\s*(?:left|right|l|r))\b/g,"$1"],
  [/\b(down|town|dawn)\s*(when|win|wind|winds|went|wine|wing|windy|winned)\b/g, "downwind"],
  [/\bdownwinds\b/g, "downwind"],
  [/\b(cross|krauss|craws)\s*(when|win|wind|winds|went|wine|wing)\b/g, "crosswind"],
  [/\b(up)\s*(when|win|winds|went|wine)\b/g, "upwind"],
  [/\b(left|right|turning|on|a|the)\s+(bass|face|vase|bays|baise|basie|based|bates|bayes|place|race)\b/g, "$1 base"],
  [/\b(bass|vase|baise|basie)\b/g, "base"],
  [/\b(finals|finale|vinyl|final's|fine all|find all|phenyl)\b/g, "final"],
  [/\b(touch|touched|touching|tuch|dutch)\s*(and|an|in|n|&)?\s*(go|goes|goal|gold|go's|goat)\b/g, "touch and go"],
  [/\btouch\s+and\s+go\s+(and|in)\s+go\b/g, "touch and go"],
  [/\b(full|fall|fool|fuel|pull|foot|phil)\s*(stop|stopped|stops|stock|top|shop)\b/g, "full stop"],
  [/\b(stop|stopped)\s*(and|an|in|n)\s*(go|goes)\b/g, "stop and go"],
  [/\b(hold|holding|whole|holy)\s+(short|shirt|shore|sure|shorts|shot)\b/g, (m, a) => (/^hold$|^whole$|^holy$/.test(a) ? "hold short" : "holding short")],
  [/\b(write|rite|wright|ride)\s+(base|downwind|crosswind|traffic|closed|turn)\b/g, "right $2"],
  [/\b(lift|laughed|lef)\s+(base|downwind|crosswind|traffic|closed|turn)\b/g, "left $2"],
  [/\brun\s*way(s)?\b|\brunaway\b/g, "runway"],
  [/\btaxi\s+way\b/g, "taxiway"],
  [/\bmid\s*(field|feel|feeld|filled)\b/g, "midfield"],
  [/\b(squak|squalk|squock|squawks|skwak|squawked|squad|squaw)\s+(field|tower|ground|approach|departure|traffic|regional|atis)\b/g, "squawk $2"],
  [/\b(nina|ninah|nine her|niner's)\b/g, "niner"],
  [/\bthe auction\b/g, "the option"],
  [/\bclear to land\b/g, "cleared to land"],
  [/\bclear(ed)? for take off\b/g, "cleared for takeoff"],
  [/\bin bound\b/g, "inbound"],
  [/\bsky hawk\b/g, "skyhawk"],
  [/\bat this\b/g, "atis"],
];

const VOCAB = ["downwind", "crosswind", "upwind", "final", "runway", "taxiway", "traffic", "pattern", "midfield",
  "departure", "departing", "arrival", "inbound", "outbound", "holding", "short", "ready", "tower", "ground",
  "approach", "information", "remaining", "closed", "option", "touch", "clear", "cleared", "landing", "squawk",
  "field", "regional", "skyhawk", "cessna", "cherokee", "archer", "warrior", "november", "foxtrot", "charlie",
  "whiskey", "yankee", "uniform", "victor", "sierra", "quebec", "juliet", "hotel", "india", "oscar", "tango",
  "romeo", "bravo", "delta", "alpha", "thousand", "hundred", "entering", "turning", "overflying", "teardrop",
  "crossing", "extending", "number", "sequence", "altimeter", "contact", "frequency", "student", "pilot", "miles",
  "north", "south", "east", "west", "northeast", "northwest", "southeast", "southwest", "niner",
  // common radio words: listed so they are never "corrected" into something else
  "around", "going", "unable", "standby", "request", "requesting", "following", "follow", "extend", "looking",
  "sight", "wilco", "roger", "affirmative", "negative", "altitude", "descending", "climbing", "leaving", "report",
  "straight", "touchdown", "abeam", "numbers", "minutes", "please", "advise", "active", "taxiing", "takeoff",
  "zero", "three", "seven", "eight", "point", "decimal", "thirty", "twenty", "forty", "fifty", "sixty", "ninety", "eighteen"];

function editDistance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

const NEVER_FUZZ = new Set(["left", "right", "base", "final", "land", "stop", "go", "hold", "cross", "north", "south", "east", "west", "short"]);
function fuzzToken(w) {
  if (w.length < 5 || /^(?:un|non|cancel)/.test(w) || NEVER_FUZZ.has(w) || /\d/.test(w) || VOCAB.includes(w)) return w;
  let best = null, bestD = 9;
  for (const v of VOCAB) {
    if (NEVER_FUZZ.has(v)) continue;
    const d = editDistance(w, v);
    if (d < bestD) { bestD = d; best = v; }
  }
  const tol = w.length >= 8 ? 2 : 1;
  return best && bestD <= tol ? best : w;
}

// Match a reported position independently of the expected sector. Converting
// before keyword matching also prevents "north east" passing as just "north".
const compass = {n:"north",ne:"northeast",e:"east",se:"southeast",s:"south",sw:"southwest",w:"west",nw:"northwest"};
function normalizePosition(text) {
  return text.replace(/\b(north|south)[\s‐‑–-]+(east|west)\b/gi, "$1$2")
    .replace(/\b(north|south|northwest|northeast|southeast|southwest|west|east)[\s‐‑–-]+bound\b/gi,"$1bound")
    .replace(/(\d)(?=nm\b|mi(?:les?)?\b)/gi,"$1 ")
    .replace(/\b(?:nautical[\s-]+miles?|n\s*\.?\s*m\.?|mi\.?|miles?|myles)\b[\s,.-]+(?:(?:out |off )?(?:to the |to |due |directly )?)([ns]\s*\.?\s*[ew]|[nsew]|(?:north|south)?(?:east|west)|north|south)\b/gi,
      (_,dir)=>"miles "+(compass[dir.toLowerCase().replace(/[.\s]/g,"")] || dir.toLowerCase()));
}

export function repairTranscript(text) {
  let s = String(text || "").toLowerCase().replace(/[.,!?;:"()]/g, " ").replace(/-/g, " ").replace(/\s+/g, " ").trim();
  for (const [re, to] of MISHEARD) s = s.replace(re, to);
  s = s.split(" ").map(fuzzToken).join(" ");
  for (const [re, to] of MISHEARD) s = s.replace(re, to);
  return s;
}

export function detectIntent(text) {
  const t=repairTranscript(text).split(/\bcorrection\b/).at(-1);
  const options=[
    ["tng",/\btouch and go\b/], ["stopgo",/\bstop and go\b/],
    ["low",/\blow approach\b/], ["option",/\boption\b/],
    ["full",/\bfull stop\b|\b(inbound|for) landing\b|\bto land\b/],
  ].filter(([,re])=>re.test(t));
  return options.length>1?"conflict":options[0]?.[0] || null;
}

/**
 * Normalize raw spoken or tapped aviation transcript into lowercase clean text + digit/phonetic forms.
 */
export function normalizeAviationText(raw) {
  let s = String(raw || "").toLowerCase();
  // Remove commas inside numbers ("3,000" -> "3000") before stripping punctuation
  s = s.replace(/(\d),(\d{3})\b/g, "$1$2");
  s = s.replace(/(\d)\.(?=\d)/g, "$1 point ");
  s = s.replace(/[.,!?;:"'()]/g, " ");
  s = s.replace(/-/g, " ");
  s = repairTranscript(normalizePosition(s));

  s = s
    .replace(/\bnine\s*er\b/g, "niner")
    .replace(/\bfox\s+trot\b/g, "foxtrot")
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
    .replace(/\bsquawk\s+ground\b/g, "squawk ground")
    .replace(/\bsquawk\s+tower\b/g, "squawk tower")
    .replace(/\btake\s+off\b/g, "takeoff")
    .replace(/\b(\d+)\s*k\b/g, (_, n) => String(+n * 1000))
    .replace(/\s+/g, " ")
    .trim();

  const words = s.split(" ").filter(Boolean);

  // "To" and "for" may be digits inside a runway number, but never a
  // third digit ("runway three four to follow"). Keep this independent
  // of the assigned runway and leave explicit extra digits intact.
  const runwayLead = /^(?:runway|downwind|crosswind|base|final|cross|crossing|short)$/;
  const digit = w => WORD_TO_DIGIT[w] ?? w;
  const afterRunway = i => {
    const last = words[i-1], prev = words[i-2];
    if (runwayLead.test(prev)) {
      // Spoken tens can still take a ones digit, e.g. "thirty for".
      return /^\d{2}$/.test(last) || /^(?:1\d|[4-9])$/.test(COMPOUND_NUMS[last] ?? digit(last));
    }
    return runwayLead.test(words[i-3]) && /^(?:\d|20|30)$/.test(COMPOUND_NUMS[prev] ?? digit(prev))
      && /^\d$/.test(digit(last));
  };
  const isPreposition = (w,i) => {
    if (w !== "to" && w !== "for") return false;
    if (linksManeuver(words[i-1],words.slice(i+1,i+4).join(" "))) return true;
    if (w === "to" && /^(?:climb|climbing|descend|descending|up|down)$/.test(words[i-1])) return true;
    // With a one-digit runway, use the whole following phrase to tell
    // "one for right closed traffic" from the two-digit value "one four".
    const next = runwayLead.test(words[i-2]) && /^\d$/.test(words[i-1]) ? words.slice(i+1,i+6).join(" ") : words[i+1];
    return afterRunway(i) || startsRadioPhrase(w,next);
  };

  // Convert words to digit tokens
  let digitText = words
    .map((w,i) => {
      if (isPreposition(w,i)) return w;
      if (w === "point" || w === "decimal") return ".";
      if (WORD_TO_DIGIT[w] !== undefined) return WORD_TO_DIGIT[w];
      if (COMPOUND_NUMS[w] !== undefined) return COMPOUND_NUMS[w];
      return w;
    })
    .join(" ");

  // Handle spoken tens + ones ("20 7" -> "27", "30 5" -> "35", "8 30 1" -> "831")
  digitText = digitText
    .replace(/\b([2-9])0\s+([1-9])\b/g, "$1$2")
    .replace(/\b(\d)\s+thousand\s+(\d)\s+hundred\b/g, (_, t, h) => String(+t * 1000 + +h * 100))
    .replace(/\b(\d)\s+thousand\s+(\d{3})\b/g, (_, t, h) => String(+t * 1000 + +h))
    .replace(/\b(\d)\s+thousand\b/g, (_, t) => String(+t * 1000))
    .replace(/\b(\d{2})\s+hundred\b/g, (_, n) => String(+n * 100))
    .replace(/\b(\d)\s+hundred\b/g, (_, n) => String(+n * 100))
    .replace(/((?:\d\s*)+\d)\s+(?=\d+ miles\b)/g, "$1 | ")
    .replace(/(\d)\s+(?=\d)/g, "$1")
    .replace(/(\d)\s*\.\s*(\d)/g, "$1.$2")
    .replace(/\.\s+(\d)/g, ".$1");

  digitText = digitText.replace(/\b\d{1,2}\s*(?:left|right|l|r) correction (?:runway )?(\d{1,2}\s*(?:left|right|l|r))\b/g,"$1");

  // Compact phonetic + digit stream for tail matching ("8 3 1 f w" or "831 fw" -> "831fw")
  const compactTokens = words.map((w,i) => {
    if (isPreposition(w,i)) return w;
    if (WORD_TO_DIGIT[w] !== undefined) return WORD_TO_DIGIT[w];
    if (PHONETIC_TO_CHAR[w] !== undefined) return PHONETIC_TO_CHAR[w];
    if (COMPOUND_NUMS[w] !== undefined) return COMPOUND_NUMS[w];
    return w;
  });
  let compactFlat = compactTokens
    .join(" ")
    .replace(/\b([2-9])0\s+([1-9])\b/g, "$1$2");
  // Collapse adjacent short alphanumeric tokens
  for (let i = 0; i < 3; i++) {
    compactFlat = compactFlat.replace(/\b([a-z0-9]{1,3})\s+(?=[a-z0-9]{1,2}\b)/g, "$1");
  }

  return { raw: String(raw || ""), text: s, digitText, compactFlat, words };
}

function matchesCallsign(norm, callsign, allowAbbrev = true) {
  // Match whole registration tokens. A wrong full ID must never count as a valid suffix.
  const parts = norm.words.map(w => PHONETIC_TO_CHAR[w] || WORD_TO_DIGIT[w] || COMPOUND_NUMS[w] || w);
  const ids = [];
  for (let i=0; i<parts.length; i++) {
    if (!/^n?\d+[a-z]{0,2}$/.test(parts[i])) continue;
    let id = parts[i].replace(/^n/,"");
    while (i+1<parts.length) {
      if (norm.words[i+2]==="miles") break;
      // A digit or phonetic letter continues a registration ("one seven
      // to Sierra Papa"). A following request ends it ("575 for taxi").
      if (["for","to"].includes(norm.words[i+1]) && (startsRadioPhrase(norm.words[i+1],norm.words[i+2]) ||
          !/^(?:\d+[a-z]{0,2}|[a-z]{1,2})$/.test(parts[i+2]))) break;
      const next = parts[i+1];
      if (/^\d+[a-z]{0,2}$/.test(next) && !/[a-z]$/.test(id) ||
          /^[a-z]$/.test(next) && !/[a-z]{2}$/.test(id) && norm.words[i+1]!=="a" ||
          /^[a-z]{2}$/.test(next) && next===callsign.bodyLower.slice(-2)) id+=parts[++i];
      else break;
    }
    ids.push(id);
  }
  if (ids.includes(callsign.bodyLower)) return {ok:true};
  if (ids.includes(callsign.shortLower)) return {ok:allowAbbrev,earlyAbbrev:!allowAbbrev};
  return {ok:false};
}

function runwayInstruction(norm, action, runway) {
  const match = norm.digitText.match(action);
  if (!match) return false;
  const value = norm.digitText.slice(match.index+match[0].length).trim()
    .match(/^(?:of )?(?:the )?(?:runway )?(\d{1,2})(?:\s*(left|right|center|l|r|c))?\b/);
  return !!value && String(+value[1])+(value[2]?.[0] || "") === runway.toLowerCase();
}

function matchesRunway(norm, rwy) {
  const r = String(rwy).toLowerCase().trim();
  const m = r.match(/^0?(\d{1,2})([lrc])?$/);
  if (!m) return norm.digitText.includes(r) || norm.text.includes(r);
  const num = m[1];
  const padded = num.padStart(2, "0");
  const side = m[2]; // "l" | "r" | "c" | undefined
  if (!side) {
    const patterns = [new RegExp(`\\b${padded}\\b`), new RegExp(`\\b${num}\\b`)];
    return patterns.some((re) => re.test(norm.digitText) || re.test(norm.text));
  }
  const sideWord = side === "l" ? "left" : side === "r" ? "right" : "center";
  const patterns = [
    new RegExp(`\\b0?${num}\\s*${side}\\b`),
    new RegExp(`\\b0?${num}\\s+${sideWord}\\b`),
  ];
  return patterns.some((re) => re.test(norm.digitText) || re.test(norm.text));
}

// Recognizers can omit "thousand". Offer the standard wording without
// inferring what the pilot actually pronounced or deducting points.
function shortenedHundreds(words,feet) {
  const count=feet/100;
  if(!Number.isInteger(count) || count<10 || count>99)return false;
  const value=w=>WORD_TO_DIGIT[w] ?? COMPOUND_NUMS[w] ?? w;
  return words.some((word,i)=>{
    if(word!=="hundred")return false;
    const first=value(words[i-2]),last=value(words[i-1]);
    return last===String(count) || (first===String(Math.floor(count/10)) && last===String(count%10)) ||
      (first===String(count-count%10) && last===String(count%10));
  });
}

function matchesAltitude(norm, altFt) {
  const target = Number(altFt);
  if (!Number.isFinite(target)) return true;
  // Direct numeric match after spoken-number normalization ("3000", "3500", "2500")
  if (new RegExp(`\\b${target}\\b`).test(norm.digitText)) return true;
  // Also accept "3.5 thousand" or "3 point 5" for 3500
  if (target % 500 === 0 && target >= 1000) {
    const kVal = (target / 1000).toString();
    if (new RegExp(`\\b${kVal.replace(".", "\\.")}\\s*(thousand|k|feet|ft)?\\b`).test(norm.digitText) && target % 1000 !== 0) {
      return true;
    }
  }
  return false;
}

function matchesFreq(norm, freq) {
  const [whole, fraction] = String(freq).split(".");
  const tokens = norm.digitText.split(" ");
  const forms = [whole+"."+fraction,whole+fraction,whole.slice(1)+"."+fraction,whole.slice(1)+fraction];
  if (whole==="121") forms.push("."+fraction);
  const found = tokens.find(token => forms.includes(token) || (token.includes(".") && forms.includes(token.replace(/0+$/,""))));
  return {ok:!!found,usedSlang:!!found && !found.startsWith(whole)};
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

// A clipped "Papa" often comes back as "Pop". Require registration digits
// and at most one preceding letter. Never infer a letter from the answer key
// or rewrite standalone words in ATIS and taxi instructions.
function repairClippedPapa(text) {
  return text.replace(/\b([a-z]*?)(?:pop|popp|pap)\b/gi, (word, joined, offset) => {
    if (joined && !PHONETIC_TO_CHAR[joined.toLowerCase()]) return word;
    const before = text.slice(0, offset).toLowerCase().match(/[a-z0-9]+/g) || [];
    let last = before.pop();
    const separate = !joined && (PHONETIC_TO_CHAR[last] || /^[a-z]$/.test(last));
    if (separate) last = before.pop();
    const digit = w => WORD_TO_DIGIT[w] || COMPOUND_NUMS[w] || w;
    if ((last === "to" || last === "for") && !/^\d+$/.test(digit(before.at(-1)))) return word;
    const pattern = joined || separate ? /^n?\d+$/ : /^n?\d+[a-z]?$/;
    if (!pattern.test(digit(last))) return word;
    return joined ? joined + " Papa" : "Papa";
  });
}

export function interpretTransmission(text,spec,ctx) {
  text = normalizePosition(text);
  if(!ctx.voice)return text;
  if(spec.callsign !== false) text=repairClippedPapa(text);
  if(ctx.airport?.id==="KSQF" && spec.ctafClosing)text=matchFieldName(text);
  return matchRadioPhrases(text,ctx);
}

/**
 * Evaluate a pilot transmission (from voice, typed text, or Tap-to-Build) against step expectations.
 * Returns { passed, perfect, needsReadback, checklist, missingCritical, missingStandard, polishTips, summary, score }.
 */
export function evaluateTransmission(rawText, spec, ctx) {
  const norm = normalizeAviationText(interpretTransmission(rawText,spec,ctx));
  const { callsign, weather, airport, abbrevAllowed } = ctx;

  if (!spec.requestRepeat && /\bsay again\b|\brepeat\b/.test(norm.text) && norm.words.length <= 8) {
    return {
      passed: false,
      perfect: false,
      sayAgain: true,
      needsReadback: false,
      checklist: [],
      missingCritical: [],
      missingStandard: [],
      polishTips: ["Good habit — never guess an ATC instruction. Asking 'say again' is always the safe move."],
      summary: "Requested ATC to say again.",
      score: null,
    };
  }

  const checklist = [];
  const missingCritical = [];
  const missingStandard = [];
  const polishTips = [];
  const positiveNotes = [];
  let totalWeight = 0;
  let earnedWeight = 0;

  // Offer one correction at a time. Keep coaching independent of grading.
  let retryHint = "", standardHint = "";
  const checkItem = (ok, label, critical = false, hint = "") => {
    const w = critical ? 2 : 1;
    totalWeight += w;
    checklist.push({ label, ok, critical });
    if (ok) {
      earnedWeight += w;
    } else if (critical) {
      missingCritical.push(label);
      retryHint ||= hint;
    } else {
      missingStandard.push(label);
      standardHint ||= hint;
    }
  };

  // Keyword check with word boundaries, strict left/right on pattern legs, and spoken intentions.
  let heardIntent = null;
  const hasPhrase = (p) => {
    const re = new RegExp(`\\b${p.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
    return re.test(norm.text) || re.test(norm.digitText);
  };
  const scoreKeyword = (kw) => {
    if (kw.intent) {
      heardIntent = detectIntent(norm.text);
      if (kw.optional && !heardIntent) return;
      if (heardIntent==="conflict" || heardIntent==="option" || (airport?.type==="towered" && ["low","stopgo"].includes(heardIntent))) {
        checkItem(false,"Clarify your intentions for this exercise (full stop or touch and go)",true);
        return;
      }
      checkItem(Boolean(heardIntent), kw.label, Boolean(kw.critical),
        "Include what you plan to do after touchdown. Choose full stop or touch and go.");
      return;
    }
    // An omitted intention is a coaching item. An explicit opposite
    // intention must not earn credit via the words "in the pattern".
    if (kw.stayingInPattern && /\b(?:(?:not|never|negative) (?:(?:remain(?:ing)?|stay(?:ing)?) )?(?:in the (?:traffic )?pattern|closed traffic)|(?:leaving|departing|exiting) (?:the )?(?:traffic )?pattern)\b/.test(norm.text)) {
      checkItem(false,kw.label,true,"You’re flying another lap. Tell traffic you’re staying in the pattern.");
      return;
    }
    const side = (kw.label.match(/^(?:midfield |entering )?(left|right) (base|downwind|crosswind|closed)/i) || []).slice(1).map((x) => x.toLowerCase());
    const position=kw.any.find(p=>/^\d+ miles (?:north|south|east|west)/i.test(p));
    if (position) {
      const [distance,,bearing]=position.toLowerCase().split(" ");
      const reports=[...norm.digitText.matchAll(/\b(\d+) (?:miles )?((?:north|south)?(?:east|west)|north|south)\b/g)];
      const ok=reports.length>0 && reports.every(m=>m[1]===distance && m[2]===bearing);
      checkItem(ok,kw.label,Boolean(kw.critical),`Give your distance and direction together. Your position is ${position} of the field.`);
      if (!ok) polishTips.push(reports.length
        ? "Check the position. I heard "+reports.map(m=>m[1]+" miles "+m[2]).join(" and ")+"."
        : "Give your distance and direction from the airport together.");
      return;
    }
    let phrases = kw.any;
    if (side.length) {
      // A pattern leg with a side: the side word is required ("right base", not just "base").
      phrases = kw.any.filter((p) => /\b(left|right)\b/i.test(p));
      if (!phrases.length) phrases = [`${side[0]} ${side[1]}`];
      const other = side[0] === "left" ? "right" : "left";
      if (new RegExp(`\\b(?:not|no|never|unable to (?:join|enter)) (?:the )?${side[0]} ${side[1]}\\b`).test(norm.text))phrases=[];
      if (hasPhrase(`${other} ${side[1]}`)) {
        phrases = [];
        polishTips.push(`You said "${other} ${side[1]}", but this pattern is ${side[0]} traffic. Saying the wrong side can send other pilots looking in the wrong place (AC 90-66C).`);
      }
    }
    let hint = kw.hint;
    if (!hint && side.length) {
      const leg = side[1]==="closed" ? "closed traffic" : side[1];
      hint = `Include the direction when you say “${side[0]} ${leg}”.`;
    }
    checkItem(phrases.some(hasPhrase), kw.label, Boolean(kw.critical), hint);
  };

  // Evaluate in natural AIM 4-2-3 / 4-1-9 spoken order:
  // 1. Who you're calling -> 2. Who you are -> 3. Where you are (Position, Altitude, ATIS)
  // -> 4. What you want / Readback (Intentions/Clearance, Runway, Taxiways, Hold/Cross, Freq)
  // -> 5. CTAF Closing airport name

  // A time-critical CTAF alert can be brief. Omitted context earns one
  // coaching note. Explicit conflicts and tower instructions stay strict.
  const brief = spec.ctafGoAround && spec.ctafClosing && airport?.type==="nontowered" && hasPhrase("go around");
  let coachAirport=false, coachRunway=false;
  if (brief) {
    const otherStation=norm.text.replaceAll(airport.shortName.toLowerCase(),"")
      .replace(/\b(?:left|right)(?: closed)? traffic\b/g,"");
    if (/\b(?:tower|regional|municipal|field|airport)\b|^[a-z]+ traffic\b/.test(otherStation)) {
      checkItem(false,"Check the airport name",true);
    }
    if (/\b(?:(?:not|never|no|negative|unable|cancel|dont|don t|won t|wont) (?:to )?go around|landing|continuing to land|full stop|touch and go)\b/.test(norm.text)) {
      checkItem(false,"Confirm the go-around",true);
    }
  }

  // 1. Facility / Airport name
  if (spec.facility) {
    const opts = [].concat(spec.facility).map((x) => x.toLowerCase());
    const towered=airport?.type==="towered";
    // Match the addressed station, not a later request like "ready for departure".
    const ok = spec.ctafClosing && airport
      ? norm.text.startsWith(airport.shortName.toLowerCase()+" traffic ")
      : towered ? opts.some(o=>norm.text.startsWith(o+" "))
      : opts.some(o => norm.text.includes(o));
    if (brief && !ok) coachAirport=true;
    else {
      const station=towered && Object.values(airport.freqs || {}).find(f=>f.label?.toLowerCase()===opts[0]);
      checkItem(ok, spec.facilityLabel || station?.label || `Facility (${opts[0]})`, towered || Boolean(spec.facilityCritical),
        spec.ctafClosing && airport ? `Start with “${airport.shortName} traffic” so pilots know which airport you mean.` :
          `Address ${station?.label || opts[0]} before giving your callsign.`);
      if (!ok && station && airport.id==="KSQR" && /^squawk field (?:tower|ground|approach|departure|traffic)\b/.test(norm.text)) {
        polishTips.push(`Squawk Field is non-towered. You’re at Squawk Regional. Start with “${station.label}”.`);
      }
    }
  }

  // 2. Callsign — always required
  if (spec.callsign !== false) {
    const cs = matchesCallsign(norm, callsign, spec.allowAbbrev ?? abbrevAllowed);
    const hasCs = cs.ok || Boolean(cs.earlyAbbrev);
    checkItem(hasCs, `Callsign (${callsign.displayFull})`, true,
      `Identify your aircraft using your full callsign, “${callsign.fullSpoken}”.`);
    if (cs.earlyAbbrev) {
      polishTips.push(
        `AIM 4-2-4: Use your full callsign (${callsign.fullSpoken}) on initial contact — only abbreviate after ATC abbreviates it first.`
      );
    }
  }

  // Split keywords into Position/Leg (before Runway), General Intentions, and Post-Runway Intentions (Full stop / Touch and go)
  const posKws = [];
  const otherKws = [];
  const afterRwyKws = [];
  for (const kw of spec.keywords || []) {
    if (/^(position|location|midfield|overflying|left downwind|right downwind|left base|right base|left crosswind|right crosswind|final|short final|holding short)/i.test(kw.label)) {
      posKws.push(kw);
    } else if (kw.afterRunway || /^(full stop|touch and go|remaining in)/i.test(kw.label)) {
      afterRwyKws.push(kw);
    } else {
      otherKws.push(kw);
    }
  }

  // 3a. Position / Location
  for (const kw of posKws) {
    scoreKeyword(kw);
  }

  // 3b. Altitude (right after position, matching "10 miles south at 3,000")
  if (spec.altitude) {
    const ok = matchesAltitude(norm, spec.altitude);
    if(ok && shortenedHundreds(norm.words,spec.altitude)){
      positiveNotes.push("For "+Number(spec.altitude).toLocaleString("en-US")+" ft, say “"+altitudeWords(spec.altitude)+"” (AIM 4-2-9).");
    }
    checkItem(ok, `Altitude (${Number(spec.altitude).toLocaleString()} ft)`, true,
      `Include the altitude in feet. For this call, use ${Number(spec.altitude).toLocaleString("en-US")} feet.`);
  }

  // 3c. ATIS letter
  if (spec.atis) {
    const letter = weather.atisCode.toLowerCase();
    const word = weather.atisWord.toLowerCase();
    // ATIS must be connected to a weather cue. A tail ending in Mike
    // or a taxi clearance via Bravo is not evidence of receiving ATIS.
    const reports=[...norm.text.matchAll(/\b(?:information|info|atis|with|have)\s+(?:the )?(?:information |info |atis )?([a-z]+)\b/g)];
    const hasLetter=reports.some(m=>m[1]===word || m[1]===letter);
    checkItem(hasLetter, `ATIS Information ${weather.atisWord}`, true,
      `Include “with information ${weather.atisWord}” to confirm which ATIS you heard.`);
    if (!hasLetter && /\bwith the numbers\b|\bgot the numbers\b/.test(norm.text)) {
      polishTips.push(
        `Avoid saying "with the numbers" — state the actual ATIS letter ("Information ${weather.atisWord}") so ATC knows you heard the current broadcast.`
      );
    }
  }

  // 4a. Intentions / Clearances / Traffic status
  for (const kw of otherKws) {
    scoreKeyword(kw);
  }

  // Drawing a target doesn't mean the pilot has identified it.
  let contact;
  if (spec.trafficReport) {
    const text=norm.text.replace(/\bin (?:site|cite)\b|\binsight\b/g,"in sight");
    const negative=/\b(?:negative contact|no contact|looking|searching|not in sight|no traffic in sight|don t have (?:the )?traffic|do not have (?:the )?traffic)\b/g;
    const rest=text.replace(negative," ");
    const searching=rest!==text || /\bnegative\b/.test(text);
    const seen=/\b(?:in sight|have (?:the )?traffic)\b/.test(rest);
    if (seen!==searching) contact=seen?"sighted":"searching";
    const unseen=spec.trafficReport==="unseen";
    const valid=unseen?contact==="searching":!!contact;
    checkItem(valid,"Traffic status",true);
    if(!valid) polishTips.push(unseen
      ? "In this exercise the reported aircraft is out of view. Report negative contact."
      : "Give one report. Say “traffic in sight” only if you visually identify the aircraft. Otherwise say “negative contact”.");
  }
  // 4b. Runway assignment / readback
  if (spec.runway) {
    const assigned = spec.holdShort ? norm.digitText.replace(/\bhold(?:ing)? short (?:of )?(?:the )?(?:runway )?\d+(?:\s*(?:left|right|center|l|r|c))?\b/g,"") : norm.digitText;
    // Exclude positions, traffic sequence and registrations from runway calls.
    const runwayText = assigned.replace(/\b\d+ (?:miles?|nm)\b/g,"")
      .replace(/\brunway number\b/g,"runway").replace(/\bnumber \d+\b/g,"")
      .replace(/\b(?:skyhawk|cessna|archer|piper|november|cherokee|bonanza) \d+[a-z]{0,2}\b/g,"");
    // On a single strip, “runway three zero, right closed traffic” describes a turn.
    const numbered=/[lrc]$/i.test(spec.runway)?assigned:
      assigned.replace(/\b(?:left|right) (?:closed traffic|traffic|pattern|turn|crosswind|downwind|base)\b/g,"");
    const runwayReports = brief ? numbered.replace(/\bgo around (?:on |over )?(?=\d{1,2}\b)/g,"runway ") : numbered;
    const ambiguous=/\b\d{1,2}\s*(?:left|right|center|l|r|c)\s+(?:left|right|center|l|r|c)\b(?!\s+(?:closed|traffic|turn|pattern|downwind|crosswind|base)\b)/.test(runwayReports);
    const ok = !ambiguous && matchesRunway({digitText:runwayText,text:runwayText}, spec.runway)
      && ![...runwayReports.matchAll(/\brunway (\d{1,2})\s*(left|right|center|l|r|c)?\b/g)]
        .some(m=>String(+m[1])+(m[2]?.[0]||"")!==spec.runway.toLowerCase());
    const omitted = brief && !/\brunway\b|\b(?:go around|on|over) \d+\b|\b\d{1,2}[lrc]?\b/.test(runwayText);
    if (omitted) coachRunway=true;
    else checkItem(ok, `Runway ${spec.runway}`, Boolean(spec.runwayCritical),
      `Say “runway ${speakRunway(spec.runway)}”${/[LRC]$/i.test(spec.runway) ? " including the side" : ""}.`);
  }

  // Dictation can output "one one", "11" or "eleven" for identical audio.
  // Score the runway value and side. Only coach spelling in text input.
  if (!ctx.voice) for (const rwy of new Set([spec.runway,spec.holdShort,spec.crossRunway,spec.destination].filter(Boolean))) {
    const digits = String(rwy).match(/^\d{2}/)?.[0];
    if (!digits) continue;
    const tens=Object.keys(COMPOUND_NUMS).find(k=>COMPOUND_NUMS[k]===(+digits<20?digits:digits[0]+"0"));
    const grouped=+digits>=20 && digits[1]!=="0" ? tens+" "+speakRunway(digits[1]) : tens;
    const tip = 'Say each digit separately in “runway '+speakRunway(rwy)+'”.';
    const side = {L:" left",R:" right",C:" center"}[String(rwy).at(-1)] || "";
    if (grouped && new RegExp("\\b(?:runway|taking|departing|base|downwind|final|cross|hold short) "+grouped+side+"\\b").test(norm.text)) {
      polishTips.push('The transcript shows “'+grouped+'.” '+tip);
    } else if (new RegExp("\\b"+digits+(side ? "(?: ?"+side.trim()+"| ?"+side[1]+")" : "")+"\\b").test(norm.text)) {
      positiveNotes.push(tip);
    }
  }

  // 4b-ii. Post-Runway Intentions (Full stop / Touch and go / Remaining in pattern)
  for (const kw of afterRwyKws) {
    scoreKeyword(kw);
  }

  // 4c. Taxiway(s)
  if (spec.taxiways && spec.taxiways.length) {
    const routeHint=`Listen for ${spec.taxiways.map(t=>PHONETIC[t]).join(", ")}. Repeat the taxi route in the order given.`;
    const via = norm.text.match(/\bvia\s+(.+)/);
    if (via && spec.taxiCritical) {
      const route=[];
      for (const token of via[1].split(" ")) {
        if (["taxiway","taxiways","and","then"].includes(token)) continue;
        if (token==="november" && route.length>=spec.taxiways.length) break;
        const code=PHONETIC_TO_CHAR[token] || (/^[a-z]$/.test(token)?token:null);
        if (!code) break;
        route.push(code);
      }
      checkItem(route.join("")===spec.taxiways.join("").toLowerCase(),"Taxi via "+spec.taxiways.join(" → "),true,routeHint);
    } else {
      if(spec.taxiways.length>1) {
        const words=spec.taxiways.map(t=>PHONETIC[t].toLowerCase());
        checkItem(norm.text.includes(words.join(" ")),"Taxi route in order ("+spec.taxiways.join(" → ")+")",true,routeHint);
      }
      for (const tw of spec.taxiways) {
        const beforeId=norm.text.split(/\b(?:skyhawk|cessna|archer|cherokee|warrior|november)\b/)[0];
        const route=spec.taxiCritical && beforeId.trim()?beforeId:norm.text;
        checkItem(matchesTaxiway({text:route},tw),"Taxiway "+(PHONETIC[tw] || tw),Boolean(spec.taxiCritical),routeHint);
      }
    }
  }

  // 4d. Mandatory Hold Short readback (AIM 4-4-7)
  if (spec.holdShort) {
    const hasHold = /\bhold\s+short\b|\bholding\s+short\b/.test(norm.text);
    const hasRwy = runwayInstruction(norm, /\bhold(?:ing)? short\b/,spec.holdShort)
      && !/\bcross(?:ing)?\b/.test(norm.text);
    checkItem(hasHold && hasRwy, `Hold short Runway ${spec.holdShort}`, true,
      `Pair “hold short” with the runway where you’ll stop, runway ${speakRunway(spec.holdShort)}.`);
  }

  // 4e. Runway crossing readback
  if (spec.crossRunway) {
    const hasCross = /\bcross\b|\bcrossing\b/.test(norm.text);
    const hasRwy = runwayInstruction(norm, /\bcross(?:ing)?\b/,spec.crossRunway)
      && !/\bhold(?:ing)? short\b/.test(norm.text);
    checkItem(hasCross && hasRwy, `Cross Runway ${spec.crossRunway}`, true,
      `Read back “cross” with the runway you were authorized to cross, runway ${speakRunway(spec.crossRunway)}.`);
  }

  if (spec.crossAt) {
    const spot=PHONETIC[spec.crossAt].toLowerCase();
    checkItem(hasPhrase("at "+spot) || hasPhrase("at "+spec.crossAt),"Cross at "+PHONETIC[spec.crossAt],true);
  }
  if (spec.destination) {
    const continuation=normalizeAviationText(norm.text.replace(/\bto (?=(?:runway )?(?:\d|one|two|three|four|five|six|seven|eight|nine))/g,"to runway ")).digitText.split(/\b(?:cross|crossing)\b/).at(-1).replace(/^\s*(?:runway )?\d+\s*(?:left|right|l|r)?/,"");
    checkItem(matchesRunway({digitText:continuation,text:continuation},spec.destination),"Continue to "+spec.destination,true);
  }
  const landingConflict=hasPhrase("cleared to land") &&
    /\b(?:go around|going around|cleared for takeoff|line up and wait|hold short|cleared for the option)\b/.test(norm.text);
  const instructions=brief ? norm.text.replace(/\bunable to land\b/g,"") : norm.text;
  if (landingConflict || ((spec.holdShort || spec.crossRunway || spec.taxiCritical || spec.runwayCritical) &&
      /\b(?:do not|don t|dont|not cleared|not clear|uncleared|cancel(?:ed|led)?|unable|negative clearance|negative cleared|no clearance|no cleared|never cleared)\b/.test(instructions))) {
    checkItem(false,"Clarify conflicting instructions",true);
  }
  if(spec.forbid?.some(hasPhrase) || (spec.holdShort && /\b(?:cleared for takeoff|line up and wait|taking runway|cross(?:ing)? runway)\b/.test(norm.text) && !spec.crossRunway)) {
    checkItem(false,"Conflicting instruction",true);
  }
  if(spec.heading) {
    const headings=[...norm.digitText.matchAll(/(?:^|\bheading |\bfly )(\d{3})\b/g)];
    checkItem(headings.some(m=>m[1]===spec.heading),"Heading "+spec.heading,true,
      `Give all three digits of the assigned heading, ${spec.heading}.`);
  }
  // 4f. Frequency readback
  if (spec.freq) {
    const fr = matchesFreq(norm, spec.freq);
    const conflicting=Object.entries(airport?.freqs || {}).some(([role,f])=>
      f.freq!==spec.freq && (new RegExp("\\b"+role+" (?=\\d|point)").test(norm.digitText) || norm.digitText.split(" ").includes(f.freq)));
    checkItem(fr.ok && !conflicting, `Frequency ${spec.freq}`, true,
      `Repeat the assigned frequency, ${spec.freq}, before switching stations.`);
    if (fr.ok && fr.usedSlang) {
      positiveNotes.push(`Nice real-world shorthand — ATC knows "${spec.freq}" from that call.`);
    }
  }

  // 5. CTAF closing airport name (AIM 4-1-9) — SCORED checklist item so forgetting it drops below 100%!
  if (spec.ctafClosing && airport) {
    const short = airport.shortName.toLowerCase();
    const endsWithApt =
      norm.text.endsWith(short) ||
      norm.text.endsWith(`${short} traffic`) ||
      norm.text.endsWith(`${short} executive`);
    const hasClosing = endsWithApt;
    const ctafFreq = airport.freqs?.ctaf?.freq || "122.8";
    if (brief && !hasClosing) coachAirport=true;
    else checkItem(hasClosing, `Closing (${airport.shortName})`, false,
      `Finish with “${airport.shortName}” so listeners know which airport you mean.`);
    if (coachAirport || coachRunway) {
      polishTips.push(coachAirport
        ? `When able, name ${airport.shortName} at the start and end${coachRunway?" and include Runway "+spec.runway:""}. Nearby airports can share this frequency.`
        : `When able, include Runway ${spec.runway} so other pilots know where to look.`);
    } else if (!hasClosing && ctx.voice && /\b(?:squat|squawk|scott|rock) traffic$/.test(norm.text)) {
      polishTips.push("I couldn’t confirm the closing airport name. If you said "+airport.shortName+", edit the transcript to correct it.");
    } else if (!hasClosing) {
      polishTips.push(
        `AIM 4-1-9: End CTAF calls with "${airport.shortName}" too — nearby airports often share ${ctafFreq} MHz.`
      );
    }
  }

  // Phraseology coaching
  if (/\bready for takeoff\b/.test(norm.text)) {
    polishTips.push(
      `Practice saying “ready for departure” to distinguish your request from a takeoff clearance.`
    );
  }
  if (/\bwith you\b/.test(norm.text) && !/\b(?:stay|staying|remain|remaining) with you\b/.test(norm.text)) {
    polishTips.push(
      `Trim filler: skip "with you" — ATC knows you're talking to them when you call their facility name.`
    );
  }
  if (/\broger\s+wilco\b/.test(norm.text)) {
    polishTips.push(
      `"Wilco" already means "received and will comply" — no need to say "Roger" before it.`
    );
  }
  if (/\bover\b$/.test(norm.text)) {
    polishTips.push(
      `Skip "over" on VHF aviation radio — unkeying the mic tells everyone you're done talking.`
    );
  }
  if (/\bstudent pilot\b/.test(norm.text)) {
    positiveNotes.push(
      `Smart move (AIM 4-2-4): saying "student pilot" tells controllers to slow down and give extra clarity.`
    );
  }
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

  let score = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 100;
  // Any phraseology blemish (polishTips) prevents a 100% score!
  if (polishTips.length > 0) {
    score = Math.max(0, Math.min(score, 100 - polishTips.length * 8));
  }
  const needsReadback = missingCritical.length > 0;
  // Strict evaluation: every critical item MUST be present, and 100% requires ZERO omissions & ZERO phraseology blemishes!
  const passed = !needsReadback && missingStandard.length <= 1;
  const perfect = passed && missingStandard.length === 0 && polishTips.length === 0;
  if (!perfect && score >= 100) score = 92;

  let summary = "All expected details received.";
  if (needsReadback) {
    summary = `Missing required item${missingCritical.length > 1 ? "s" : ""}: ${missingCritical.join(", ")}.`;
  } else if (!passed) {
    summary = `Include ${missingStandard.join(", ")}.`;
  } else if (missingStandard.length > 0) {
    summary = `Close, but you missed: ${missingStandard.join(", ")}.`;
  } else if (coachAirport || coachRunway) {
    summary = "You announced the go-around and identified yourself.";
  } else if (polishTips.length > 0) {
    summary = `Your message was clear. See the coaching note below.`;
  }

  return {
    passed,
    perfect,
    needsReadback,
    retryHint: passed ? "" : retryHint || standardHint,
    checklist,
    missingCritical,
    missingStandard,
    polishTips: [...polishTips, ...positiveNotes],
    summary,
    score,
    intent: heardIntent,
    contact,
    heard: norm.text,
  };
}

/**
 * Browser speech recognition wrapper (Chrome/Edge/Android: SpeechRecognition; Safari/iOS: webkitSpeechRecognition).
 * Reports `denied` when the mic permission is refused so the app can fall back to Build/Type.
 * onEnd(text) always receives the best transcript we have (final results, else the last interim text),
 * because iOS often delivers the final result only after stop().
 */
export function createSpeechRecognizer() {
  const SR = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
  if (!SR) {
    return { supported: false, denied: false, start: () => {}, stop: () => {}, isListening: () => false };
  }
  const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  let rec = null;
  let active = false;
  let hintsSupported=true;
  let stopping=false;
  const api = {
    supported: true,
    denied: false,
    isListening: () => active,
    start({ onInterim, onFinal, onError, onEnd, hints=[] } = {}) {
      stopping=false;
      if (active && rec) {
        try { rec.abort(); } catch (e) {}
      }
      rec = new SR();
      rec.lang = "en-US";
      // iOS Safari's continuous mode is unreliable; a single utterance per press works best there.
      rec.continuous = !isIOS;
      rec.interimResults = true;
      rec.maxAlternatives = 5;
      // Some browsers expose phrases but the selected speech service rejects
      // them. Keep ordinary dictation available in either case.
      let biased=false;
      if(hintsSupported && hints.length && "phrases" in rec && window.SpeechRecognitionPhrase){
        try {
          rec.phrases=hints.map(p=>new window.SpeechRecognitionPhrase(p,1.5));
          biased=true;
        } catch { hintsSupported=false; }
      }
      const session = rec;
      let alternatives = [];
      active = true;

      let finalTranscript = "";
      let lastInterim = "";
      let ended = false;

      rec.onresult = (event) => {
        if (session !== rec) return;
        let interim = "";
        finalTranscript = "";
        // Keep up to four other readings as local evidence for weak sounds.
        // Never choose the transcript with the highest exercise score.
        alternatives = [1,2,3,4].map(n => Array.from(event.results,r=>(r[n] || r[0]).transcript.trim()).join(" "));
        for (let i = 0; i < event.results.length; i++) {
          const t = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalTranscript += (finalTranscript ? " " : "") + t.trim();
          } else {
            interim += t;
          }
        }
        lastInterim = (finalTranscript + (interim ? " " + interim : "")).trim();
        if (onInterim) onInterim(lastInterim);
      };

      const retryUnbiased=()=>{
        hintsSupported=false;
        active=false;
        rec=null;
        api.start({onInterim,onFinal,onError,onEnd});
      };
      rec.onerror = (event) => {
        if(session!==rec)return;
        const err = event.error || "speech-error";
        if(err==="phrases-not-supported" && biased && !stopping && !lastInterim)return retryUnbiased();
        if (err === "not-allowed" || err === "service-not-allowed") api.denied = true;
        if (err === "aborted" || err === "no-speech") return;
        if (onError) onError(err);
      };

      rec.onend = () => {
        if (session !== rec) return;
        active = false;
        if (ended) return;
        ended = true;
        const best = (lastInterim || finalTranscript).trim();
        if (onFinal && best) onFinal(best);
        if (onEnd) onEnd(best, [...new Set(alternatives)].filter(t=>t && t!==best));
      };

      try {
        rec.start();
      } catch (e) {
        if(biased && e.name==="NotSupportedError")return retryUnbiased();
        active = false;
        if (onError) onError("start-failed");
      }
    },
    stop() {
      stopping=true;
      if (rec && active) {
        try { rec.stop(); } catch (e) {}
      }
    },
  };
  return api;
}
