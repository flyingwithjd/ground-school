// Flight Lab. Keep the selected runway, weather, answer order and first attempts
// stable across reloads, lesson visits and round trips to the radio trainer.
export const phases = ["Brief", "Taxi", "Run-up", "Departure", "Pattern", "Final"];
export const lessons = ["ap1/num", "ap3/hold", "gl2/ignition", "wx1/comp", "gl4/legs", "fl4/dec"];
export const heading = n => String((n + 360) % 360 || 360).padStart(3, "0") + "°";
const inRange = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;

export function newCircuit(runway = 1 + Math.floor(Math.random() * 36), seed = Math.floor(Math.random() * 2 ** 32)) {
  return { v: 1, runway, seed, phase: 0, answers: phases.map(() => null) };
}
export function validCircuit(lab) {
  return lab?.v === 1 && inRange(lab.runway, 1, 36) && inRange(lab.seed, 0, 0xffffffff)
    && Array.isArray(lab.answers) && lab.answers.length === phases.length
    && lab.answers.every(v => v === null || inRange(v, 0, 2))
    && inRange(lab.phase, 0, phases.length) && (lab.phase < phases.length || !lab.answers.includes(null));
}
const aim = "https://www.faa.gov/air_traffic/publications/atpubs/aim_html/";
const markings = ["FAA airport markings", aim + "chap2_section_3.html"];

export function planCircuit({runway, seed}) {
  // Independent of the student's decisions so visiting a phase out of order is safe.
  const pick = list => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return list[Math.floor(seed / 2 ** 32 * list.length)];
  };
  const hdg = runway * 10, other = (runway + 17) % 36 + 1;
  const angle = pick([-60, -40, -30, -20, 20, 30, 40, 60]);
  const wind = (hdg + angle + 360) % 360, kt = pick([8, 10, 12, 14]);
  const side = angle > 0 ? "right" : "left", opposite = angle > 0 ? "left" : "right";
  const xw = Math.round(Math.abs(kt * Math.sin(angle * Math.PI / 180)));
  const head = Math.round(kt * Math.cos(angle * Math.PI / 180));
  const components = { type:"xwind", opts:{rwy:hdg, wind, kt} };
  const [r, l] = pick([[75,100],[100,75],[110,90],[75,225],[145,75],[60,135]]);
  const diff = Math.abs(r-l), high = Math.max(r,l) > 150, split = diff > 50;
  const fault = high || split;
  const conflict = pick(["occupied", "unstable", "clear"]);
  const traffic = pick(["Cherokee", "Skylane", "Bonanza"]);
  const leg = pick(["downwind","base","crosswind"]);
  const track = {downwind:hdg+180, base:hdg-90, crosswind:hdg+90}[leg];
  const steps = [];
  function add(title, question, answers, explanation, lesson, viz, practice, radio, source) {
    const order = pick([[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]);
    steps.push({title, question, options:order.map(i=>answers[i]), correct:order.indexOf(0),
      explanation, lesson, viz, practice, radio, source});
  }
  const tailwind = pick([true,false]);
  add("Read the wind",
    `The field is quiet. Wind is from ${heading(wind)} magnetic at ${kt} kt. Which end gives you a ${tailwind?"tailwind":"headwind"}?`,
    [`Runway ${tailwind?other:runway}`, `Runway ${tailwind?runway:other}`, "Neither, it’s a direct crosswind"],
    `Runway ${runway} points ${heading(hdg)} in this simulation. The wind is ${Math.abs(angle)}° off the nose, giving about ${head} kt of headwind. On Runway ${other} that becomes a tailwind.`,
    "Runway numbers", components, "Explore wind components", "ramp", markings);
  add("Hold short",
    `On Alfa, a ${traffic} reports short final for Runway ${runway}. You’re approaching two solid and two dashed yellow lines. Where do you wait?`,
    ["Entire airplane before the solid lines", "Main wheels on the first solid line", "Past the lines, before the runway edge"],
    "Approaching from the taxiway, the solid lines come first. Keep the whole airplane behind them. A radio call from another pilot doesn’t guarantee the runway is clear.",
    "Holding positions", {type:"holdmarks"}, "Inspect the holding position", "wait", markings);
  add("Check the magnetos",
    "At the run-up pad, compare the two RPM drops from BOTH. In this 172S exercise, each drop must be 150 RPM or less and the difference at most 50 RPM. What do the readings show?",
    [fault ? (high ? "A drop exceeds 150 RPM" : "Only the difference exceeds its limit") : "Both checks are within limits",
      fault ? "Both checks are within limits" : "A drop exceeds 150 RPM",
      high || !fault ? "Only the difference exceeds its limit" : "A drop exceeds 150 RPM"],
    `The drops are ${r} and ${l} RPM, a difference of ${diff} RPM. ` + (fault ?
      "Stop here and have the problem resolved. For the remaining exercises, switch to a serviceable trainer with all checks complete." :
      "The readings meet both limits. Complete the rest of the checklist before departing."),
    "Ignition systems", {type:"magcheck"}, "Try the 3D ignition check", null);
  add("Plan the takeoff",
    `Runway ${runway} is clear. Wind is still ${heading(wind)} at ${kt} kt. What crosswind component will you plan for, to the nearest knot?`,
    [`${xw} kt from the ${side}`, `${xw} kt from the ${opposite}`, `${head} kt from the ${side}`],
    `Wind comes from ${Math.abs(angle)}° to your ${side}. Multiply ${kt} kt by the sine of ${Math.abs(angle)}° to get about ${xw} kt across the runway. The other component is ${head} kt along it.`,
    "Wind components", components, "Change the wind", "local");
  add("Fly right traffic",
    `Squawk Field specifies right traffic for Runway ${runway}. What magnetic ground track would you fly on the ${leg} leg?`,
    [heading(track), heading(hdg), heading(leg==="downwind" ? hdg+90 : track+180)],
    `Start at ${heading(hdg)}. Each right turn adds 90°. Crosswind is ${heading(hdg+90)}, downwind is ${heading(hdg+180)} and base is ${heading(hdg-90)}. Your heading may differ to correct for wind.`,
    "Traffic pattern legs", {type:"pattern", opts:{right:true, runway}}, "Fly the 3D pattern", "spacing",
    ["FAA traffic patterns", aim+"chap4_section_3.html"]);
  const clear = conflict === "clear";
  add("Decide on final", {
    occupied:`On short final, a ${traffic} stops on Runway ${runway}. What’s your immediate priority?`,
    unstable:"At 400 ft AGL you’re high, fast and still unstable. The runway is clear. What’s your next move?",
    clear:"At 400 ft AGL you’re on speed, aligned and stable. The runway is clear. What best fits these conditions?"
  }[conflict],
    clear ? ["Continue while monitoring the approach", "Wait for a tower clearance", "Stop scanning once the runway is clear"] :
      ["Initiate a go-around", "Continue and reassess in the flare", "Finish the radio call before acting"],
    clear ? "Keep checking stability, wind and traffic. Be ready to go around if anything changes. Squawk Field is non-towered." :
      (conflict==="occupied" ? "An occupied runway makes landing unsafe. " : "An unstable approach calls for a go-around. ") +
      "Fly the aircraft first. Announce the go-around as workload permits.",
    "Go-around decisions", {type:"startflow", opts:{flow:clear?"landing":"goaround"}},
    clear ? "Practice the landing flow" : "Practice the go-around", clear?"clear":"occupied",
    ["FAA go-around guidance", "https://www.faa.gov/newsroom/fly-safe-prevent-loss-control-accidents-35"]);
  return {runway, other, wind, kt, angle, rpm:[1800,1800-r,1800-l], fault, conflict, steps};
}
