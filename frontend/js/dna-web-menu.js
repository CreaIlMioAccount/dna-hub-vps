(() => {
  const EMBED_BASE = "https://web.hub.dnainformatica.com/";
  const SECTIONS = [
    { id: "dashboard", label: "Dashboard" },
    { id: "domini", label: "Domini" },
    { id: "seo", label: "SEO" },
    { id: "analytics", label: "Analytics" },
    { id: "performance", label: "Performance" },
    { id: "sicurezza", label: "Sicurezza" },
    { id: "social", label: "Social" },
    { id: "ai-insights", label: "AI Insights" },
  ];

  let activeSection = null;
  let expanded = true;

  function ensureHostContainer() {
    const scrollArea = document.getElementById("main-scroll-area");
    if (!scrollArea) return null;
    let host = document.getElementById("dna-web-embed-host");
    if (!host) {
      host = document.createElement("div");
      host.id = "dna-web-embed-host";
      host.style.cssText = "display:none;width:100%;height:calc(100vh - 96px);min-height:680px;";
      host.innerHTML = '<iframe id="dna-web-iframe" src="about:blank" style="width:100%;height:100%;border:0;border-radius:12px;background:#070b12;" loading="eager"></iframe>';
      scrollArea.appendChild(host);
    }
    return host;
  }

  function setHubNativeChildrenVisible(visible) {
    const scrollArea = document.getElementById("main-scroll-area");
    const host = document.getElementById("dna-web-embed-host");
    if (!scrollArea) return;
    Array.from(scrollArea.children).forEach((child) => {
      if (child === host) return;
      if (!visible) {
        if (child.dataset.prevDisplay === undefined) {
          child.dataset.prevDisplay = child.style.display || "";
        }
        child.style.display = "none";
      } else if (child.dataset.prevDisplay !== undefined) {
        child.style.display = child.dataset.prevDisplay;
        delete child.dataset.prevDisplay;
      }
    });
  }

  function openDnaWebSection(sectionId = "dashboard") {
    const target = SECTIONS.find((s) => s.id === sectionId) || SECTIONS[0];
    activeSection = target.id;
    expanded = true;

    const host = ensureHostContainer();
    const iframe = document.getElementById("dna-web-iframe");
    if (host && iframe) {
      setHubNativeChildrenVisible(false);
      host.style.display = "block";
      const desiredUrl = `${EMBED_BASE}?embed=1&section=${encodeURIComponent(target.id)}`;
      if (iframe.src !== desiredUrl) {
        iframe.src = desiredUrl;
      }
    }

    document.querySelectorAll("#sidebar-nav a.nav-item").forEach((a) => {
      if (a.id === "nav-dna-web") return;
      a.classList.remove("bg-blue-600", "text-white", "shadow-sm");
      if (!a.classList.contains("text-slate-400")) {
        a.classList.add("text-slate-400");
      }
    });

    const parentBtn = document.getElementById("nav-dna-web");
    if (parentBtn) {
      parentBtn.classList.remove("text-slate-400");
      parentBtn.classList.add("bg-blue-600", "text-white", "shadow-sm");
    }
    if (typeof window.setHeaderInfo === "function") {
  try {
    window.setHeaderInfo(
      "DNA Web",
      "Sezione " + target.label + " — Gestione domini, siti, SEO, analytics e performance.",
      "fa-solid fa-globe"
    );
  } catch (e) {}
}
const badgeEl = document.getElementById("header-module-badge") || document.getElementById("dna-header-badge");
if (badgeEl) {
  badgeEl.textContent = target.label;
}
renderSubmenu();
}

  function closeDnaWebSection() {
    if (!activeSection) return;
    activeSection = null;
    const host = document.getElementById("dna-web-embed-host");
    if (host) host.style.display = "none";
    setHubNativeChildrenVisible(true);
    renderSubmenu();
  }

  function renderSubmenu() {
    const nav = document.getElementById("sidebar-nav");
    if (!nav) return;

    let group = document.getElementById("dna-web-menu-group");
    if (!group) {
      group = document.createElement("div");
      group.id = "dna-web-menu-group";
      group.className = "pt-2";
      group.innerHTML = `
        <a href="#dna-web" id="nav-dna-web" class="nav-item w-full flex items-center justify-between gap-2 px-4 py-3 rounded-lg transition-colors text-slate-300 hover:bg-[#1f2333] hover:text-white">
          <span class="flex items-center gap-3">
            <i class="fa-solid fa-globe w-4 text-center text-sm"></i>
            <span style="font-size:15px;font-weight:800;letter-spacing:0.04em;">DNA WEB</span>
          </span>
          <i id="dna-web-chevron" class="fa-solid fa-chevron-down text-[11px]"></i>
        </a>
        <div id="dna-web-submenu" class="mt-1 ml-6 pl-3 border-l border-[#2a2e3f] space-y-0.5"></div>
      `;
      nav.appendChild(group);

      const parentLink = document.getElementById("nav-dna-web");
      parentLink.addEventListener("click", (e) => {
        e.preventDefault();
        if (!activeSection) {
          openDnaWebSection("dashboard");
        } else {
          expanded = !expanded;
          renderSubmenu();
        }
      });
    } else if (!nav.contains(group)) {
      nav.appendChild(group);
    }

    const sub = document.getElementById("dna-web-submenu");
    const chev = document.getElementById("dna-web-chevron");
    if (chev) chev.style.transform = expanded ? "rotate(0deg)" : "rotate(-90deg)";
    if (!sub) return;
    sub.style.display = expanded ? "block" : "none";

    const newHtml = SECTIONS.map((sec) => {
      const isAct = activeSection === sec.id;
      return `<a href="#dna-web-${sec.id}" data-dna-web-sec="${sec.id}" class="block px-3 py-1.5 rounded-md text-xs transition-colors ${isAct ? "bg-blue-600/20 text-blue-400 font-semibold" : "text-slate-400 hover:bg-[#1f2333] hover:text-slate-200"}">${sec.label}</a>`;
    }).join("");

    if (sub.innerHTML !== newHtml) {
      sub.innerHTML = newHtml;
      sub.querySelectorAll("a[data-dna-web-sec]").forEach((link) => {
        link.addEventListener("click", (e) => {
          e.preventDefault();
          openDnaWebSection(link.getAttribute("data-dna-web-sec"));
        });
      });
    }
  }

  function hookHubNavigation() {
    document.addEventListener("click", (e) => {
      const link = e.target.closest("#sidebar-nav a.nav-item");
      if (!link) return;
      if (link.id === "nav-dna-web" || link.closest("#dna-web-menu-group")) return;
      closeDnaWebSection();
    }, true);
  }

  function init() {
    ensureHostContainer();
    hookHubNavigation();
    renderSubmenu();

    const observer = new MutationObserver(() => {
      if (document.getElementById("sidebar-nav") && !document.getElementById("dna-web-menu-group")) {
        renderSubmenu();
      }
    });
    observer.observe(document.body || document.documentElement, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  window.DNAWebMenu = { open: openDnaWebSection, close: closeDnaWebSection, refresh: renderSubmenu };
})();


  function currentHubThemePayload() {
    const attrTheme = document.documentElement.getAttribute("data-theme");
    const isLight = attrTheme === "light" || document.body?.classList.contains("theme-light");
    const theme = isLight ? "light" : "dark";
    const accent = window.settingsState?.appearance?.accentColor || localStorage.getItem("dna_hub_accent") || "gold";
    return { type: "dna-hub-theme", theme, accent };
  }

  window.pushThemeToIframe = function pushThemeToIframe() {
    const iframe = document.getElementById("dna-web-iframe");
    if (!iframe) return;
    const payload = currentHubThemePayload();
    iframe.style.background = payload.theme === "light" ? "#f8fafc" : "#070b12";
    if (iframe.contentWindow) {
      try {
        iframe.contentWindow.postMessage(payload, "*");
      } catch (e) {}
    }
  }

  window.addEventListener("message", (ev) => {
    if (ev?.data?.type === "dna-web-ready") pushThemeToIframe();
  });
  setInterval(pushThemeToIframe, 3000);
