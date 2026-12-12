(function () {
if (window.__dnaMobileSidebarV4) return;
window.__dnaMobileSidebarV4 = true;

const STYLE_ID = "dna-mobile-sidebar-style";
const BTN_ID = "dna-mobile-hamburger-btn";
const BREAKPOINT = 900;

function findSidebarInDoc(doc) {
if (!doc) return null;
const selectors = [
  "aside",
  ".sidebar",
  "[class*=\"sidebar\"]",
  "#sidebar",
  "nav[aria-label*=\"sidebar\" i]",
  ".drawer",
  "[class*=\"drawer\"]"
];
for (const sel of selectors) {
  for (const el of doc.querySelectorAll(sel)) {
    if (el.id === BTN_ID) continue;
    return el;
  }
}
return null;
}

function injectStyleInDoc(doc) {
if (!doc || doc.getElementById(STYLE_ID)) return;
const targetHead = doc.head || doc.documentElement;
if (!targetHead) return;
const style = doc.createElement("style");
style.id = STYLE_ID;
style.textContent = `
  #${BTN_ID} {
    display: none;
    position: fixed;
    top: 10px;
    left: 10px;
    z-index: 2147483647;
    width: 38px;
    height: 38px;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    border: 1px solid rgba(255, 255, 255, 0.25);
    background: rgba(20, 24, 36, 0.95);
    color: #ffffff;
    font-size: 19px;
    line-height: 1;
    cursor: pointer;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.4);
  }
  @media (max-width: ${BREAKPOINT}px) {
    #${BTN_ID} {
      display: inline-flex !important;
    }
    html, body {
      max-width: 100% !important;
      width: 100% !important;
      overflow-x: hidden !important;
      box-sizing: border-box !important;
    }
    body.dna-has-mobile-btn {
      padding-top: 46px;
    }
    main, section, .content, .main-content, .page-content,
    [class*="content"], [class*="container"], [class*="wrapper"],
    [class*="panel"], [class*="card"], [class*="grid"], [class*="tabs"] {
      max-width: 100% !important;
      min-width: 0 !important;
      box-sizing: border-box !important;
    }
    .nav-tabs, .tabs, [role="tablist"] {
      flex-wrap: wrap !important;
      overflow-x: auto !important;
      max-width: 100% !important;
    }
    iframe {
      max-width: 100% !important;
      width: 100% !important;
    }
    .dna-mobile-hidden {
      display: none !important;
    }
    .dna-mobile-open {
      display: block !important;
      position: fixed !important;
      top: 0 !important;
      left: 0 !important;
      height: 100vh !important;
      max-height: 100vh !important;
      width: min(270px, 82vw) !important;
      z-index: 2147483640 !important;
      overflow-y: auto !important;
      box-shadow: 4px 0 24px rgba(0, 0, 0, 0.55) !important;
    }
  }
`;
targetHead.appendChild(style);
}

function applyState(doc, win, open) {
if (!doc || !win) return;
const btn = doc.getElementById(BTN_ID);
const sidebar = findSidebarInDoc(doc);
if (!btn) return;

if (win.innerWidth > BREAKPOINT) {
  if (sidebar) {
    sidebar.classList.remove("dna-mobile-open", "dna-mobile-hidden");
  }
  btn.setAttribute("aria-expanded", "false");
  return;
}

if (sidebar) {
  sidebar.classList.toggle("dna-mobile-open", !!open);
  sidebar.classList.toggle("dna-mobile-hidden", !open);
}
btn.setAttribute("aria-expanded", open ? "true" : "false");
}

function setupWindow(win) {
if (!win || !win.document) return;
const doc = win.document;
injectStyleInDoc(doc);

if (!doc.body) return;
doc.body.classList.add("dna-has-mobile-btn");

let btn = doc.getElementById(BTN_ID);
if (!btn) {
  btn = doc.createElement("button");
  btn.id = BTN_ID;
  btn.type = "button";
  btn.setAttribute("aria-label", "Apri o chiudi menu");
  btn.setAttribute("aria-expanded", "false");
  btn.textContent = "☰";
  doc.body.appendChild(btn);

  btn.addEventListener("click", (e) => {
    e.preventDefault();
    const sidebar = findSidebarInDoc(doc);
    const isOpen = sidebar ? sidebar.classList.contains("dna-mobile-open") : false;
    applyState(doc, win, !isOpen);
  });
}

if (!win.__dnaMobileSidebarDocBound) {
  win.__dnaMobileSidebarDocBound = true;
  applyState(doc, win, false);

  doc.addEventListener("click", (e) => {
    if (win.innerWidth > BREAKPOINT) return;
    const sidebar = findSidebarInDoc(doc);
    const currentBtn = doc.getElementById(BTN_ID);
    if (!sidebar || !sidebar.classList.contains("dna-mobile-open")) return;
    if (sidebar.contains(e.target)) return;
    if (currentBtn && (e.target === currentBtn || currentBtn.contains(e.target))) return;
    applyState(doc, win, false);
  });

  doc.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      applyState(doc, win, false);
    }
  });

  win.addEventListener("resize", () => {
    const sidebar = findSidebarInDoc(doc);
    const isOpen = sidebar ? sidebar.classList.contains("dna-mobile-open") : false;
    applyState(doc, win, isOpen);
  });
}
}

function initAll() {
setupWindow(window);
for (const frame of document.querySelectorAll("iframe")) {
  try {
    if (frame.contentWindow && frame.contentDocument) {
      setupWindow(frame.contentWindow);
      frame.addEventListener("load", () => setupWindow(frame.contentWindow), { once: true });
    }
  } catch (_) {}
}
}

if (document.readyState === "loading") {
document.addEventListener("DOMContentLoaded", initAll);
} else {
initAll();
}
window.addEventListener("load", initAll);
})();
