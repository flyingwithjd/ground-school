import { S, save } from "../core/store.js?v=1daeae206a";
import { newCircuit, validCircuit, planCircuit, phases, lessons } from "../core/circuit.js?v=1daeae206a";
import { circuitMap, movePlane } from "./circuit-map.js?v=1daeae206a";
import { mountViz, destroyAll } from "../viz/index.js?v=1daeae206a";

const letters = "ABC";
export function flightLab(main, jump) {
  let lab = validCircuit(S().lab) ? S().lab : newCircuit();
  if (jump !== undefined) {
    lab.phase = Number(jump);
    history.replaceState(null, "", "#/flight");
  }
  const root = document.createElement("div");
  root.className = "page flight-lab";
  main.append(root);
  const find = sel => root.querySelector(sel);
  function reset(runway) {
    if (lab.answers.some(Number.isInteger) && lab.answers.includes(null) &&
        !confirm("Start a new circuit? This clears the six Flight Lab decisions. Your course and Radio progress stay saved.")) {
      find("#lab-runway").value = lab.runway;
      return;
    }
    lab = newCircuit(runway);
    render();
    root.scrollIntoView({block:"start"});
  }
  function render(animate=false) {
    destroyAll();
    S().lab = lab;
    save(true);
    const plan = planCircuit(lab);
    const {phase:i, answers, runway} = lab, {steps} = plan;
    const correct = n => answers[n] === steps[n].correct;
    const complete = !answers.includes(null);
    const step = steps[i];
    const title = `<header class="lab-header">
      <div><span class="label">Squawk Field · Non-towered</span><h1>Flight Lab</h1></div>
      <div><label>Runway <select id="lab-runway" aria-label="Runway">${Array.from({length:36},(_,n)=>`<option ${runway===n+1?"selected":""}>${n+1}</option>`).join("")}</select></label>
        <button class="btn" id="lab-new">New circuit <span aria-hidden="true">↻</span></button>
      </div></header>
      <nav aria-label="Flight phases" class="lab-phases">${phases.map((p,n)=>`<button data-phase="${n}" aria-label="${p}, ${answers[n]==null?"unanswered":correct(n)?"correct":"review"}" ${i===n?'aria-current="step"':""}><span aria-hidden="true">${answers[n]==null?"0"+(n+1):correct(n)?"✓":"×"}</span>${p}</button>`).join("")}</nav>`;
    function go(n, move=false) {
      lab.phase = n;
      render(move);
      find(".lab-phases").scrollIntoView({block:"start"});
      find("h2").focus({preventScroll:true});
    }
    if (!step) {
      const missed = steps.filter((_,n)=>!correct(n));
      root.innerHTML = title + `<section class="lab-summary">
        <div><span class="label">Debrief · Runway ${runway}</span>
          <h2 tabindex="-1">${steps.length-missed.length} of ${steps.length} correct</h2>
          <p>${missed.length?"Revisit the decisions marked for review. Each one links to a lesson and a hands-on exercise.":"You got every decision on your first try. Change the runway and try a fresh set of conditions."}</p>
          <button class="btn pri arrow" id="lab-again">Fly another circuit</button>
        </div>
        <div>${steps.map((s,n)=>`<button class="lab-row" data-phase="${n}"><span>${s.title}</span><b>${correct(n)?"Correct":"Review"} →</b></button>`).join("")}</div>
        </section>`;
      find("#lab-again").onclick = () => reset();
    } else {
      const answered = answers[i] !== null, pass = correct(i);
      const radio = step.radio ? `<a class="flight-link" href="./radio/?flight=radio-${step.radio}&amp;lab=${runway}&amp;dir=${plan.wind||360}&amp;kt=${plan.kt}">Practice the radio call →</a>` :
        `<a class="flight-link" href="#/procedures/runup">Practice the full run-up →</a>`;
      const next = complete ? steps.length : answers.findIndex((v,n)=>v===null && n>i);
      const target = next<0 ? answers.indexOf(null) : next;
      const action = complete ? "View debrief" : i===2 && target===3 && plan.fault ?
        "Switch to a checked aircraft" : `Next · ${phases[target]}`;
      const instruments = i===2 ? `<div class="lab-rpm">${plan.rpm.map((rpm,n)=>`<div><span>${["Both","Right","Left"][n]} · RPM</span><strong>${rpm}</strong></div>`).join("")}</div>` : "";
      root.innerHTML = title+`<section class="lab-stage">
        ${circuitMap(plan,i)}
        <div class="lab-task">
          <span class="label">Decision ${i+1} / ${steps.length} · Cessna 172S</span>
          <h2 tabindex="-1">${step.title}</h2>
          ${instruments}<p>${step.question}</p>
          <div class="lab-options">${step.options.map((option,n)=>{
            const result = answered ? n===step.correct?"yes":n===answers[i]?"no":"other" : "";
            return `<button data-option="${n}" ${answered?"disabled":""} class="${result}"><span>${result==="yes"?"✓":result==="no"?"×":letters[n]}</span>${option}</button>`;
          }).join("")}</div>
          ${answered ? `<div class="lab-answer" tabindex="-1">
            <strong>${pass?"Correct":"Review this decision"}</strong>
            <p>${step.explanation}</p>
            <button class="btn pri arrow" id="lab-next">${action}</button>
          </div>` : ""}
        </div>
      </section>
      <div class="lab-links"><a class="flight-link" href="#/lesson/${lessons[i]}">Lesson · ${step.lesson} →</a>${radio}</div>
      <details class="lab-practice"><summary>${step.practice}</summary><div id="lab-model"></div></details>
      <footer class="lab-foot">Fictional field · Decisions save on this device. Use your aircraft’s checklist and instructor for flight training.
        ${step.source?`<a target="_blank" rel="noopener" href="${step.source[1]}">${step.source[0]} ↗</a>`:""}
      </footer>`;
      movePlane(root,i,animate);
      root.querySelectorAll("[data-option]").forEach(btn => {
        btn.onclick = () => {
          if (answers[i] !== null) return;
          answers[i] = Number(btn.dataset.option);
          render();
          find(".lab-answer").focus({preventScroll:true});
          find(".lab-answer").scrollIntoView({block:"nearest"});
        };
      });
      if (answered) find("#lab-next").onclick = () => go(target, target===i+1);
      const panel = find(".lab-practice");
      panel.ontoggle = () => {
        if (!panel.isConnected) return;
        const host = find("#lab-model");
        if (panel.open) {
          mountViz(host,step.viz).then(() => {
            if (panel.isConnected && panel.open) panel.scrollIntoView({block:"start"});
          });
        } else { destroyAll(); host.replaceChildren(); }
      };
    }
    find("#lab-runway").onchange = e => reset(Number(e.target.value));
    find("#lab-new").onclick = () => reset();
    root.querySelectorAll("[data-phase]").forEach(btn => btn.onclick = () => go(Number(btn.dataset.phase)));
  }
  render();
}
