/* Ghost site. One moving part: the panel that drops out of the notch and runs
   a request. Everything else is static HTML and CSS. The finished state of
   every request is what a reduced-motion reader sees, with no typing. */

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (s) => document.querySelector(s);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const el = (html) => {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};

/* ---------------- Request scenes ----------------
   Strings match the app's own cards (see Ghost Ad/ad.html). Static, so
   innerHTML is safe here. */

const svg = (d, w = 18) =>
  `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = {
  check: `<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="4"><path d="M5 12l5 5 9-10"/></svg>`,
  done: svg('<path d="M5 12l5 5 9-10"/>', 14),
  undo: svg('<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 010 11H11"/>', 14),
  cal: svg('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  pdf: svg('<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6"/>'),
  doc: svg('<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 13h6M9 17h4"/>'),
  msg: svg('<path d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z"/>'),
};

function nextFriday() {
  const d = new Date();
  d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7 || 7));
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

function card({ icon, tint, title, ok = true, sub, buttons = "" }) {
  return `<div class="card">
    <span class="card-ico" style="background:${tint}22;color:${tint}">${icon}</span>
    <div class="card-meta">
      <div class="card-title"><span>${title}</span>${ok ? `<span class="card-ok">${ICON.check}</span>` : ""}</div>
      <div class="card-sub">${sub}</div>
    </div>
    ${buttons ? `<div class="card-btns">${buttons}</div>` : ""}
  </div>`;
}
const undoBtn = `<button class="card-btn" type="button" data-act="undo">${ICON.undo}Undo</button>`;

const scenes = {
  lunch: {
    prompt: "Lunch with Sam on Friday at 1pm",
    route: "Claude Code",
    card: () =>
      card({ icon: ICON.cal, tint: "#ff6b61", title: "Event Created", sub: `Lunch with Sam · ${nextFriday()} · 1:00 PM`, buttons: undoBtn }),
  },
  pdf: {
    prompt: "Create a PDF on my desktop with a random poem",
    route: "Claude Code",
    answer: "Created <b>Random Poem.pdf</b> on your Desktop with an original poem titled “Drift.”",
    card: () =>
      card({ icon: ICON.pdf, tint: "#66b8ff", title: "PDF Created", sub: "~/Desktop/Random Poem.pdf", buttons: undoBtn }),
  },
  lease: {
    prompt: "What does my lease say about pets?",
    route: "LM Studio on this Mac",
    answer: "Cats are allowed with a $300 deposit. Dogs need the landlord’s written approval first.",
    card: () =>
      card({ icon: ICON.doc, tint: "#b9a6ff", title: "Lease-2026.pdf", ok: false, sub: "Page 4, from your Documents folder" }),
  },
  text: {
    prompt: "Text mom: running late",
    route: "On this Mac",
    card: () =>
      card({
        icon: ICON.msg,
        tint: "#34c759",
        title: "Send to Mom?",
        ok: false,
        sub: "“Running late”",
        buttons: `<button class="card-btn" type="button" data-act="cancel">Don’t send</button><button class="card-btn card-btn--primary" type="button" data-act="send">Send</button>`,
      }),
  },
};

const status = (working, route) =>
  `<div class="t-status${working ? " is-working" : ""}"><span class="dot"><i></i></span><b>${working ? "Writing the answer" : "Ready"}</b><span>${route}</span></div>`;

/* ---------------- Panel ---------------- */

const panel = $("#ghost-panel");
const notch = $("#notch");
const transcript = $("#transcript");
const composer = $(".composer");
const typed = $("#typed");
const placeholder = $("#placeholder");
const send = $("#send");
const chips = document.querySelectorAll("[data-scene]");
const isOpen = () => panel.dataset.open === "true";
const heroOutOfView = () => window.scrollY > 120;
let runId = 0;
let current = null;
let closedWhileFloating = false;

function setOpen(open, floating = false) {
  if (open) panel.classList.toggle("is-floating", floating);
  else closedWhileFloating = panel.classList.contains("is-floating");
  panel.dataset.open = String(open);
  notch.setAttribute("aria-expanded", String(open));
  if (!open && reduceMotion) panel.classList.remove("is-floating");
}
panel.addEventListener("transitionend", (e) => {
  if (e.propertyName === "clip-path" && !isOpen()) panel.classList.remove("is-floating");
});

function resetComposer() {
  typed.textContent = "";
  placeholder.hidden = false;
  composer.classList.remove("is-typing");
  send.classList.remove("on");
}

async function play(key) {
  const id = ++runId;
  const live = () => id === runId;
  const s = scenes[key];
  current = key;
  chips.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.scene === key)));

  const wasOpen = isOpen();
  if (!wasOpen) setOpen(true, heroOutOfView());
  transcript.replaceChildren();
  resetComposer();

  if (reduceMotion) {
    transcript.append(el(`<p class="t-prompt">${s.prompt}</p>`), el(status(false, s.route)));
    if (s.answer) transcript.append(el(`<p class="t-answer">${s.answer}</p>`));
    transcript.append(el(s.card()));
    return;
  }

  if (!wasOpen) await wait(420);
  placeholder.hidden = true;
  composer.classList.add("is-typing");
  for (const ch of s.prompt) {
    if (!live()) return;
    typed.textContent += ch;
    await wait(24 + Math.random() * 28);
  }
  send.classList.add("on");
  await wait(280);
  if (!live()) return;

  resetComposer();
  const working = el(status(true, s.route));
  transcript.append(el(`<p class="t-prompt arrive">${s.prompt}</p>`), working);
  await wait(950);
  if (!live()) return;

  working.replaceWith(el(status(false, s.route)));
  if (s.answer) {
    transcript.append(el(`<p class="t-answer arrive">${s.answer}</p>`));
    await wait(280);
    if (!live()) return;
  }
  const c = el(s.card());
  c.classList.add("arrive");
  transcript.append(c);
}

/* Card buttons do what they say, inside the demo */
transcript.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (!b) return;
  const c = b.closest(".card");
  const title = c.querySelector(".card-title");
  if (b.dataset.act === "undo") {
    c.classList.add("is-undone");
    b.disabled = true;
    b.innerHTML = `${ICON.done}Undone`;
  } else {
    const sent = b.dataset.act === "send";
    title.innerHTML = sent ? `<span>Sent to Mom</span><span class="card-ok">${ICON.check}</span>` : "<span>Not sent</span>";
    c.querySelector(".card-btns").remove();
  }
});

function toggle() {
  const out = heroOutOfView();
  const visible = isOpen() && (panel.classList.contains("is-floating") || !out);
  if (visible) return setOpen(false);
  if (isOpen()) {
    // Open in the hero but scrolled away: snap shut, then drop from the menu bar.
    panel.style.transition = "none";
    setOpen(false);
    void panel.offsetHeight;
    panel.style.transition = "";
  }
  if (!current) play("lunch");
  else setOpen(true, out);
}

notch.addEventListener("click", toggle);
chips.forEach((b) => b.addEventListener("click", () => play(b.dataset.scene)));

document.addEventListener("keydown", (e) => {
  if (e.altKey && e.code === "Space") {
    e.preventDefault();
    toggle();
  } else if (e.key === "Escape" && isOpen() && panel.classList.contains("is-floating")) {
    setOpen(false);
  }
});

// A floating panel closes when you click anywhere else, like the real one.
document.addEventListener("click", (e) => {
  // composedPath, not contains(): a card button can remove itself on click.
  const path = e.composedPath();
  const inside = path.includes(panel) || path.includes(notch) || e.target.closest?.("[data-scene]");
  if (isOpen() && panel.classList.contains("is-floating") && !inside) {
    setOpen(false);
  }
});

// Closed from the menu bar further down? It is back in the hero when you return.
// Closed in the hero itself stays closed: that was a choice.
window.addEventListener(
  "scroll",
  () => {
    if (closedWhileFloating && !isOpen() && !heroOutOfView()) {
      closedWhileFloating = false;
      setOpen(true);
    }
  },
  { passive: true },
);

if (!heroOutOfView()) {
  if (reduceMotion) play("lunch");
  else setTimeout(() => !current && play("lunch"), 700);
}

/* ---------------- Menu bar clock ---------------- */

const clock = $("#clock");
function tick() {
  const d = new Date();
  const day = d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).replace(",", "");
  clock.textContent = `${day} ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
}
tick();
setInterval(tick, 15000);

/* ---------------- Theme ----------------
   The initial theme is applied by the inline script in <head>; this handles
   the click and remembers it. */

const themeToggle = $("#theme-toggle");
function syncTheme() {
  const light = document.documentElement.dataset.theme === "light";
  themeToggle.setAttribute("aria-label", light ? "Switch to dark theme" : "Switch to light theme");
  $('meta[name="theme-color"]').setAttribute("content", light ? "#f6f6f8" : "#000000");
}
syncTheme();
themeToggle.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem("ghost-theme", next);
  } catch (e) {}
  syncTheme();
});

$("#year").textContent = new Date().getFullYear();
