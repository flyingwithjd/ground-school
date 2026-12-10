// Memory drills: Learn is a clean list (each item plus why). Practice is tap-the-items-in-order, with feedback.
// Letter sets show the actual acronym; numbered or named lists do not pretend to be a mnemonic. HTML only; every set is cited.
import { frame, chips } from "./base.js?v=828dc059ff";
import { h, esc, shuffle } from "../core/util.js?v=828dc059ff";
export const SETS = {
  handprop: { list: true, name: "Hand propping", what: "Steps and safeguards, in order", src: "AFH 2", items: [
    ["1", "Assume the ignition is on", "A faulty magneto switch can read OFF and still let the engine fire."],
    ["2", "Two trained people", "One pulls the prop and gives the calls; one who knows the controls sits in the seat and holds the brakes."],
    ["3", "Firm footing, brakes set", "Gravel, wet grass, oil, ice or snow can make you slip into the blades. Move the airplane if the ground is poor."],
    ["4", "Agree on the calls", "\u201cFuel on, switch off, throttle closed, brakes set,\u201d then \u201cBrakes and contact.\u201d CONTACT and SWITCH OFF can't be mixed up in wind or noise."],
    ["5", "Blade just above horizontal", "Stand a little less than an arm's length away, facing the blade, so you never lean in off balance."],
    ["6", "Push down with the palms, step back", "Fingers wrapped around the blade can pull you in if the engine kicks back."],
    ["7", "Failed start: switch OFF first", "Don't move the prop for another try until the magnetos are confirmed off."],
    ["8", "Chocks from behind only", "A spinning prop is nearly invisible. Throttle to idle, and reach chocks only from behind the prop."]] },
  atomato: { name: "ATOMATOFLAMES", what: "Day VFR equipment", src: "14 CFR 91.205(b)", items: [
    ["A", "Airspeed indicator", "Stall and limit speeds are all indicated airspeeds."], ["T", "Tachometer for each engine", "Power settings and engine limits."],
    ["O", "Oil pressure gauge (pressure systems)", "First warning of an engine about to fail."], ["M", "Manifold pressure gauge (altitude engines)", "Not on a C172S: its engine isn't an altitude engine."],
    ["A", "Altimeter", "Terrain, traffic and airspace separation."], ["T", "Temperature gauge (liquid-cooled engines)", "Not applicable to the air-cooled C172S."],
    ["O", "Oil temperature gauge (air-cooled engines)", "Overheating shows here."], ["F", "Fuel gauge for each tank", "Know what's in each tank."],
    ["L", "Landing gear position indicator (retractable gear)", "Fixed gear on a C172S."], ["A", "Anticollision lights (small airplanes certificated after March 11, 1996)", "If one fails, you may continue to where it can be repaired."],
    ["M", "Magnetic direction indicator", "The compass is the backup when everything else fails."], ["E", "ELT, if required by 91.207", "Inspected every 12 calendar months; battery replaced after 1 cumulative hour of use or 50% of its life. Not required for training flights entirely within 50 NM of the airport they began at (91.207(f)(3))."],
    ["S", "Safety belts, and shoulder harnesses where required", "Belt for each occupant 2 years or older; front-seat harness for airplanes made after July 18, 1978."]] },
  flaps: { name: "FLAPS", what: "Night VFR adds", src: "14 CFR 91.205(c)", items: [
    ["F", "Fuses: one spare set, or three of each kind, accessible in flight", "Only if the airplane uses fuses; many use circuit breakers."], ["L", "Landing light, if operated for hire", ""],
    ["A", "Anticollision light system", "Aviation red or white."], ["P", "Position lights", "Red left, green right, white tail."], ["S", "Source of electrical energy, adequate for all installed equipment", ""]] },
  arrow: { name: "ARROW", what: "Documents on board", src: "14 CFR 91.203, 91.9; PHAK Ch 9", items: [
    ["A", "Airworthiness certificate", "Displayed at the cabin or cockpit entrance, legible to passengers or crew. 91.203(a)(1), (b)."], ["R", "Registration certificate", "Expires 7 years after the last day of the month it was issued. 91.203(a)(2), 47.40."],
    ["R", "Radio station license (FCC)", "Needed only for international flights (or talking to foreign ground stations). It's an FCC requirement, not an FAA one, and not in 91.203. 47 CFR 87.18(b)."],
    ["O", "Operating limitations", "The approved flight manual or POH, markings and placards. 91.9."], ["W", "Weight and balance data", "Part of the approved flight manual for the airplane."]] },
  av1ate: { name: "AV1ATE", what: "Required inspections", src: "14 CFR 91.207, 91.409, 91.411, 91.413", items: [
    ["A", "Annual inspection, within the preceding 12 calendar months", "Every aircraft. 91.409(a)."], ["V", "VOR check", "IFR only. Not needed for VFR flight."],
    ["1", "100-hour inspection, if carrying people for hire or giving flight instruction in an airplane the instructor provides", "May be exceeded by up to 10 hours to reach a place where it can be done. 91.409(b)."],
    ["A", "Altimeter and static system, within 24 calendar months", "Required for IFR in controlled airspace. 91.411."], ["T", "Transponder, within 24 calendar months", "Required to use the transponder. 91.413."],
    ["E", "ELT: inspect within 12 calendar months", "Battery replaced after 1 cumulative hour of use or 50% of its useful life. 91.207."]] },
  pilotdocs: { list: true, name: "Pilot papers", what: "What you carry as the pilot (the airplane's papers are ARROW)", src: "14 CFR 61.3(a), (c); 61.51(i)", items: [
    ["1", "Pilot certificate", "Your student or pilot certificate, on you or readily accessible in the airplane. 61.3(a)(1)."],
    ["2", "Government-issued photo ID", "A driver's license, passport or similar. 61.3(a)(2)."],
    ["3", "Medical certificate", "On you or readily accessible, unless an exception applies (BasicMed and some student pilot options have their own rules). 61.3(c)."],
    ["4", "Logbook, on a solo cross-country", "A student pilot also carries the logbook with the instructor's endorsements. 61.51(i)(2)."]] },
  nwkraft: { name: "NWKRAFT", what: "Know before you go (a training aid for 14 CFR 91.103)", src: "14 CFR 91.103 · AIM 5-1-3 · training aid, not an FAA term", items: [
    ["N", "NOTAMs", "Closed runways, lights out, TFRs and other temporary changes. 91.103 says to learn all available information; AIM 5-1-3 covers NOTAMs."],
    ["W", "Weather reports and forecasts", "Required to review for any flight not in the vicinity of an airport, and for IFR. 91.103(a)."],
    ["K", "Known ATC delays", "Any delays ATC has told you about. 91.103(a)."],
    ["R", "Runway lengths", "At every airport you plan to use. This is for any flight. 91.103(b)."],
    ["A", "Alternatives", "Where you could go if the flight can't be completed. 91.103(a)."],
    ["F", "Fuel requirements", "Enough to get there with the VFR reserve: 30 minutes by day, 45 at night. 91.103(a), 91.151."],
    ["T", "Takeoff and landing distance", "From your airplane's POH, for the real weight, wind, temperature and elevation. 91.103(b)."]] },
  cigars: { name: "CIGARS", what: "Before takeoff (a training aid, not a checklist)", src: "AFH 2 (before-takeoff check) · AOPA Flight Training · training aid, not an FAA term", items: [
    ["C", "Controls free and correct", "Full travel in every direction, and the surfaces move the right way."],
    ["I", "Instruments and avionics set", "Heading indicator matches the compass, altimeter set, radios and transponder set."],
    ["G", "Gas: fuel selector and quantity", "Selector where your POH says, and enough fuel for the flight."],
    ["A", "Attitude: flaps and trim set", "Trim and flaps in the takeoff position your POH calls for."],
    ["R", "Run-up complete", "Magnetos, oil pressure and temperature, and other engine instruments in range."],
    ["S", "Seat belts, harnesses and doors", "Everyone belted in, doors and windows latched."]] },
  lca: { list: true, name: "Lights-camera-action", what: "Lining up on the runway (a training aid)", src: "AOPA Flight Training · training aid, not an FAA term", items: [
    ["L", "Lights", "Landing light and strobes on, as your POH and the rules call for."],
    ["C", "Camera", "Transponder on and set to ALT, so ATC and other airplanes can see you."],
    ["A", "Action", "Start the takeoff: note the time if you like, then check power and engine instruments as you add throttle."]] },
  gumps: { name: "GUMPS", what: "Before landing (a training aid, not a checklist)", src: "AFH 9 (before-landing checks) · AOPA Flight Training · training aid, not an FAA term", items: [
    ["G", "Gas: fuel selector and quantity", "Selector where your POH says, and enough fuel for a go-around."],
    ["U", "Undercarriage", "Retractable gear: down and locked. Fixed gear: say it anyway, so the habit is there for the next airplane."],
    ["M", "Mixture", "As your POH says for landing, usually rich."],
    ["P", "Propeller", "With a constant-speed propeller, set as your POH says. A fixed-pitch propeller has no control to set."],
    ["S", "Seat belts and switches", "Belts and harnesses fastened; landing light, boost pump and other switches as your POH says."]] },
  fivec: { list: true, name: "5 Cs", what: "If you're lost, after you fly the airplane (a training aid)", src: "PHAK Ch 16 (lost procedures) · AIM 6-2-1 · training aid, not an FAA term", items: [
    ["C", "Climb", "If it's safe: more altitude gives more radio, navigation and radar range, and a wider view. Stay clear of clouds and out of airspace you can't enter."],
    ["C", "Communicate", "Call any facility on a frequency shown on the chart, or Flight Service, or 121.5 if no one else answers."],
    ["C", "Confess", "Say plainly that you are lost. Give your last known position, heading, altitude and fuel."],
    ["C", "Comply", "Follow the controller's vectors or direction-finding steers. If one isn't safe, such as a turn into clouds, say so."],
    ["C", "Conserve", "Reduce to your POH's best-endurance power and lean as your POH allows. Watch fuel and daylight."]] },
  tvmdc: { name: "TVMDC", what: "From the chart's true course to the compass heading", src: "PHAK Ch 16 · training aid, not an FAA term", items: [
    ["T", "True course", "Measured on the chart. Add or subtract the wind correction angle to get a true heading."],
    ["V", "Variation", "East is least, west is best: subtract east, add west, to go from true to magnetic."],
    ["M", "Magnetic", "The heading measured from magnetic north."],
    ["D", "Deviation", "The small error in your own compass. Add or subtract the number on your compass correction card."],
    ["C", "Compass", "The heading you actually steer by the compass."]] },
  anc: { list: true, name: "Aviate-navigate-communicate", what: "Priorities when things go wrong (a training aid)", src: "AFH 5 (control of the airplane comes first) · training aid, not an FAA term", items: [
    ["A", "Aviate", "Fly the airplane first: attitude, airspeed and altitude."],
    ["N", "Navigate", "Then know where you are and where you're going: heading, terrain, nearest airport."],
    ["C", "Communicate", "Then talk to ATC or others. Radios never come before control of the airplane."]] },
  limits: { list: true, name: "61.89", what: "Student pilot in command may not", src: "14 CFR 61.89(a)", items: [
    ["1", "Carry a passenger", "Solo means you are the sole occupant. 61.87(a)."], ["2", "Carry property for compensation or hire", ""], ["3", "Fly for compensation or hire", ""], ["4", "Fly in furtherance of a business", ""],
    ["5", "Fly internationally", "One exception: solo training flights between certain Alaska towns and Whitehorse, Yukon."], ["6", "Fly with visibility under 3 SM by day or 5 SM at night", "Flight or surface visibility."],
    ["7", "Fly without visual reference to the surface", "No flying on top of clouds."], ["8", "Fly contrary to any limitation in your logbook", "Your instructor's written limits are binding."]] },
  imsafe: { name: "IMSAFE", what: "Am I fit to fly?", src: "PHAK Ch 2", items: [
    ["I", "Illness", "Am I sick?"], ["M", "Medication", "Am I taking anything that could affect my judgment or make me drowsy?"], ["S", "Stress", "Pressure from work, money, health or family hurts concentration."],
    ["A", "Alcohol", "Within 8 hours? Within 24? 14 CFR 91.17 sets 8 hours and 0.04 as legal minimums only."], ["F", "Fatigue", "One of the most insidious hazards: it may not show until you make serious errors."], ["E", "Emotion", "Am I emotionally upset?"]] },
  pave: { name: "PAVE", what: "Four risk categories", src: "PHAK Ch 2", items: [
    ["P", "Pilot in command", "Experience, recency, currency, physical and emotional condition (IMSAFE)."], ["A", "Aircraft", "Airworthy, equipped and able to perform the flight with the fuel and load you plan."],
    ["V", "enVironment", "Weather, terrain, airports, airspace, day or night."], ["E", "External pressures", "Schedules, passengers, the need to get there."]] },
  decide: { name: "DECIDE", what: "A decision loop", src: "PHAK Ch 2", items: [
    ["D", "Detect the problem", "Recognize that a change occurred, or that an expected change did not."], ["E", "Estimate the need to react", "Overreaction and fixation can be as dangerous as doing nothing."], ["C", "Choose a course of action", "Decide the desirable outcome first."],
    ["I", "Identify solutions", "Form a plan that gets you to that outcome."], ["D", "Do the necessary actions", "Carry out the plan."], ["E", "Evaluate the effect", "Check the result, then loop again."]] },
  p3: { name: "3P", what: "Perceive, Process, Perform", src: "PHAK Ch 2", items: [
    ["P", "Perceive", "The hazards: use PAVE (Pilot, Aircraft, enVironment, External pressures)."], ["P", "Process", "Their impact: use CARE (Consequences, Alternatives, Reality, External factors)."],
    ["P", "Perform", "The best course of action: use TEAM (Transfer, Eliminate, Accept, Mitigate). Then evaluate and repeat."]] },
  attitudes: { list: true, name: "Five attitudes", what: "Hazardous attitudes and antidotes", src: "PHAK Ch 2, Fig 2-4", items: [
    ["A", "Anti-authority: \"Don't tell me.\"", "Antidote: Follow the rules. They are usually right."], ["I", "Impulsivity: \"Do something quickly!\"", "Antidote: Not so fast. Think first."],
    ["I", "Invulnerability: \"It won't happen to me.\"", "Antidote: It could happen to me."], ["M", "Macho: \"I can do it.\"", "Antidote: Taking chances is foolish."],
    ["R", "Resignation: \"What's the use?\"", "Antidote: I'm not helpless. I can make a difference."]] },
  care: { name: "CARE", what: "Process the hazards (3P step 2)", src: "PHAK Ch 2", items: [
    ["C", "Consequences", "What could this hazard lead to? (Example: fatigue after a full workday.)"], ["A", "Alternatives", "What else could I do? (Delay, reschedule, drive.)"],
    ["R", "Reality", "Face it squarely. If you hear yourself say it will \"probably\" be okay, it's time for a reality check."], ["E", "External factors", "What pressures (a meeting, family, pride) might push my decision?"]] },
  team: { name: "TEAM", what: "Perform risk management (3P step 3)", src: "PHAK Ch 2", items: [
    ["T", "Transfer", "Should someone else make this risk decision or fly it? (A chief instructor, another pilot.)"], ["E", "Eliminate", "Can I remove the hazard? (Cancel, wait for better weather.)"],
    ["A", "Accept", "Do the benefits outweigh the remaining risk?"], ["M", "Mitigate", "What can I do to reduce the risk? (Fly with another pilot, pick an alternate and carry fuel to reach it.)"]] },
  p5: { name: "5P", what: "SRM check at each decision point", src: "PHAK Ch 2", items: [
    ["P", "Plan", "Route, weather, fuel, publications: updated throughout the flight."], ["P", "Plane", "Mechanical condition, equipment, database currency, automation and backups."],
    ["P", "Pilot", "IMSAFE, proficiency, fatigue. Your guard is lowest at the end of a long day."], ["P", "Passengers", "Their needs and pressures. Give them a factual picture and an alternative."],
    ["P", "Programming", "Plan when (and when not) to program avionics, so it doesn't capture your attention."]] },
  safety: { name: "SAFETY", what: "Passenger briefing", src: "FAA Safety Briefing, Jul/Aug 2014 · 14 CFR 91.107", items: [
    ["S", "Seat belts, shoulder harness, seat position", "Belts for taxi, takeoff and landing; harness for takeoff and landing; seat locked."], ["A", "Air vents and environmental controls", "And what to do if anyone feels unwell."],
    ["F", "Fire extinguisher", "Location and operation."], ["E", "Exits, emergency evacuation, survival kit", "How doors open and secure; the evacuation plan; where the kit is."],
    ["T", "Traffic and talking", "Help spot traffic; sterile flight deck expectations."], ["Y", "Your questions?", "Speak up!"]] },
  pitfalls: { list: true, name: "Pitfalls", what: "Operational pitfalls (Fig 2-15)", src: "PHAK Ch 2, Fig 2-15", items: [
    ["1", "Peer pressure", "Deciding emotionally to please peers."], ["2", "Mindset", "Can't recognize or cope with change."], ["3", "Get-there-itis", "Fixation on the destination; alternatives ignored."],
    ["4", "Duck-under syndrome", "Descending below minimums to make it in."], ["5", "Scud running", "Staying low to keep visual contact while instrument conditions exist."],
    ["6", "Continuing VFR into IMC", "Spatial disorientation or collision with terrain."], ["7", "Getting behind the aircraft", "Constant surprise at what happens next."],
    ["8", "Loss of positional or situational awareness", "Don't know where you are or that things are getting worse."], ["9", "Operating without adequate fuel reserves", "Overconfidence or poor planning."],
    ["10", "Descent below the minimum en route altitude", "Duck-under en route (IFR)."], ["11", "Flying outside the envelope", "Overestimating the airplane and yourself."],
    ["12", "Neglect of planning, preflight and checklists", "Relying on memory and routine."]] },
  hypoxia: { list: true, name: "4 kinds", what: "Types of hypoxia, by cause", src: "PHAK Ch 17", items: [
    ["H", "Hypoxic", "Not enough oxygen available, e.g. low partial pressure at altitude."], ["H", "Hypemic", "Blood can't carry enough oxygen: CO poisoning, anemia, blood loss or donation."],
    ["S", "Stagnant", "Oxygen-rich blood isn't flowing: excessive G, cold, shock."], ["H", "Histotoxic", "Cells can't use the oxygen: alcohol, narcotics, poisons."]] },
  abcde: { name: "ABCDE", what: "Engine failure in flight (a common training mnemonic, not a POH checklist)", src: "C172S POH 3; AFH 18", items: [
    ["A", "Airspeed: 68 KIAS, best glide", "Pitch for best glide first. Altitude is time."], ["B", "Best place to land", "Pick a field within gliding distance, ideally into the wind."],
    ["C", "Checklist", "Engine failure during flight (restart): fuel shutoff ON, selector BOTH, fuel pump ON, mixture RICH, magnetos BOTH (or START if the prop has stopped)."],
    ["D", "Declare", "Mayday on 121.5 MHz with location and intentions; squawk 7700."],
    ["E", "Execute", "Emergency landing without engine power checklist: 70 KIAS flaps up, 65 KIAS flaps 10° to full; secure fuel and ignition; doors unlatched before touchdown."]] },
};
export function isList(S) {
  if (!S) return true;
  if (S.list) return true;
  const keys = S.items.map((it) => it[0]);
  if (keys.every((k) => /^\d+$/.test(k))) return true;
  // A real acronym is a short all-caps name (IMSAFE, 3P, AV1ATE). "Hand propping" or "4 kinds" is just a list.
  return !/^[A-Z0-9][A-Z0-9 ]{1,16}$/.test(S.name);
}
export function mount(host, opts = {}) {
  const keys = opts.sets || [opts.set || "imsafe"]; let key = keys[0], practice = false;
  const F = frame(host, { cls: "capin ctrl-top mnemo", corners: { tl: "", tr: "" } }); F.root.insertBefore(F.ctrl, F.stage); // mode/set chips sit on top so switching never moves them
  const wrap = h("div", { class: "mn-wrap" }); F.stage.append(wrap);
  let next = 0, miss = 0, pool = [], flash = -1;
  function resetPractice() { const S = SETS[key]; next = 0; miss = 0; flash = -1; pool = shuffle(S.items.map((_, i) => i)); draw(); }
  function word(S, done) {
    const el = h("div", { class: "mn-word", "aria-hidden": "true" });
    S.items.forEach((it, i) => { const s = h("i", { class: i < done ? "on" : "" }); s.textContent = it[0]; el.append(s); });
    return el;
  }
  function draw() {
    const S = SETS[key], list = isList(S);
    wrap.innerHTML = "";
    F.corner("tl", S.name);
    F.caption(S.what, S.name);
    const ask = h("p", { class: "mn-ask" });
    if (!practice) {
      ask.textContent = list
        ? "Read each step and why it matters."
        : "Each letter is a reminder. Read what it stands for and why it matters.";
      wrap.append(ask);
      if (!list) wrap.append(word(S, S.items.length));
      const ol = h("ol", { class: "mn-list" });
      S.items.forEach((it) => {
        const li = h("li", { class: "mn-item" });
        const k = h("span", { class: "mn-k" }); k.textContent = it[0];
        const t = h("span", { class: "mn-t" }); t.textContent = it[1];
        li.append(k, t);
        if (it[2]) { const w = h("span", { class: "mn-w" }); w.textContent = it[2]; li.append(w); }
        ol.append(li);
      });
      wrap.append(ol);
    } else {
      const done = next >= S.items.length;
      ask.textContent = done
        ? (miss ? `You have them in order, with ${miss} wrong tap${miss === 1 ? "" : "s"}. Review the reasons, then try again if you want.` : "You have them in order. Review the reasons below.")
        : (list ? "Tap the steps in the right order. Say each one out loud first." : "Tap what each letter stands for, in order. Say it out loud first.");
      wrap.append(ask);
      if (!list) wrap.append(word(S, next));
      if (next > 0) {
        const ol = h("ol", { class: "mn-done" });
        S.items.slice(0, next).forEach((it) => {
          const li = h("li");
          const t = h("span", { class: "mn-t" }); t.textContent = (list ? "" : it[0] + " · ") + it[1];
          li.append(t);
          if (it[2] && done) { const w = h("span", { class: "mn-w" }); w.textContent = it[2]; li.append(w); }
          ol.append(li);
        });
        wrap.append(ol);
      }
      if (!done) {
        const stat = h("p", { class: "mn-stat" });
        stat.textContent = `Step ${next + 1} of ${S.items.length}` + (miss ? ` · ${miss} wrong` : "") + (flash >= 0 ? " · Not that one. What comes next?" : "");
        wrap.append(stat);
        const row = h("div", { class: "mn-pool" });
        pool.filter((i) => i >= next).forEach((i) => {
          const b = h("button", { type: "button", class: "mn-pick" + (flash === i ? " bad" : "") });
          b.textContent = S.items[i][1];
          b.addEventListener("click", () => {
            if (i === next) { next++; flash = -1; draw(); }
            else { miss++; flash = i; draw(); }
          });
          row.append(b);
        });
        wrap.append(row);
      } else {
        const again = h("button", { type: "button", class: "btn" }); again.textContent = "Practice again"; again.onclick = resetPractice;
        wrap.append(again);
      }
    }
    const tip = list
      ? (practice ? "Put them in order, then confirm the details with the source below." : "Learn each item and the reason behind it.")
      : (practice ? "A mnemonic is a memory aid, not the rule itself. The source below is the authority." : "A mnemonic is a memory aid, not the rule itself. Learn the reason behind each letter.");
    F.explain(`${tip} <span class="src">${esc(S.src)}</span>`);
  }
  if (keys.length > 1) chips(F.ctrl, keys.map((k) => [k, SETS[k].name]), key, (v) => { key = v; practice = false; resetPractice(); }, { label: "Set" });
  chips(F.ctrl, [["learn", "Learn"], ["practice", "Practice"]], "learn", (v) => { practice = v === "practice"; if (practice) resetPractice(); else draw(); }, { label: "Mode" });
  draw();
  return { destroy: () => F.destroy() };
}
