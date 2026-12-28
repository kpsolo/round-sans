"use strict";
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const root = document.documentElement;
const press = (buttons, active) => buttons.forEach(b => b.setAttribute("aria-pressed", String(b === active)));

/* ---- Extra fonts. The page loads upright letters for sizes from 14 up; the rest arrives when a visitor asks for it.
   A font joins the page only once it is here, so text never drops to a system font. A failed download can be tried again. ---- */
const extra = {};
const loadFont = (file, family, style = "normal") => extra[file] ??=
  new FontFace(family, `url(assets/${file}.woff2)`, { style, weight: "100 1000", stretch: "25% 151%" }).load()
    .then(face => { document.fonts.add(face); }, error => { extra[file] = null; throw error; });

/* ---- Axes. Every control with the same data-axis stays in step. ---- */
const values = { ROND: 100, wght: 700, wdth: 100, opsz: 36, slnt: 0, size: innerWidth < 700 ? 56 : 96, listwdth: 100 };
const controls = $$("[data-axis]");

for (const input of controls) {
  const range = FONT.axes[input.dataset.axis.replace("list", "")];
  if (range) [input.min, , input.max] = range;
}

function set(axis, value) {
  values[axis] = Number(value);
  root.style.setProperty("--" + axis.toLowerCase(), value);
  for (const el of controls) if (el.dataset.axis === axis && el.value !== String(value)) el.value = value;
  for (const el of $$(`[data-out="${axis}"]`)) el.textContent = Math.round(value);
  if (axis === "ROND") press($$("[data-rond]"), $(`[data-rond="${value}"]`));
  $("#css-out").textContent = css();
  showWait();
}

/* Slanted letters and optical sizes under 14 need the full font. */
let full = "";
function showWait() {
  for (const [axis, missing] of [["slnt", values.slnt < 0], ["opsz", values.opsz < 14]])
    $(`[data-out="${axis}"]`).textContent = missing && full !== "ready" ? full : Math.round(values[axis]);
}
function needFull() {
  if (full === "ready" || full === "loading") return;
  full = "loading";
  loadFont("webfont-full", "Page Font Full").then(
    () => { full = "ready"; $("#sample").classList.add("full"); },
    () => { full = "not loaded"; },
  ).then(showWait);
}
const css = () => `font-variation-settings: ` +
  ["wght", "wdth", "opsz", "slnt", "ROND"].map(a => `"${a}" ${Math.round(values[a])}`).join(", ") + ";";

for (const axis in values) set(axis, values[axis]);
document.addEventListener("input", e => {
  if (!e.target.dataset.axis) return;
  opening = false;
  const { axis } = e.target.dataset, value = Number(e.target.value);
  /* Optical size: start on the way down, so the font is here by 14. */
  if (axis === "slnt" || (axis === "opsz" && value < Math.min(values.opsz, 36))) needFull();
  set(axis, value);
});
for (const b of $$("[data-rond]")) b.addEventListener("click", () => { opening = false; set("ROND", b.dataset.rond); });

/* ---- Opening: the page starts sharp and rounds itself once. ---- */
let opening = !matchMedia("(prefers-reduced-motion: reduce)").matches && scrollY < 100 && !location.hash;
if (opening) {
  set("ROND", 0);
  const run = () => {
    const start = performance.now() + 500;
    const step = now => {
      if (!opening) return;
      const t = Math.min(1, Math.max(0, (now - start) / 1400));
      set("ROND", Math.round(100 * (1 - (1 - t) ** 3)));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  document.fonts.load('1em "Page Font"').then(run, run);
}

/* ---- Large text can rewrap as it rounds. Reserve its tallest height, so nothing below it moves. ---- */
const large = $$("h2, blockquote");
let heldWidth = 0;
function hold() {
  if (heldWidth === innerWidth) return;
  heldWidth = innerWidth;
  for (const el of large) el.style.minHeight = "";
  const tallest = large.map(() => 0);
  for (const rond of [0, 25, 50, 75, 100]) {
    root.style.setProperty("--rond", rond);
    large.forEach((el, i) => { tallest[i] = Math.max(tallest[i], el.getBoundingClientRect().height); });
  }
  root.style.setProperty("--rond", values.ROND);
  large.forEach((el, i) => { el.style.minHeight = tallest[i] + "px"; });
}
/* Only once the font is here: heights measured in the system font would be wrong and stay. */
let holdTimer;
document.fonts.load('1em "Page Font"').then(hold, hold).then(() => addEventListener("resize", () => {
  clearTimeout(holdTimer);
  holdTimer = setTimeout(hold, 150);
}));

/* ---- What rounding removes ---- */
const cuts = $$("[data-cut]");
/* Round letters stand closer together than sharp ones, so each is placed over its sharp letter. */
function showCut(word) {
  $(".cut-sharp").textContent = word;
  $(".cut-round").replaceChildren(...FONT.overlay[word].map(([x, move], i) => {
    const letter = document.createElement("b");
    letter.textContent = [...word][i];
    letter.style.left = `calc((${x} + ${move} * var(--rond) / 100) * 1em)`;
    return letter;
  }));
}
showCut(cuts[0].dataset.cut);
for (const b of cuts) b.addEventListener("click", () => {
  showCut(b.dataset.cut);
  press(cuts, b);
});

/* ---- Tester ---- */
const sample = $("#sample");
sample.contentEditable = "plaintext-only";
if (sample.contentEditable !== "plaintext-only") sample.contentEditable = "true";
for (const b of $$("[data-text]")) b.addEventListener("click", () => {
  sample.textContent = b.dataset.text;
  sample.lang = b.dataset.lang;
});
$("#copy").addEventListener("click", async e => {
  let done = "Copied";
  try { await navigator.clipboard.writeText(css()); } catch { done = "Select the text to copy"; }
  $("#status").textContent = e.target.textContent = done;
  setTimeout(() => { e.target.textContent = "Copy CSS"; }, 1800);
});

/* ---- Switches ---- */
$("#slanted").addEventListener("change", async ({ target }) => {
  if (target.checked) {
    target.setAttribute("aria-busy", "true");
    try { await loadFont("webfont-slanted", "Page Font", "oblique 10deg"); }
    catch { target.checked = false; $("#status").textContent = "The slanted font did not load. Try again."; }
    target.removeAttribute("aria-busy");
  }
  $(".weight-list").classList.toggle("slanted", target.checked);
});
$("#four").addEventListener("change", e => { $("#yi-word").style.fontFeatureSettings = e.target.checked ? '"ss01"' : ""; });
$("#kern").addEventListener("change", e => { $("#kern-word").style.fontKerning = e.target.checked ? "" : "none"; });

/* ---- Characters ---- */
const grid = $("#grid");
const inspect = button => {
  press($$("[aria-pressed=true]", grid), null);
  $$("[tabindex='0']", grid).forEach(b => { b.tabIndex = -1; });
  button.setAttribute("aria-pressed", "true");
  button.tabIndex = 0;
  $("#big").textContent = button.textContent;
  $("#char-name").textContent = button.title;
  $("#char-code").textContent = "U+" + button.value;
};
const showGroup = group => {
  grid.replaceChildren(...group.chars.map(([cp, name]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.tabIndex = -1;
    b.title = name;
    b.setAttribute("aria-label", name);
    b.setAttribute("aria-pressed", "false");
    b.value = cp.toString(16).toUpperCase().padStart(4, "0");
    b.textContent = (group.name === "Combining marks" ? "o" : "") + String.fromCodePoint(cp);
    return b;
  }));
  inspect(grid.firstChild);
};
FONT.groups.forEach((group, i) => {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = `${group.name} ${group.chars.length}`;
  b.addEventListener("click", () => { showGroup(group); press($$("button", $("#groups")), b); });
  $("#groups").append(b);
  b.setAttribute("aria-pressed", String(i === 0));
});
showGroup(FONT.groups[0]);
grid.addEventListener("click", e => { if (e.target.matches("button")) inspect(e.target); });
grid.addEventListener("keydown", e => {
  const all = [...grid.children], at = all.indexOf(e.target);
  const columns = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
  const to = { ArrowRight: at + 1, ArrowLeft: at - 1, ArrowDown: at + columns, ArrowUp: at - columns, Home: 0, End: all.length - 1 }[e.key];
  if (at < 0 || to === undefined) return;
  e.preventDefault();
  if (all[to]) { inspect(all[to]); all[to].focus(); }
});

/* ---- Mark the current section in the top bar ---- */
const links = new Map($$(".bar nav a").map(a => [a.hash.slice(1), a]));
const seen = new IntersectionObserver(entries => {
  for (const e of entries) links.get(e.target.id)?.toggleAttribute("aria-current", e.isIntersecting);
}, { rootMargin: "-30% 0px -69% 0px" });
for (const id of links.keys()) seen.observe(document.getElementById(id));
