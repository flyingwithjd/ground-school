import { h } from "../core/util.js?v=1daeae206a";

// Filter whole groups as well as individual entries, preserving expanded tasks.
export function findInGroups(page, selector, label) {
  const rows = Array.from(page.querySelectorAll(selector));
  if (!rows.length) return;
  const groupOf = row => row.closest(".tools-group") || row.parentElement;
  const groups = [...new Set(rows.map(groupOf))];
  const normal = str => str.toLowerCase().replace(/[^\da-z]+/g, " ").trim();
  const search = rows.map(row => {
    const heading = groupOf(row).querySelector(":scope > .label")?.textContent || "";
    return {row, text:normal(heading+" "+[...row.querySelectorAll("*")].filter(c=>!c.children.length).map(c=>c.textContent).join(" "))};
  });
  const input = h("input", {type:"search", placeholder:label, "aria-label":label});
  const result = h("span", {role:"status"});
  groups[0].before(h("div", {class:"field find-groups"},input,result));
  input.oninput = () => {
    const words = normal(input.value).split(" ");
    let count = 0;
    for (const {row,text} of search) {
      row.hidden = !words.every(word => text.includes(word));
      if (!row.hidden) count++;
    }
    for (const group of groups) group.hidden = !group.querySelector(selector+":not([hidden])");
    result.textContent = !input.value.trim() ? "" : count ? count+" of "+rows.length : "No matches. Try a shorter search.";
  };
}
