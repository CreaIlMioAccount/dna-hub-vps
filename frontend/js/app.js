const state = {
  filter: "all",
  query: "",
  domains: [],
  selectedId: null,
  detailTab: "generale",
  kpis: { total: 0, online: 0, offline: 0, ssl_valid: 0, expiring: 0, expired: 0 },
  activities: [],
  showAddForm: false,
  activeSection: (new URLSearchParams(window.location.search).get("section") || "dashboard"),
};

const TABS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "domini", label: "Domini" },
  { id: "seo", label: "SEO" },
  { id: "analytics", label: "Analytics" },
  { id: "performance", label: "Performance" },
  { id: "sicurezza", label: "Sicurezza" },
  { id: "social", label: "Social" },
  { id: "ai-insights", label: "AI Insights" },
];

state.modulesData = state.modulesData || null;
state.globalToast = state.globalToast || "";

async function fetchModules() {
  try {
    const res = await fetch("/api/modules");
    if (res.ok) {
      state.modulesData = await res.json();
      render();
    }
  } catch (e) {
    console.warn("Modulo backend non raggiungibile, uso dati locali", e);
  }
}

async function refreshAllModules() {
  try {
    const res = await fetch("/api/modules/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({})
    });
    if (res.ok) {
      const out = await res.json();
      if (out.data) state.modulesData = out.data;
      state.globalToast = `Dati aggiornati alle ${out.updated_at || "adesso"}.`;
      render();
    }
  } catch (e) {
    console.error(e);
  }
}

async function fixSecuritySite(siteId, action) {
  try {
    const res = await fetch(`/api/sicurezza/${encodeURIComponent(siteId)}/fix`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action })
    });
    if (res.ok) {
      const out = await res.json();
      if (out.data) state.modulesData = out.data;
      state.globalToast = `Intervento di sicurezza (${action.toUpperCase()}) completato su ${siteId}.`;
      render();
    }
  } catch (e) {
    console.error(e);
  }
}

async function fetchDomains() {
  const params = new URLSearchParams({
    filter_type: state.filter,
    q: state.query,
  });
  const res = await fetch(`/api/domains?${params.toString()}`);
  const data = await res.json();
  state.kpis = data.kpis;
  state.domains = data.domains;
  state.activities = data.activities || [];
  if (!state.selectedId && state.domains.length > 0) {
    state.selectedId = state.domains[0].id;
  } else if (state.selectedId && !state.domains.some(d => d.id === state.selectedId) && state.domains.length > 0) {
    state.selectedId = state.domains[0].id;
  }
  render();
}

function getSelectedDomain() {
  return state.domains.find(d => d.id === state.selectedId) || state.domains[0] || null;
}


const DNA_WEB_INFO_TEXTS = {
  "DNA Web": "Suite integrata per monitorare domini, certificati SSL, SEO, analytics, performance, sicurezza e attività social.",
  "Dashboard": "Panoramica generale di domini, stato SSL, traffico, SEO, performance e alert principali.",
  "Domini": "Elenco domini registrati e configurati, stato online/offline, scadenze, provider e dettagli DNS/SSL.",
  "SEO": "Analisi indicizzazione, punteggio SEO, criticità on-page e parole chiave monitorate.",
  "Analytics": "Metriche di traffico web, visitatori, sessioni, pagine viste, dispositivi e provenienza.",
  "Performance": "Tempi di caricamento, velocità media, stato siti e interventi consigliati sulle risorse.",
  "Sicurezza": "Livello di protezione, validità SSL, stato backup, configurazione DNS e avvisi critici.",
  "Social": "Andamento follower, engagement e prestazioni dei canali e post monitorati.",
  "AI Insights": "Sintesi e raccomandazioni operative su traffico, SEO, prestazioni e scadenze."
};

function renderInfoSvg(label, customDesc) {
  const desc = customDesc || DNA_WEB_INFO_TEXTS[label] || ("Informazioni sulla sezione " + label + " di DNA Web.");
  const attrTitle = String(label).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const attrDesc = String(desc).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  return `<button type="button" class="dna-info-btn" title="Informazioni su ${attrTitle}" aria-label="Informazioni su ${attrTitle}" data-info-title="${attrTitle}" data-info-desc="${attrDesc}" onclick="event.stopPropagation(); window.openDnaWebInfoModal(this)"><svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="8" stroke="currentColor" stroke-width="1.6"/><path d="M10 9v5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="10" cy="6.2" r="1.05" fill="currentColor"/></svg></button>`;
}

function ensureDnaWebInfoModal() {
  let backdrop = document.getElementById("dna-web-info-backdrop");
  if (backdrop) return backdrop;
  backdrop = document.createElement("div");
  backdrop.id = "dna-web-info-backdrop";
  backdrop.className = "dna-info-backdrop";
  backdrop.innerHTML = `
    <div class="dna-info-card" role="dialog" aria-modal="true" aria-labelledby="dna-web-info-title">
      <div class="dna-info-card-head">
        <div class="dna-info-card-title" id="dna-web-info-title"></div>
        <button type="button" class="dna-info-close" id="dna-web-info-close">Chiudi</button>
      </div>
      <div class="dna-info-card-body" id="dna-web-info-desc"></div>
    </div>
  `;
  backdrop.addEventListener("click", (ev) => {
    if (ev.target === backdrop) closeDnaWebInfoModal();
  });
  document.body.appendChild(backdrop);
  document.getElementById("dna-web-info-close").addEventListener("click", closeDnaWebInfoModal);
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") closeDnaWebInfoModal();
  });
  return backdrop;
}

window.openDnaWebInfoModal = function(btn) {
  if (!btn) return;
  const backdrop = ensureDnaWebInfoModal();
  const titleEl = document.getElementById("dna-web-info-title");
  const descEl = document.getElementById("dna-web-info-desc");
  if (titleEl) titleEl.textContent = btn.getAttribute("data-info-title") || "Informazioni";
  if (descEl) descEl.textContent = btn.getAttribute("data-info-desc") || "";
  backdrop.classList.add("open");
};

function closeDnaWebInfoModal() {
  const backdrop = document.getElementById("dna-web-info-backdrop");
  if (backdrop) backdrop.classList.remove("open");
}

function renderTopTabs() {
  return TABS.map(t => `
    <button class="tab-btn ${state.activeSection === t.id ? "active" : ""}" onclick="selectSection('${t.id}')">
      <span>${t.label}</span>${renderInfoSvg(t.label)}
    </button>
  `).join("");
}

function renderKpis() {
  const k = state.kpis;
  const pctOnline = k.total ? ((k.online / k.total) * 100).toFixed(1).replace(".", ",") : "0,0";
  const pctSsl = k.total ? ((k.ssl_valid / k.total) * 100).toFixed(1).replace(".", ",") : "0,0";
  return `
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Domini Totali</div>
        <div class="kpi-value">${k.total}</div>
        <div class="kpi-sub">Attivi in DNA Web</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Online</div>
        <div class="kpi-value">${k.online} <span style="font-size:14px;color:var(--muted);font-weight:500">/ ${k.total}</span></div>
        <div class="kpi-sub">${pctOnline}%</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">SSL Validi</div>
        <div class="kpi-value">${k.ssl_valid}</div>
        <div class="kpi-sub">${pctSsl}%</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">In Scadenza</div>
        <div class="kpi-value" style="color:#fbbf24">${k.expiring}</div>
        <div class="kpi-sub warn">Entro 45 giorni</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Scaduti</div>
        <div class="kpi-value" style="color:#f87171">${k.expired}</div>
        <div class="kpi-sub muted">Nessuna scadenza</div>
      </div>
    </div>
  `;
}

function renderAddForm() {
  if (!state.showAddForm) return "";
  return `
    <form class="add-form" onsubmit="submitNewDomain(event)">
      <input class="mini-input" id="newName" placeholder="Nome (es. Portale)" required />
      <input class="mini-input" id="newDomain" placeholder="Dominio (es. app.dnainformatica.com)" required />
      <input class="mini-input" id="newProvider" placeholder="Provider" value="Aruba" />
      <div style="display:flex;gap:6px;">
        <input class="mini-input" id="newExpires" type="date" value="2027-06-30" style="flex:1" />
        <button class="btn-primary" type="submit">Salva</button>
      </div>
    </form>
  `;
}

function renderTable() {
  const rows = state.domains.map((d, idx) => {
    const sel = getSelectedDomain();
    const isSel = sel && sel.id === d.id;
    return `
      <tr class="dom-row ${isSel ? "selected" : ""}" onclick="selectDomain(${d.id})">
        <td>${idx + 1}</td>
        <td style="font-weight:600">${escapeHtml(d.name)}</td>
        <td><span style="color:#60a5fa">${escapeHtml(d.domain)}</span></td>
        <td><span class="badge provider">${escapeHtml(d.provider)}</span></td>
        <td>${escapeHtml(d.hosting)}</td>
        <td style="color:#34d399;font-weight:700">${d.ssl_valid ? "✓" : "✕"}</td>
        <td>${escapeHtml(d.expires_at)}</td>
        <td>
          <span class="badge ${d.status === "Online" ? "online" : "offline"}">
            ${escapeHtml(d.status)}
          </span>
        </td>
        <td onclick="event.stopPropagation()">
          <button class="btn-secondary" title="Verifica live" onclick="runDomainCheck(${d.id})">↻</button>
          <button class="btn-secondary" title="Elimina" onclick="removeDomain(${d.id})">✕</button>
        </td>
      </tr>
    `;
  }).join("");

  return `
    <div class="panel">
      <div class="toolbar">
        <div class="filter-pills">
          <button class="pill ${state.filter === "all" ? "active" : ""}" onclick="setFilter('all')">Tutti i Domini ${state.kpis.total}</button>
          <button class="pill ${state.filter === "online" ? "active" : ""}" onclick="setFilter('online')">Online ${state.kpis.online}</button>
          <button class="pill ${state.filter === "offline" ? "active" : ""}" onclick="setFilter('offline')">Offline ${state.kpis.offline}</button>
          <button class="pill ${state.filter === "expiring" ? "active" : ""}" onclick="setFilter('expiring')">In Scadenza ${state.kpis.expiring}</button>
        </div>
        <div class="toolbar-right">
          <input class="search-input" placeholder="Cerca dominio, nome o provider..." value="${escapeHtml(state.query)}" id="dna-domini-search" oninput="handleLiveSearch(setQuery, this.value, this)" />
          <button class="btn-primary" onclick="toggleAddForm()">+ Dominio</button>
        </div>
      </div>
      ${renderAddForm()}
      <div style="overflow-x:auto">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Nome</th>
              <th>Dominio</th>
              <th>Provider</th>
              <th>Hosting</th>
              <th>SSL</th>
              <th>Scadenza</th>
              <th>Stato</th>
              <th>Azioni</th>
            </tr>
          </thead>
          <tbody>
            ${rows || `<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:18px">Nessun dominio trovato</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderDetail() {
  const d = getSelectedDomain();
  if (!d) {
    return `<div class="panel"><div class="detail-sub">Seleziona un dominio per visualizzare i dettagli.</div></div>`;
  }

  let bodyHtml = "";
  if (state.detailTab === "generale") {
    bodyHtml = `
      <div class="kv-list">
        <div class="kv-row"><span class="kv-k">Provider</span><span class="kv-v">${escapeHtml(d.provider)}</span></div>
        <div class="kv-row"><span class="kv-k">Hosting</span><span class="kv-v">${escapeHtml(d.hosting)}</span></div>
        <div class="kv-row"><span class="kv-k">VPS Collegata</span><span class="kv-v link">${escapeHtml(d.vps)}</span></div>
        <div class="kv-row"><span class="kv-k">Repository</span><span class="kv-v link">${escapeHtml(d.repo)}</span></div>
        <div class="kv-row"><span class="kv-k">Scadenza Dominio</span><span class="kv-v ok">${escapeHtml(d.expires_at)} (${d.days_left} giorni)</span></div>
        <div class="kv-row"><span class="kv-k">Certificato SSL</span><span class="kv-v ok">${d.ssl_valid ? `Valido (${escapeHtml(d.ssl_issuer || "Let's Encrypt")})` : "Non rilevato"}</span></div>
        <div class="kv-row"><span class="kv-k">DNS</span><span class="kv-v ok">✓ ${escapeHtml(d.dns_status)}</span></div>
      </div>
    `;
  } else if (state.detailTab === "dns") {
    bodyHtml = `
      <div class="kv-list">
        ${(d.dns_records || []).map(r => `
          <div class="kv-row"><span class="kv-k">${escapeHtml(r.type)} · ${escapeHtml(r.host)}</span><span class="kv-v">${escapeHtml(r.value)}</span></div>
        `).join("")}
      </div>
    `;
  } else if (state.detailTab === "ssl") {
    bodyHtml = `
      <div class="kv-list">
        <div class="kv-row"><span class="kv-k">Stato HTTPS</span><span class="kv-v ok">${d.ssl_valid ? "Attivo" : "Da verificare"}</span></div>
        <div class="kv-row"><span class="kv-k">Autorità</span><span class="kv-v">${escapeHtml(d.ssl_issuer || "Let's Encrypt")}</span></div>
        <div class="kv-row"><span class="kv-k">Scadenza</span><span class="kv-v">${escapeHtml(d.expires_at)}</span></div>
      </div>
    `;
  } else {
    bodyHtml = `
      <div class="kv-list">
        <div class="kv-row"><span class="kv-k">Dominio</span><span class="kv-v">${escapeHtml(d.domain)}</span></div>
        <div class="kv-row"><span class="kv-k">Servizio</span><span class="kv-v">DNA Web (:8002)</span></div>
      </div>
    `;
  }

  return `
    <div class="panel">
      <div class="detail-header">
        <div>
          <div class="detail-sub">Dettaglio Dominio</div>
          <div class="detail-title" style="margin-top:4px">${escapeHtml(d.domain)}</div>
          <div class="detail-sub">${escapeHtml(d.name)}</div>
        </div>
        <span class="badge ${d.status === "Online" ? "online" : "offline"}">${escapeHtml(d.status)}</span>
      </div>

      <div class="subtabs">
        ${["generale", "dns", "ssl", "whois", "collegamenti"].map(tab => `
          <div class="subtab ${state.detailTab === tab ? "active" : ""}" onclick="setDetailTab('${tab}')">
            ${tab.charAt(0).toUpperCase() + tab.slice(1)}
          </div>
        `).join("")}
      </div>

      ${bodyHtml}

      <div class="detail-actions">
        <a class="btn-secondary" style="text-decoration:none" href="https://${escapeHtml(d.domain)}" target="_blank">Apri Sito ↗</a>
        <button class="btn-secondary" onclick="setDetailTab('dns')">Gestisci DNS</button>
        <button class="btn-secondary" style="color:#34d399;border-color:rgba(16,185,129,0.35)" onclick="runDomainCheck(${d.id})">↻ Verifica SSL / Stato</button>
      </div>
    </div>
  `;
}

function renderBottomRow() {
  const d = getSelectedDomain();
  const archNodes = (d && d.architecture) ? d.architecture : ["Internet", "DNS", "VPS 01", "Nginx", "DNA Web"];
  const accents = ["", "accent-blue", "", "accent-blue", "accent-green", "accent-purple", ""];

  const k = state.kpis;
  const pct = k.total ? Math.round((k.ssl_valid / k.total) * 100) : 0;

  return `
    <div class="bottom-grid">
      <div class="panel">
        <div style="font-weight:700;font-size:14px">Architettura del Dominio</div>
        <div class="detail-sub">${d ? escapeHtml(d.domain) : ""}</div>
        <div class="arch-flow">
          ${archNodes.map((node, i) => `
            <div class="arch-node ${accents[i % accents.length]}">${escapeHtml(node)}</div>
            ${i < archNodes.length - 1 ? `<span style="color:var(--muted)">→</span>` : ""}
          `).join("")}
        </div>
      </div>

      <div class="panel">
        <div style="font-weight:700;font-size:14px">Certificati SSL</div>
        <div class="ssl-box">
          <div class="donut" style="background: conic-gradient(#10b981 ${pct * 3.6}deg, #1e293b 0deg)">
            <div class="donut-inner">${pct}%</div>
          </div>
          <div class="kv-list" style="flex:1">
            <div class="kv-row"><span class="kv-k" style="color:#34d399">● Validi</span><span class="kv-v">${k.ssl_valid}</span></div>
            <div class="kv-row"><span class="kv-k" style="color:#fbbf24">● In Scadenza</span><span class="kv-v">${k.expiring}</span></div>
            <div class="kv-row"><span class="kv-k" style="color:#f87171">● Scaduti</span><span class="kv-v">${k.expired}</span></div>
          </div>
        </div>
      </div>

      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
          <span style="font-weight:700;font-size:14px">Attività Recenti</span>
          <span class="detail-sub" style="color:#60a5fa">Live</span>
        </div>
        ${state.activities.map(a => `
          <div class="act-item">
            <div>
              <div class="act-title">${escapeHtml(a.title)}</div>
              <div class="act-sub">${escapeHtml(a.target)}</div>
            </div>
            <div class="act-time">${escapeHtml(a.time)}</div>
          </div>
        `).join("")}
      </div>
    </div>
  `;
}


const SEO_SITES = [
  {
    id: "dna-informatica",
    name: "DNA Informatica",
    badge: "N",
    domain: "dnainformatica.com",
    status: "Online",
    score: 91,
    indexed_str: "142 / 142",
    keywords_count: 34,
    errors_count: 1,
    trend: "up",
    last_check: "11/12/2026 10:24",
    pages_total: 142,
    pages_indexed: 142,
    sitemap: "/sitemap.xml",
    robots: "/robots.txt",
    top_keywords: [
      { kw: "realizzazione siti web", pos: "Pos. 4", delta: "+2", cls: "ok" },
      { kw: "software gestionale", pos: "Pos. 7", delta: "+3", cls: "ok" },
      { kw: "sviluppo applicazioni web", pos: "Pos. 11", delta: "+1", cls: "ok" },
      { kw: "digitalizzazione aziende", pos: "Pos. 13", delta: "+4", cls: "ok" },
      { kw: "assistenza informatica", pos: "Pos. 15", delta: "=", cls: "" },
    ]
  },
  {
    id: "dna-hub",
    name: "DNA Hub",
    badge: "H",
    domain: "hub.dnainformatica.com",
    status: "Online",
    score: 89,
    indexed_str: "58 / 58",
    keywords_count: 21,
    errors_count: 1,
    trend: "up",
    last_check: "11/12/2026 10:20",
    pages_total: 58,
    pages_indexed: 58,
    sitemap: "/sitemap.xml",
    robots: "/robots.txt",
    top_keywords: [
      { kw: "control room vps", pos: "Pos. 3", delta: "+1", cls: "ok" },
      { kw: "monitoraggio servizi web", pos: "Pos. 6", delta: "+2", cls: "ok" },
      { kw: "gestione ssl nginx", pos: "Pos. 9", delta: "=", cls: "" },
      { kw: "dashboard infrastruttura", pos: "Pos. 12", delta: "+3", cls: "ok" },
      { kw: "deploy automatico vps", pos: "Pos. 14", delta: "+1", cls: "ok" },
    ]
  },
  {
    id: "archivio-libri",
    name: "Archivio Libri",
    badge: "A",
    domain: "archivio-libri.dnainformatica.com",
    status: "Online",
    score: 88,
    indexed_str: "96 / 97",
    keywords_count: 52,
    errors_count: 2,
    trend: "up",
    last_check: "11/12/2026 10:15",
    pages_total: 97,
    pages_indexed: 96,
    sitemap: "/sitemap.xml",
    robots: "/robots.txt",
    top_keywords: [
      { kw: "catalogo libri digitale", pos: "Pos. 5", delta: "+2", cls: "ok" },
      { kw: "archivio volumi online", pos: "Pos. 8", delta: "+1", cls: "ok" },
      { kw: "schede bibliografiche", pos: "Pos. 10", delta: "=", cls: "" },
      { kw: "ricerca testi storici", pos: "Pos. 13", delta: "+2", cls: "ok" },
      { kw: "gestione biblioteca web", pos: "Pos. 16", delta: "-1", cls: "warn" },
    ]
  },
  {
    id: "la-pompeiana-2",
    name: "La Pompeiana 2",
    badge: "L",
    domain: "lapompeiana2.it",
    status: "Online",
    score: 72,
    indexed_str: "47 / 49",
    keywords_count: 18,
    errors_count: 4,
    trend: "down",
    last_check: "11/12/2026 09:58",
    pages_total: 49,
    pages_indexed: 47,
    sitemap: "/sitemap.xml",
    robots: "/robots.txt",
    top_keywords: [
      { kw: "ristorante pompei", pos: "Pos. 6", delta: "-1", cls: "warn" },
      { kw: "cucina tipica campana", pos: "Pos. 9", delta: "+1", cls: "ok" },
      { kw: "menu pizzeria pompei", pos: "Pos. 12", delta: "-2", cls: "warn" },
      { kw: "prenotazione tavolo pompei", pos: "Pos. 14", delta: "=", cls: "" },
      { kw: "specialita locali", pos: "Pos. 18", delta: "+1", cls: "ok" },
    ]
  },
  {
    id: "area-clienti",
    name: "Area Clienti",
    badge: "C",
    domain: "clienti.dnainformatica.com",
    status: "Online",
    score: 86,
    indexed_str: "36 / 36",
    keywords_count: 12,
    errors_count: 1,
    trend: "up",
    last_check: "11/12/2026 09:45",
    pages_total: 36,
    pages_indexed: 36,
    sitemap: "/sitemap.xml",
    robots: "/robots.txt",
    top_keywords: [
      { kw: "portale clienti supporto", pos: "Pos. 4", delta: "+3", cls: "ok" },
      { kw: "ticket assistenza tecnica", pos: "Pos. 7", delta: "+1", cls: "ok" },
      { kw: "documenti e fatture online", pos: "Pos. 10", delta: "=", cls: "" },
      { kw: "accesso riservato clienti", pos: "Pos. 12", delta: "+2", cls: "ok" },
      { kw: "stato pratiche web", pos: "Pos. 15", delta: "+1", cls: "ok" },
    ]
  }
];

state.seoTab = state.seoTab || "siti";
state.seoQuery = state.seoQuery || "";
state.seoSelectedId = state.seoSelectedId || SEO_SITES[0].id;
state.seoDetailTab = state.seoDetailTab || "panoramica";

function getSelectedSeoSite() {
  return SEO_SITES.find(s => s.id === state.seoSelectedId) || SEO_SITES[0];
}

function selectSeoSite(id) {
  state.seoSelectedId = id;
  render();
}

function setSeoTab(tab) {
  state.seoTab = tab;
  render();
}

function setSeoQuery(q) {
  state.seoQuery = q;
  render();
}

function setSeoDetailTab(tab) {
  state.seoDetailTab = tab;
  render();
}

function renderSeoSection() {
  const q = (state.seoQuery || "").trim().toLowerCase();
  const filtered = SEO_SITES.filter(s =>
    !q ||
    s.name.toLowerCase().includes(q) ||
    s.domain.toLowerCase().includes(q)
  );
  const sel = getSelectedSeoSite();

  const scoreColor = (sc) => sc >= 85 ? "#34d399" : (sc >= 75 ? "#fbbf24" : "#f87171");
  const scoreBg = (sc) => sc >= 85 ? "rgba(16,185,129,0.16)" : (sc >= 75 ? "rgba(251,191,36,0.16)" : "rgba(248,113,113,0.16)");

  const sortedPerf = [...filtered].sort((a, b) => {
if (state.perfTab === "velocita") return b.speed - a.speed;
if (state.perfTab === "mobile") return b.mobile - a.mobile;
if (state.perfTab === "desktop") return b.desktop - a.desktop;
return 0;
});
const rowsHtml = sortedPerf.map(s => {
    const isSel = s.id === sel.id;
    const trendHtml = s.trend === "up"
      ? `<span style="color:#34d399;font-weight:700">↗</span>`
      : `<span style="color:#f87171;font-weight:700">↘</span>`;
    return `
      <tr class="dom-row ${isSel ? "selected" : ""}" onclick="selectSeoSite('${s.id}')">
        <td>
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="badge provider" style="min-width:26px;text-align:center;font-weight:700">${escapeHtml(s.badge)}</span>
            <span style="font-weight:600">${escapeHtml(s.name)}</span>
          </div>
        </td>
        <td><span style="color:#94a3b8">${escapeHtml(s.domain)}</span></td>
        <td>
          <span style="display:inline-block;padding:2px 9px;border-radius:999px;font-weight:700;font-size:12px;color:${scoreColor(s.score)};background:${scoreBg(s.score)}">
            ${s.score}
          </span>
        </td>
        <td style="color:#34d399;font-weight:600">✓ ${escapeHtml(s.indexed_str)}</td>
        <td style="font-weight:600">${s.keywords_count}</td>
        <td>
          <span style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:999px;font-size:11px;font-weight:700;background:rgba(245,158,11,0.18);color:#fbbf24">
            ${s.errors_count}
          </span>
        </td>
        <td>${trendHtml}</td>
        <td style="color:var(--muted);font-weight:700">•••</td>
      </tr>
    `;
  }).join("");

  let detailBody = "";
  if (state.seoDetailTab === "panoramica") {
    detailBody = `
      <div style="display:flex;align-items:center;gap:14px;margin:14px 0;">
        <div class="donut" style="width:76px;height:76px;background:conic-gradient(#10b981 ${sel.score * 3.6}deg, #1e293b 0deg)">
          <div class="donut-inner" style="width:56px;height:56px;font-size:16px">${sel.score}<span style="display:block;font-size:10px;color:var(--muted);font-weight:500">/ 100</span></div>
        </div>
        <div>
          <div style="display:flex;align-items:center;gap:8px;">
            <span style="font-weight:700;font-size:15px">SEO Score</span>
            <span class="badge online">${sel.score >= 85 ? "Ottimo" : "Da migliorare"}</span>
          </div>
          <div class="detail-sub" style="margin-top:4px">Ultimo controllo: ${escapeHtml(sel.last_check)} ↻</div>
        </div>
      </div>
      <div class="kv-list">
        <div class="kv-row"><span class="kv-k">Pagine totali</span><span class="kv-v">${sel.pages_total}</span></div>
        <div class="kv-row"><span class="kv-k">Pagine indicizzate</span><span class="kv-v">${sel.pages_indexed}</span></div>
        <div class="kv-row"><span class="kv-k">Keyword tracciate</span><span class="kv-v">${sel.keywords_count}</span></div>
        <div class="kv-row"><span class="kv-k">Problemi rilevati</span><span class="kv-v">${sel.errors_count}</span></div>
        <div class="kv-row"><span class="kv-k">Stato indicizzazione</span><span class="kv-v ok">Completa</span></div>
        <div class="kv-row"><span class="kv-k">Sitemap</span><span class="kv-v link">${escapeHtml(sel.sitemap)} ↗</span></div>
        <div class="kv-row"><span class="kv-k">Robots.txt</span><span class="kv-v link">${escapeHtml(sel.robots)} ↗</span></div>
      </div>
    `;
  } else if (state.seoDetailTab === "dettagli") {
    detailBody = `
      <div class="kv-list" style="margin-top:12px">
        <div class="kv-row"><span class="kv-k">Meta Description</span><span class="kv-v ok">Presente</span></div>
        <div class="kv-row"><span class="kv-k">Struttura Heading (H1-H3)</span><span class="kv-v ok">Valida</span></div>
        <div class="kv-row"><span class="kv-k">Canonical Tag</span><span class="kv-v ok">Configurato</span></div>
        <div class="kv-row"><span class="kv-k">OpenGraph / Schema</span><span class="kv-v">Attivo</span></div>
      </div>
    `;
  } else if (state.seoDetailTab === "keyword") {
    detailBody = `
      <div class="kv-list" style="margin-top:12px">
        ${sel.top_keywords.map(k => `
          <div class="kv-row"><span class="kv-k">${escapeHtml(k.kw)}</span><span class="kv-v">${escapeHtml(k.pos)} (${escapeHtml(k.delta)})</span></div>
        `).join("")}
      </div>
    `;
  } else {
    detailBody = `
      <div class="kv-list" style="margin-top:12px">
        <div class="kv-row"><span class="kv-k">Copertura indice</span><span class="kv-v ok">${escapeHtml(sel.indexed_str)}</span></div>
        <div class="kv-row"><span class="kv-k">Sitemap XML</span><span class="kv-v link">${escapeHtml(sel.sitemap)}</span></div>
        <div class="kv-row"><span class="kv-k">Robots.txt</span><span class="kv-v link">${escapeHtml(sel.robots)}</span></div>
      </div>
    `;
  }

  return `
    <div class="section-banner">
      <h2>📊 SEO ${renderInfoSvg("SEO")}</h2>
      <p>Analisi SEO, indicizzazione, keyword e criticità per tutti i siti web gestiti.</p>
    </div>

    <div class="kpi-grid" style="grid-template-columns:repeat(4,minmax(0,1fr))">
      <div class="kpi-card">
        <div class="kpi-label">SEO Score Medio</div>
        <div class="kpi-value">87 <span style="font-size:14px;color:var(--muted);font-weight:500">/ 100</span></div>
        <div class="kpi-sub" style="color:#34d399">↗ +4%</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Domini Indicizzati</div>
        <div class="kpi-value">8 <span style="font-size:14px;color:var(--muted);font-weight:500">/ 8</span></div>
        <div class="kpi-sub" style="color:#34d399">100%</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Keyword Tracciate</div>
        <div class="kpi-value">124</div>
        <div class="kpi-sub" style="color:#34d399">↗ +12%</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Problemi SEO</div>
        <div class="kpi-value">5</div>
        <div class="kpi-sub" style="color:#f87171">↘ -29%</div>
      </div>
    </div>

    <div class="content-grid">
      <div class="panel">
        <div class="toolbar">
          <div class="filter-pills">
            <button class="pill ${state.seoTab === "siti" ? "active" : ""}" onclick="setSeoTab('siti')">Siti Web (8)</button>
            <button class="pill ${state.seoTab === "keyword" ? "active" : ""}" onclick="setSeoTab('keyword')">Keyword</button>
            <button class="pill ${state.seoTab === "problemi" ? "active" : ""}" onclick="setSeoTab('problemi')">Problemi</button>
            <button class="pill ${state.seoTab === "indicizzazione" ? "active" : ""}" onclick="setSeoTab('indicizzazione')">Indicizzazione</button>
          </div>
          <div class="toolbar-right">
            <input class="search-input" placeholder="Cerca sito o dominio..." value="${escapeHtml(state.seoQuery)}" id="dna-seo-search" oninput="handleLiveSearch(setSeoQuery, this.value, this)" />
          </div>
        </div>

        <div style="overflow-x:auto">
          <table>
            <thead>
              <tr>
                <th>Sito / Progetto</th>
                <th>Dominio</th>
                <th>SEO Score</th>
                <th>Indicizzazione</th>
                <th>Keyword</th>
                <th>Errori</th>
                <th>Trend</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || `<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:18px">Nessun sito trovato</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel">
        <div class="detail-header">
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="badge provider" style="font-weight:700">${escapeHtml(sel.badge)}</span>
            <div>
              <div class="detail-title">${escapeHtml(sel.name)}</div>
              <div class="detail-sub">${escapeHtml(sel.domain)} ↗</div>
            </div>
          </div>
          <span class="badge online">${escapeHtml(sel.status)}</span>
        </div>

        <div class="subtabs">
          <div class="subtab ${state.seoDetailTab === "panoramica" ? "active" : ""}" onclick="setSeoDetailTab('panoramica')">Panoramica</div>
          <div class="subtab ${state.seoDetailTab === "dettagli" ? "active" : ""}" onclick="setSeoDetailTab('dettagli')">Dettagli SEO</div>
          <div class="subtab ${state.seoDetailTab === "keyword" ? "active" : ""}" onclick="setSeoDetailTab('keyword')">Keyword</div>
          <div class="subtab ${state.seoDetailTab === "indicizzazione" ? "active" : ""}" onclick="setSeoDetailTab('indicizzazione')">Indicizzazione</div>
        </div>

        ${detailBody}
      </div>
    </div>

    <div class="bottom-grid" style="grid-template-columns:repeat(4,minmax(0,1fr))">
      <div class="panel">
        <div style="font-weight:700;font-size:14px;margin-bottom:10px">⚠️ Problemi SEO (5)</div>
        <div class="kv-list">
          <div class="kv-row"><span class="kv-k">● 3 pagine senza meta description</span><span class="kv-v" style="color:#fbbf24">3 &gt;</span></div>
          <div class="kv-row"><span class="kv-k">● 2 immagini senza attributo ALT</span><span class="kv-v" style="color:#fbbf24">2 &gt;</span></div>
          <div class="kv-row"><span class="kv-k">● 1 errore nella struttura H1</span><span class="kv-v" style="color:#f87171">1 &gt;</span></div>
          <div class="kv-row"><span class="kv-k">● 4 link interrotti (404)</span><span class="kv-v" style="color:#f87171">4 &gt;</span></div>
        </div>
      </div>

      <div class="panel">
        <div style="font-weight:700;font-size:14px;margin-bottom:10px">🔑 Top Keyword <span class="detail-sub">(${escapeHtml(sel.name)})</span></div>
        <div class="kv-list">
          ${sel.top_keywords.map(k => `
            <div class="kv-row">
              <span class="kv-k">${escapeHtml(k.kw)}</span>
              <span class="kv-v"><span class="badge provider">${escapeHtml(k.pos)}</span> <span style="color:${k.cls === "ok" ? "#34d399" : (k.cls === "warn" ? "#f87171" : "var(--muted)")};font-weight:700">${escapeHtml(k.delta)}</span></span>
            </div>
          `).join("")}
        </div>
      </div>

      <div class="panel">
        <div style="font-weight:700;font-size:14px;margin-bottom:10px">🗂️ Indicizzazione</div>
        <div class="ssl-box" style="margin-top:8px">
          <div class="donut" style="width:74px;height:74px;background:conic-gradient(#10b981 360deg, #1e293b 0deg)">
            <div class="donut-inner" style="width:54px;height:54px;font-size:14px">${sel.pages_indexed}<span style="display:block;font-size:9px;color:var(--muted)">Pagine</span></div>
          </div>
          <div class="kv-list" style="flex:1">
            <div class="kv-row"><span class="kv-k" style="color:#34d399">● Indicizzate</span><span class="kv-v">${sel.pages_indexed}</span></div>
            <div class="kv-row"><span class="kv-k">● Escluse</span><span class="kv-v">0</span></div>
            <div class="kv-row"><span class="kv-k" style="color:#f87171">● Errori</span><span class="kv-v">0</span></div>
          </div>
        </div>
      </div>

      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <span style="font-weight:700;font-size:14px">📈 Trend SEO <span class="detail-sub">(ultimi 30 giorni)</span></span>
          <span class="badge online">+4%</span>
        </div>
        <div style="height:120px;border-radius:10px;background:linear-gradient(180deg, rgba(16,185,129,0.16) 0%, rgba(16,185,129,0.01) 100%);border:1px solid var(--border);padding:10px;display:flex;flex-direction:column;justify-content:space-between;">
          <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--muted)">
            <span>95</span><span>+4%</span>
          </div>
          <svg viewBox="0 0 240 60" style="width:100%;height:56px;overflow:visible">
            <polyline fill="none" stroke="#10b981" stroke-width="2.5" points="0,48 45,42 90,34 140,24 190,15 240,8" />
            <circle cx="240" cy="8" r="3.5" fill="#10b981" />
          </svg>
          <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--muted)">
            <span>12 Nov</span><span>19 Nov</span><span>26 Nov</span><span>3 Dic</span><span>11 Dic</span>
          </div>
        </div>
      </div>
    </div>
  `;
}


const ANALYTICS_RANGES = {
  "7d": {
    label: "ultimi 7 giorni",
    points: [3600, 3950, 3800, 4250, 4500, 4720, 4950],
    labels: ["5 Dic", "6 Dic", "7 Dic", "8 Dic", "9 Dic", "10 Dic", "11 Dic"],
    ymax: 6000
  },
  "30d": {
    label: "ultimi 30 giorni",
    points: [2050, 3100, 2950, 3250, 3950, 3550, 4200, 3850, 4550, 4950, 4500, 5020],
    labels: ["12 Nov", "15 Nov", "18 Nov", "21 Nov", "24 Nov", "27 Nov", "30 Nov", "3 Dic", "6 Dic", "9 Dic", "11 Dic", ""],
    ymax: 6000
  },
  "90d": {
    label: "ultimi 90 giorni",
    points: [1400, 1850, 2200, 2600, 3100, 3600, 4100, 4950],
    labels: ["Set", "Ott", "Nov", "Dic", "", "", "", ""],
    ymax: 6000
  },
  "1y": {
    label: "ultimo anno",
    points: [900, 1300, 1750, 2100, 2650, 3200, 3800, 4400, 4950],
    labels: ["Gen", "Mar", "Mag", "Lug", "Set", "Nov", "Dic", "", ""],
    ymax: 6000
  }
};

const ANALYTICS_SITES = [
  {
    id: "dna-informatica",
    name: "DNA Informatica",
    badge: "N",
    domain: "dnainformatica.com",
    status: "Online",
    visitors: 842,
    sessions: 1123,
    pages: 3488,
    bounce: "28,4%",
    avg_time: "3m 42s",
    trend: "↑ +12%",
    trend_ok: true,
    updated: "11/12/2026 10:24",
    panel_visitors: "1.245",
    panel_sessions: "1.892",
    panel_pageviews: "5.438",
    panel_bounce: "28,4%"
  },
  {
    id: "dna-hub",
    name: "DNA Hub",
    badge: "H",
    domain: "hub.dnainformatica.com",
    status: "Online",
    visitors: 217,
    sessions: 331,
    pages: 987,
    bounce: "31,2%",
    avg_time: "2m 58s",
    trend: "↗ +8%",
    trend_ok: true,
    updated: "11/12/2026 10:20",
    panel_visitors: "217",
    panel_sessions: "331",
    panel_pageviews: "987",
    panel_bounce: "31,2%"
  },
  {
    id: "archivio-libri",
    name: "Archivio Libri",
    badge: "A",
    domain: "archivio-libri.dnainformatica.com",
    status: "Online",
    visitors: 145,
    sessions: 268,
    pages: 702,
    bounce: "34,1%",
    avg_time: "2m 37s",
    trend: "↑ +15%",
    trend_ok: true,
    updated: "11/12/2026 10:15",
    panel_visitors: "145",
    panel_sessions: "268",
    panel_pageviews: "702",
    panel_bounce: "34,1%"
  },
  {
    id: "la-pompeiana-2",
    name: "La Pompeiana 2",
    badge: "L",
    domain: "lapompeiana2.it",
    status: "Online",
    visitors: 91,
    sessions: 157,
    pages: 684,
    bounce: "39,8%",
    avg_time: "2m 11s",
    trend: "↓ -6%",
    trend_ok: false,
    updated: "11/12/2026 09:58",
    panel_visitors: "91",
    panel_sessions: "157",
    panel_pageviews: "684",
    panel_bounce: "39,8%"
  }
];

state.analyticsRange = state.analyticsRange || "30d";
state.analyticsSiteId = state.analyticsSiteId || ANALYTICS_SITES[0].id;
state.analyticsDetailTab = state.analyticsDetailTab || "panoramica";

function setAnalyticsRange(r) {
  state.analyticsRange = r;
  render();
}

function selectAnalyticsSite(id) {
  state.analyticsSiteId = id;
  render();
}

function setAnalyticsDetailTab(tab) {
  state.analyticsDetailTab = tab;
  render();
}

function renderAnalyticsSection() {
  const sitesList = (typeof state !== "undefined" && state.modulesData && state.modulesData.analytics && Array.isArray(state.modulesData.analytics.sites) && state.modulesData.analytics.sites.length)
    ? state.modulesData.analytics.sites
    : (typeof ANALYTICS_SITES !== "undefined" ? ANALYTICS_SITES : []);
  const sel = sitesList.find(s => s.id === state.analyticsSiteId) || sitesList[0] || {
    id: "dna-informatica", name: "DNA Informatica", domain: "dnainformatica.com",
    panel_visitors: "1.245", panel_sessions: "1.892", panel_pageviews: "5.438", panel_bounce: "28,4%", pages_per_session: "2,87"
  };
  const srcMix = sel.sources || { google: "72,1%", direct: "14,3%", social: "9,2%", referral: "4,4%" };
  const devMix = sel.devices || { desktop: "58,0%", mobile: "37,0%", tablet: "5,0%" };
  const topPagesList = sel.top_pages || [["/ (Home)", "1.842", 100], ["/servizi", "972", 53], ["/contatti", "611", 33], ["/chi-siamo", "488", 26], ["/progetti", "356", 19]];
  const countriesList = sel.countries || [["🇮🇹 Italia", "83,1%", 83], ["🇩🇪 Germania", "7,0%", 18], ["🇫🇷 Francia", "5,0%", 14], ["🌐 Altri", "4,9%", 13]];
  const rng = ANALYTICS_RANGES[state.analyticsRange] || ANALYTICS_RANGES["30d"];

  const w = 680;
  const h = 175;
  const padX = 12;
  const padY = 14;
  const maxVal = rng.ymax;
  const stepX = (w - padX * 2) / Math.max(1, rng.points.length - 1);

  const coords = rng.points.map((val, idx) => {
    const x = padX + idx * stepX;
    const y = h - padY - ((Math.min(val, maxVal) / maxVal) * (h - padY * 2));
    return [x.toFixed(1), y.toFixed(1)];
  });

  const linePts = coords.map(c => c.join(",")).join(" ");
  const areaPts = `${padX},${h - padY} ` + linePts + ` ${coords[coords.length - 1][0]},${h - padY}`;
  const lastPt = coords[coords.length - 1];

  const rowsHtml = sitesList.map(s => {
    const isSel = s.id === sel.id;
    return `
      <tr class="dom-row ${isSel ? "selected" : ""}" onclick="selectAnalyticsSite('${s.id}')">
        <td>
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="badge provider" style="min-width:26px;text-align:center;font-weight:700">${escapeHtml(s.badge)}</span>
            <span style="font-weight:600">${escapeHtml(s.name)}</span>
          </div>
        </td>
        <td><span style="color:#94a3b8">${escapeHtml(s.domain)}</span></td>
        <td style="font-weight:700">${s.visitors}</td>
        <td>${s.sessions}</td>
        <td>${s.pages}</td>
        <td>${escapeHtml(s.bounce)}</td>
        <td>${escapeHtml(s.avg_time)}</td>
        <td>
          <span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:${s.trend_ok ? "rgba(16,185,129,0.16)" : "rgba(248,113,113,0.16)"};color:${s.trend_ok ? "#34d399" : "#f87171"}">
            ${escapeHtml(s.trend)}
          </span>
        </td>
        <td style="color:var(--muted);font-weight:700">•••</td>
      </tr>
    `;
  }).join("");

  let detailBody = "";
  if (state.analyticsDetailTab === "panoramica") {
    detailBody = `
      <div style="display:flex;align-items:center;gap:16px;margin:14px 0;">
        <div class="donut" style="width:92px;height:92px;background:conic-gradient(#10b981 260deg, #1e293b 0deg)">
          <div class="donut-inner" style="width:68px;height:68px;font-size:17px">${escapeHtml(sel.panel_visitors)}<span style="display:block;font-size:10px;color:var(--muted);font-weight:500">Visitatori</span></div>
        </div>
        <div class="kv-list" style="flex:1">
          <div class="kv-row"><span class="kv-k">Sessioni</span><span class="kv-v">${escapeHtml(sel.panel_sessions)}</span></div>
          <div class="kv-row"><span class="kv-k">Pagine viste</span><span class="kv-v">${escapeHtml(sel.panel_pageviews)}</span></div>
          <div class="kv-row"><span class="kv-k">Tempo medio</span><span class="kv-v">${escapeHtml(sel.avg_time)}</span></div>
          <div class="kv-row"><span class="kv-k">Bounce rate</span><span class="kv-v">${escapeHtml(sel.panel_bounce)}</span></div>
        </div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;padding-top:10px;border-top:1px solid var(--border);font-size:12px;color:var(--muted)">
        <span>🕒 Ultimo aggiornamento</span>
        <span style="color:#e2e8f0;font-weight:600">${escapeHtml(sel.updated)} ↻</span>
      </div>
    `;
  } else if (state.analyticsDetailTab === "traffico") {
    detailBody = `
      <div class="kv-list" style="margin-top:12px">
        <div class="kv-row"><span class="kv-k">Ricerca organica</span><span class="kv-v ok">72,1%</span></div>
        <div class="kv-row"><span class="kv-k">Accesso diretto</span><span class="kv-v">14,3%</span></div>
        <div class="kv-row"><span class="kv-k">Social network</span><span class="kv-v">9,2%</span></div>
        <div class="kv-row"><span class="kv-k">Referral esterni</span><span class="kv-v">4,4%</span></div>
      </div>
    `;
  } else if (state.analyticsDetailTab === "comportamento") {
    detailBody = `
      <div class="kv-list" style="margin-top:12px">
        <div class="kv-row"><span class="kv-k">Pagine per sessione</span><span class="kv-v">2,87</span></div>
        <div class="kv-row"><span class="kv-k">Tempo medio</span><span class="kv-v ok">${escapeHtml(sel.avg_time)}</span></div>
        <div class="kv-row"><span class="kv-k">Bounce rate</span><span class="kv-v">${escapeHtml(sel.panel_bounce)}</span></div>
      </div>
    `;
  } else {
    detailBody = `
      <div class="kv-list" style="margin-top:12px">
        <div class="kv-row"><span class="kv-k">Desktop</span><span class="kv-v ok">58,0%</span></div>
        <div class="kv-row"><span class="kv-k">Mobile</span><span class="kv-v">37,0%</span></div>
        <div class="kv-row"><span class="kv-k">Tablet</span><span class="kv-v">5,0%</span></div>
      </div>
    `;
  }

  return `
    <div class="section-banner">
      <h2>📊 Analytics ${renderInfoSvg("Analytics")}</h2>
      <p>Analisi del traffico, del comportamento degli utenti e delle performance dei siti web.</p>
    </div>

    <div class="kpi-grid" style="grid-template-columns:repeat(4,minmax(0,1fr))">
      <div class="kpi-card">
        <div class="kpi-label">Visitatori Oggi</div>
        <div class="kpi-value">1.245 <span class="badge online" style="margin-left:8px;font-size:11px">↑ +12%</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Sessioni</div>
        <div class="kpi-value">1.892 <span class="badge online" style="margin-left:8px;font-size:11px">↑ +9%</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Pagine Visitate</div>
        <div class="kpi-value">5.438 <span class="badge online" style="margin-left:8px;font-size:11px">↑ +16%</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Tempo Medio</div>
        <div class="kpi-value">3m 42s <span class="badge online" style="margin-left:8px;font-size:11px">↑ +8%</span></div>
      </div>
    </div>

    <div class="content-grid" style="grid-template-columns:1.65fr 1fr">
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:10px">
          <div>
            <span style="font-weight:700;font-size:15px">📈 Traffico</span>
            <span class="detail-sub" style="margin-left:6px">(${escapeHtml(rng.label)})</span>
          </div>
          <div class="filter-pills">
            ${[
              ["7d", "7 giorni"],
              ["30d", "30 giorni"],
              ["90d", "90 giorni"],
              ["1y", "1 anno"]
            ].map(([k, lbl]) => `
              <button class="pill ${state.analyticsRange === k ? "active" : ""}" onclick="setAnalyticsRange('${k}')">${lbl}</button>
            `).join("")}
          </div>
        </div>

        <div style="display:grid;grid-template-columns:46px 1fr;gap:8px;align-items:stretch">
          <div style="display:flex;flex-direction:column;justify-content:space-between;font-size:11px;color:var(--muted);padding:10px 0">
            <span>6.000</span>
            <span>5.000</span>
            <span>4.000</span>
            <span>3.000</span>
            <span>2.000</span>
            <span>1.000</span>
            <span>0</span>
          </div>
          <div style="border-left:1px solid var(--border);border-bottom:1px solid var(--border);padding:6px 4px 0 6px;">
            <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:175px;display:block;overflow:visible">
              <defs>
                <linearGradient id="dnaTrafficGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.38" />
                  <stop offset="100%" stop-color="#3b82f6" stop-opacity="0.02" />
                </linearGradient>
              </defs>
              <polygon points="${areaPts}" fill="url(#dnaTrafficGrad)" />
              <polyline fill="none" stroke="#3b82f6" stroke-width="2.5" points="${linePts}" />
              <circle cx="${lastPt[0]}" cy="${lastPt[1]}" r="4.5" fill="#60a5fa" stroke="#fff" stroke-width="1.5" />
            </svg>
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--muted);margin-top:6px;padding-left:54px">
          ${rng.labels.filter(Boolean).map(l => `<span>${escapeHtml(l)}</span>`).join("")}
        </div>
      </div>

      <div class="panel">
        <div class="detail-header">
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="badge provider" style="font-weight:700">${escapeHtml(sel.badge)}</span>
            <div>
              <div class="detail-title">${escapeHtml(sel.name)}</div>
              <div class="detail-sub">${escapeHtml(sel.domain)} ↗</div>
            </div>
          </div>
          <span class="badge online">${escapeHtml(sel.status)}</span>
        </div>

        <div class="subtabs">
          ${[
            ["panoramica", "Panoramica"],
            ["traffico", "Traffico"],
            ["comportamento", "Comportamento"],
            ["tecnologia", "Tecnologia"]
          ].map(([k, lbl]) => `
            <div class="subtab ${state.analyticsDetailTab === k ? "active" : ""}" onclick="setAnalyticsDetailTab('${k}')">${lbl}</div>
          `).join("")}
        </div>

        ${detailBody}
      </div>
    </div>

    <div class="panel" style="margin-top:16px">
      <div style="font-weight:700;font-size:15px;margin-bottom:12px">🌐 Siti monitorati <span class="detail-sub">(${sitesList.length})</span></div>
      <div style="overflow-x:auto">
        <table>
          <thead>
            <tr>
              <th>Sito / Progetto</th>
              <th>Dominio</th>
              <th>Visitatori</th>
              <th>Sessioni</th>
              <th>Pagine</th>
              <th>Bounce Rate</th>
              <th>Tempo Medio</th>
              <th>Trend</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>
    </div>

    <div class="bottom-grid" style="grid-template-columns:repeat(4,minmax(0,1fr));margin-top:16px">
      <div class="panel">
        <div style="font-weight:700;font-size:14px;margin-bottom:12px">🌐 Provenienza Traffico</div>
        <div class="ssl-box">
          <div class="donut" style="width:82px;height:82px;background:conic-gradient(#10b981 0deg 260deg, #3b82f6 260deg 311deg, #a855f7 311deg 344deg, #f59e0b 344deg 360deg)">
            <div class="donut-inner" style="width:60px;height:60px;font-size:13px">5.438<span style="display:block;font-size:9px;color:var(--muted)">Sessioni</span></div>
          </div>
          <div class="kv-list" style="flex:1">
            <div class="kv-row"><span class="kv-k" style="color:#34d399">● Google</span><span class="kv-v">72,1%</span></div>
            <div class="kv-row"><span class="kv-k" style="color:#60a5fa">● Diretto</span><span class="kv-v">14,3%</span></div>
            <div class="kv-row"><span class="kv-k" style="color:#c084fc">● Social</span><span class="kv-v">9,2%</span></div>
            <div class="kv-row"><span class="kv-k" style="color:#fbbf24">● Referral</span><span class="kv-v">4,4%</span></div>
          </div>
        </div>
      </div>

      <div class="panel">
        <div style="font-weight:700;font-size:14px;margin-bottom:12px">💻 Dispositivi</div>
        <div class="ssl-box">
          <div class="donut" style="width:82px;height:82px;background:conic-gradient(#10b981 0deg 209deg, #3b82f6 209deg 342deg, #a855f7 342deg 360deg)">
            <div class="donut-inner" style="width:60px;height:60px;font-size:13px">5.438<span style="display:block;font-size:9px;color:var(--muted)">Sessioni</span></div>
          </div>
          <div class="kv-list" style="flex:1">
            <div class="kv-row"><span class="kv-k" style="color:#34d399">● Desktop</span><span class="kv-v">58,0%</span></div>
            <div class="kv-row"><span class="kv-k" style="color:#60a5fa">● Mobile</span><span class="kv-v">37,0%</span></div>
            <div class="kv-row"><span class="kv-k" style="color:#c084fc">● Tablet</span><span class="kv-v">5,0%</span></div>
          </div>
        </div>
      </div>

      <div class="panel">
        <div style="font-weight:700;font-size:14px;margin-bottom:12px">☰ Pagine più visitate</div>
        <div class="kv-list">
          ${[
            ["/ (Home)", "1.842", 100],
            ["/servizi", "972", 53],
            ["/contatti", "611", 33],
            ["/chi-siamo", "488", 26],
            ["/progetti", "356", 19]
          ].map(([page, cnt, pct]) => `
            <div style="margin-bottom:8px">
              <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:3px">
                <span>${escapeHtml(page)}</span><span style="font-weight:700">${escapeHtml(cnt)}</span>
              </div>
              <div style="height:5px;border-radius:999px;background:#1e293b;overflow:hidden">
                <div style="width:${pct}%;height:100%;background:#10b981;border-radius:999px"></div>
              </div>
            </div>
          `).join("")}
        </div>
      </div>

      <div class="panel">
        <div style="font-weight:700;font-size:14px;margin-bottom:12px">📍 Paesi</div>
        <div class="kv-list">
          ${[
            ["🇮🇹 Italia", "83,1%", 83],
            ["🇩🇪 Germania", "7,0%", 18],
            ["🇫🇷 Francia", "5,0%", 14],
            ["🌐 Altri", "4,9%", 13]
          ].map(([country, pctTxt, barW]) => `
            <div style="margin-bottom:9px">
              <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:3px">
                <span>${country}</span><span style="font-weight:700">${escapeHtml(pctTxt)}</span>
              </div>
              <div style="height:5px;border-radius:999px;background:#1e293b;overflow:hidden">
                <div style="width:${barW}%;height:100%;background:#10b981;border-radius:999px"></div>
              </div>
            </div>
          `).join("")}
        </div>
      </div>
    </div>
  `;
}

const PERF_SITES = [
  {
    id: "dna-informatica",
    name: "DNA Informatica",
    badge: "N",
    domain: "dnainformatica.com",
    status: "Ottimo",
    status_cls: "online",
    speed: 92,
    mobile: 89,
    desktop: 95,
    load_time: "1.2 s",
    load_detail: "1.2 secondi",
    trend: "up",
    last_check: "11/12/2026 10:24",
    stability: "Ottima",
    responsiveness: "Ottima",
    slow_pages: [
      { path: "/servizi", time: "2.8 s", badge_cls: "err" },
      { path: "/portfolio", time: "2.4 s", badge_cls: "warn" },
      { path: "/contatti", time: "2.1 s", badge_cls: "warn" }
    ]
  },
  {
    id: "dna-hub",
    name: "DNA Hub",
    badge: "H",
    domain: "hub.dnainformatica.com",
    status: "Ottimo",
    status_cls: "online",
    speed: 94,
    mobile: 91,
    desktop: 97,
    load_time: "0.9 s",
    load_detail: "0.9 secondi",
    trend: "up",
    last_check: "11/12/2026 10:20",
    stability: "Ottima",
    responsiveness: "Ottima",
    slow_pages: [
      { path: "/vps", time: "1.6 s", badge_cls: "warn" },
      { path: "/dashboard", time: "1.3 s", badge_cls: "ok" },
      { path: "/log", time: "1.1 s", badge_cls: "ok" }
    ]
  },
  {
    id: "archivio-libri",
    name: "Archivio Libri",
    badge: "A",
    domain: "archivio-libri.dnainformatica.com",
    status: "Buono",
    status_cls: "provider",
    speed: 85,
    mobile: 81,
    desktop: 90,
    load_time: "1.8 s",
    load_detail: "1.8 secondi",
    trend: "up",
    last_check: "11/12/2026 10:15",
    stability: "Buona",
    responsiveness: "Ottima",
    slow_pages: [
      { path: "/catalogo", time: "2.5 s", badge_cls: "warn" },
      { path: "/scheda-libro", time: "2.1 s", badge_cls: "warn" },
      { path: "/ricerca", time: "1.9 s", badge_cls: "warn" }
    ]
  },
  {
    id: "la-pompeiana-2",
    name: "La Pompeiana 2",
    badge: "L",
    domain: "lapompeiana2.it",
    status: "Da migliorare",
    status_cls: "offline",
    speed: 78,
    mobile: 75,
    desktop: 82,
    load_time: "2.3 s",
    load_detail: "2.3 secondi",
    trend: "down",
    last_check: "11/12/2026 09:58",
    stability: "Da migliorare",
    responsiveness: "Buona",
    slow_pages: [
      { path: "/menu", time: "3.1 s", badge_cls: "err" },
      { path: "/galleria", time: "2.7 s", badge_cls: "err" },
      { path: "/prenota", time: "2.2 s", badge_cls: "warn" }
    ]
  },
  {
    id: "area-clienti",
    name: "Area Clienti",
    badge: "C",
    domain: "clienti.dnainformatica.com",
    status: "Ottimo",
    status_cls: "online",
    speed: 91,
    mobile: 88,
    desktop: 94,
    load_time: "1.3 s",
    load_detail: "1.3 secondi",
    trend: "up",
    last_check: "11/12/2026 09:45",
    stability: "Ottima",
    responsiveness: "Ottima",
    slow_pages: [
      { path: "/fatture", time: "1.9 s", badge_cls: "warn" },
      { path: "/ticket", time: "1.5 s", badge_cls: "ok" },
      { path: "/profilo", time: "1.2 s", badge_cls: "ok" }
    ]
  }
];

state.perfTab = state.perfTab || "siti";
state.perfQuery = state.perfQuery || "";
state.perfSiteId = state.perfSiteId || PERF_SITES[0].id;
state.perfDetailTab = state.perfDetailTab || "panoramica";

function setPerfTab(t) {
  state.perfTab = t;
  render();
}

function setPerfQuery(q) {
  state.perfQuery = q;
  render();
}

function selectPerfSite(id) {
  state.perfSiteId = id;
  render();
}

function setPerfDetailTab(t) {
  state.perfDetailTab = t;
  render();
}

function renderPerformanceSection() {
  const q = (state.perfQuery || "").trim().toLowerCase();
  const filtered = PERF_SITES.filter(s =>
    !q ||
    s.name.toLowerCase().includes(q) ||
    s.domain.toLowerCase().includes(q)
  );
  const sel = PERF_SITES.find(s => s.id === state.perfSiteId) || PERF_SITES[0];

  const pillColor = (val) => {
    if (val >= 90) return { bg: "rgba(16,185,129,0.16)", fg: "#34d399" };
    if (val >= 82) return { bg: "rgba(251,191,36,0.16)", fg: "#fbbf24" };
    return { bg: "rgba(248,113,113,0.16)", fg: "#f87171" };
  };

  const sortedPerf = [...filtered].sort((a, b) => {
if (state.perfTab === "velocita") return b.speed - a.speed;
if (state.perfTab === "mobile") return b.mobile - a.mobile;
if (state.perfTab === "desktop") return b.desktop - a.desktop;
return 0;
});
const rowsHtml = sortedPerf.map(s => {
    const isSel = s.id === sel.id;
    const sp = pillColor(s.speed);
    const trendHtml = s.trend === "up"
      ? `<span style="color:#34d399;font-weight:700">↗</span>`
      : `<span style="color:#f87171;font-weight:700">↘</span>`;
    return `
      <tr class="dom-row ${isSel ? "selected" : ""}" onclick="selectPerfSite('${s.id}')">
        <td>
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="badge provider" style="min-width:26px;text-align:center;font-weight:700">${escapeHtml(s.badge)}</span>
            <span style="font-weight:600">${escapeHtml(s.name)}</span>
          </div>
        </td>
        <td><span style="color:#94a3b8">${escapeHtml(s.domain)}</span></td>
        <td>
          <span style="display:inline-block;padding:2px 9px;border-radius:999px;font-weight:700;font-size:12px;background:${sp.bg};color:${sp.fg}">${s.speed}</span>
        </td>
        <td style="font-weight:600">${s.mobile}</td>
        <td style="font-weight:600">${s.desktop}</td>
        <td style="font-weight:600">${escapeHtml(s.load_time)}</td>
        <td><span class="badge ${s.status_cls}">${escapeHtml(s.status)}</span></td>
        <td>${trendHtml}</td>
        <td style="color:var(--muted);font-weight:700">•••</td>
      </tr>
    `;
  }).join("");

  let detailBody = "";
  if (state.perfDetailTab === "panoramica") {
    detailBody = `
      <div style="display:flex;align-items:center;gap:14px;margin:14px 0;">
        <div class="donut" style="width:78px;height:78px;background:conic-gradient(#10b981 ${sel.speed * 3.6}deg, #1e293b 0deg)">
          <div class="donut-inner" style="width:58px;height:58px;font-size:16px">${sel.speed}<span style="display:block;font-size:10px;color:var(--muted);font-weight:500">/ 100</span></div>
        </div>
        <div>
          <div style="display:flex;align-items:center;gap:8px;">
            <span style="font-weight:700;font-size:15px">Velocità del sito</span>
            <span class="badge ${sel.status_cls}">${escapeHtml(sel.status)}</span>
          </div>
          <div class="detail-sub" style="margin-top:4px">Ultimo controllo: ${escapeHtml(sel.last_check)} ↻</div>
        </div>
      </div>
      <div class="kv-list">
        <div class="kv-row"><span class="kv-k">📱 Velocità Mobile</span><span class="kv-v" style="font-weight:700">${sel.mobile} <span style="color:var(--muted);font-weight:400">/ 100</span></span></div>
        <div class="kv-row"><span class="kv-k">🖥️ Velocità Desktop</span><span class="kv-v" style="font-weight:700">${sel.desktop} <span style="color:var(--muted);font-weight:400">/ 100</span></span></div>
        <div class="kv-row"><span class="kv-k">🕒 Tempo di Caricamento</span><span class="kv-v" style="font-weight:700">${escapeHtml(sel.load_detail)}</span></div>
        <div class="kv-row"><span class="kv-k">〰️ Stabilità Contenuti</span><span class="kv-v ok">${escapeHtml(sel.stability)}</span></div>
        <div class="kv-row"><span class="kv-k">👆 Reattività del Sito</span><span class="kv-v ok">${escapeHtml(sel.responsiveness)}</span></div>
      </div>
    `;
  } else if (state.perfDetailTab === "dettagli") {
    detailBody = `
      <div class="kv-list" style="margin-top:12px">
        <div class="kv-row"><span class="kv-k">First Contentful Paint (FCP)</span><span class="kv-v ok">0.8 s</span></div>
        <div class="kv-row"><span class="kv-k">Largest Contentful Paint (LCP)</span><span class="kv-v">${escapeHtml(sel.load_time)}</span></div>
        <div class="kv-row"><span class="kv-k">Cumulative Layout Shift (CLS)</span><span class="kv-v ok">0.02</span></div>
        <div class="kv-row"><span class="kv-k">Compressione Gzip / Brotli</span><span class="kv-v ok">Attiva</span></div>
      </div>
    `;
  } else {
    detailBody = `
      <div class="kv-list" style="margin-top:12px">
        <div class="kv-row"><span class="kv-k">Ottimizza immagini WebP</span><span class="kv-v ok">Risparmio ~420 KB</span></div>
        <div class="kv-row"><span class="kv-k">Riduci CSS non critico</span><span class="kv-v">Risparmio ~180 KB</span></div>
        <div class="kv-row"><span class="kv-k">Cache statica browser</span><span class="kv-v ok">Configurata</span></div>
      </div>
    `;
  }

  return `
    <div class="section-banner">
      <h2>⚡ Performance ${renderInfoSvg("Performance")}</h2>
      <p>Velocità, tempi di caricamento ed esperienza utente dei tuoi siti web.</p>
    </div>

    <div class="kpi-grid" style="grid-template-columns:repeat(4,minmax(0,1fr))">
      <div class="kpi-card">
        <div class="kpi-label">Velocità Media</div>
        <div class="kpi-value">92 <span style="font-size:14px;color:var(--muted);font-weight:500">/ 100</span> <span class="badge online" style="margin-left:6px;font-size:11px">↑ +4%</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Siti Veloci</div>
        <div class="kpi-value">7 <span style="font-size:14px;color:var(--muted);font-weight:500">/ 8</span> <span class="badge online" style="margin-left:6px;font-size:11px">88%</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Tempo Caricamento</div>
        <div class="kpi-value">1.4 <span style="font-size:14px;color:var(--muted);font-weight:500">sec</span> <span class="badge online" style="margin-left:6px;font-size:11px">↓ -18%</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Problemi Prestazioni</div>
        <div class="kpi-value">2 <span class="badge offline" style="margin-left:6px;font-size:11px">↑ +1</span></div>
      </div>
    </div>

    <div class="content-grid">
      <div class="panel">
        <div class="toolbar">
          <div class="filter-pills">
            ${[
              ["siti", "Siti Monitorati (8)"],
              ["velocita", "Velocità"],
              ["mobile", "Mobile"],
              ["desktop", "Desktop"],
              ["problemi", "Problemi"]
            ].map(([k, lbl]) => `
              <button class="pill ${state.perfTab === k ? "active" : ""}" onclick="setPerfTab('${k}')">${lbl}</button>
            `).join("")}
          </div>
          <div class="toolbar-right">
            <input class="search-input" placeholder="Cerca sito o dominio..." value="${escapeHtml(state.perfQuery)}" id="dna-perf-search" oninput="handleLiveSearch(setPerfQuery, this.value, this)" />
          </div>
        </div>

        <div style="overflow-x:auto">
          <table>
            <thead>
              <tr>
                <th>Sito / Progetto</th>
                <th>Dominio</th>
                <th>Velocità</th>
                <th>Mobile</th>
                <th>Desktop</th>
                <th>Caricamento</th>
                <th>Stato</th>
                <th>Trend</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || `<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:18px">Nessun sito trovato</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel">
        <div class="detail-header">
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="badge provider" style="font-weight:700">${escapeHtml(sel.badge)}</span>
            <div>
              <div class="detail-title">${escapeHtml(sel.name)}</div>
              <div class="detail-sub">${escapeHtml(sel.domain)} ↗</div>
            </div>
          </div>
          <span class="badge ${sel.status_cls}">${escapeHtml(sel.status)}</span>
        </div>

        <div class="subtabs">
          ${[
            ["panoramica", "Panoramica"],
            ["dettagli", "Dettagli"],
            ["suggerimenti", "Suggerimenti"]
          ].map(([k, lbl]) => `
            <div class="subtab ${state.perfDetailTab === k ? "active" : ""}" onclick="setPerfDetailTab('${k}')">${lbl}</div>
          `).join("")}
        </div>

        ${detailBody}
      </div>
    </div>

    <div class="bottom-grid" style="grid-template-columns:repeat(4,minmax(0,1fr));margin-top:16px">
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
          <span style="font-weight:700;font-size:14px">📈 Trend Prestazioni</span>
          <span class="badge online">+4%</span>
        </div>
        <div class="detail-sub" style="margin-bottom:8px">Andamento della velocità (ultimi 30 giorni)</div>
        <div style="display:grid;grid-template-columns:28px 1fr;gap:6px;align-items:stretch">
          <div style="display:flex;flex-direction:column;justify-content:space-between;font-size:10px;color:var(--muted)">
            <span>100</span><span>95</span><span>85</span><span>80</span><span>75</span>
          </div>
          <div style="border-left:1px solid var(--border);border-bottom:1px solid var(--border);padding:4px 4px 0 6px;background:linear-gradient(180deg, rgba(16,185,129,0.16) 0%, rgba(16,185,129,0.01) 100%);border-radius:0 8px 0 0">
            <svg viewBox="0 0 240 85" style="width:100%;height:85px;display:block;overflow:visible">
              <polyline fill="none" stroke="#10b981" stroke-width="2.5" points="0,68 42,60 84,48 126,52 168,36 205,24 240,18" />
              <circle cx="240" cy="18" r="4" fill="#10b981" />
            </svg>
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:10px;color:var(--muted);margin-top:5px;padding-left:34px">
          <span>12 Nov</span><span>19 Nov</span><span>26 Nov</span><span>3 Dic</span><span>11 Dic</span>
        </div>
      </div>

      <div class="panel">
        <div style="font-weight:700;font-size:14px;margin-bottom:12px">⚠️ Problemi Rilevati (2)</div>
        <div style="display:flex;flex-direction:column;gap:10px">
          <div style="padding:10px;border-radius:10px;background:rgba(15,23,42,0.65);border:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:8px">
            <div>
              <div style="font-weight:700;font-size:12px;color:#e879f9">🖼️ Immagini troppo grandi</div>
              <div class="detail-sub" style="margin-top:2px">Ottimizza le immagini (risparmio ~420 KB)</div>
            </div>
            <span style="color:var(--muted);font-weight:700">&gt;</span>
          </div>
          <div style="padding:10px;border-radius:10px;background:rgba(15,23,42,0.65);border:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:8px">
            <div>
              <div style="font-weight:700;font-size:12px;color:#60a5fa">&lt;/&gt; File CSS pesanti</div>
              <div class="detail-sub" style="margin-top:2px">Riduci o suddividi i file CSS (risparmio ~180 KB)</div>
            </div>
            <span style="color:var(--muted);font-weight:700">&gt;</span>
          </div>
        </div>
      </div>

      <div class="panel">
        <div style="font-weight:700;font-size:14px;margin-bottom:12px">👥 Esperienza Utente</div>
        <div class="ssl-box">
          <div class="donut" style="width:84px;height:84px;background:conic-gradient(#10b981 0deg 252deg, #3b82f6 252deg 317deg, #f59e0b 317deg 360deg)">
            <div class="donut-inner" style="width:62px;height:62px;font-size:15px">88%<span style="display:block;font-size:9px;color:var(--muted);font-weight:500">Esperienza positiva</span></div>
          </div>
          <div class="kv-list" style="flex:1">
            <div class="kv-row"><span class="kv-k" style="color:#34d399">● Ottima</span><span class="kv-v">70%</span></div>
            <div class="kv-row"><span class="kv-k" style="color:#60a5fa">● Buona</span><span class="kv-v">18%</span></div>
            <div class="kv-row"><span class="kv-k" style="color:#fbbf24">● Da migliorare</span><span class="kv-v">12%</span></div>
          </div>
        </div>
      </div>

      <div class="panel">
        <div style="font-weight:700;font-size:14px;margin-bottom:12px">⏳ Pagine Più Lente</div>
        <div class="kv-list">
          ${sel.slow_pages.map(p => {
            const c = p.badge_cls === "err"
              ? { bg: "rgba(248,113,113,0.16)", fg: "#f87171" }
              : (p.badge_cls === "warn" ? { bg: "rgba(251,191,36,0.16)", fg: "#fbbf24" } : { bg: "rgba(16,185,129,0.16)", fg: "#34d399" });
            return `
              <div class="kv-row" style="padding:8px 0">
                <span class="kv-k" style="color:#e2e8f0">📄 ${escapeHtml(p.path)}</span>
                <span style="padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:${c.bg};color:${c.fg}">${escapeHtml(p.time)}</span>
              </div>
            `;
          }).join("")}
        </div>
      </div>
    </div>
  `;
}

const SEC_SITES = [
  {
    id: "dna-informatica",
    name: "DNA Informatica",
    badge: "N",
    domain: "dnainformatica.com",
    ssl_ok: true,
    backup_ok: true,
    dns_ok: true,
    protection: 94,
    status: "Protetto",
    status_cls: "online"
  },
  {
    id: "dna-hub",
    name: "DNA Hub",
    badge: "H",
    domain: "hub.dnainformatica.com",
    ssl_ok: true,
    backup_ok: true,
    dns_ok: true,
    protection: 96,
    status: "Protetto",
    status_cls: "online"
  },
  {
    id: "archivio-libri",
    name: "Archivio Libri",
    badge: "A",
    domain: "archivio-libri.dnainformatica.com",
    ssl_ok: true,
    backup_ok: true,
    dns_ok: true,
    protection: 89,
    status: "Protetto",
    status_cls: "online"
  },
  {
    id: "la-pompeiana-2",
    name: "La Pompeiana 2",
    badge: "L",
    domain: "lapompeiana2.it",
    ssl_ok: true,
    backup_ok: false,
    dns_ok: true,
    protection: 74,
    status: "Attenzione",
    status_cls: "offline"
  },
  {
    id: "area-clienti",
    name: "Area Clienti",
    badge: "C",
    domain: "clienti.dnainformatica.com",
    ssl_ok: true,
    backup_ok: true,
    dns_ok: true,
    protection: 91,
    status: "Protetto",
    status_cls: "online"
  }
];

state.secSiteId = state.secSiteId || SEC_SITES[0].id;

function selectSecSite(id) {
  state.secSiteId = id;
  render();
}

function renderSicurezzaSection() {
  const sel = SEC_SITES.find(s => s.id === state.secSiteId) || SEC_SITES[0];
  const secScore = Math.round(
    SEC_SITES.reduce((acc, item) => acc + (Number(item.protection) || 0), 0) /
    Math.max(1, SEC_SITES.length)
  );

  const rowsHtml = SEC_SITES.map(s => {
    const isSel = s.id === sel.id;
    const pCol = s.protection >= 85
      ? { bg: "rgba(16,185,129,0.16)", fg: "#34d399" }
      : { bg: "rgba(251,191,36,0.16)", fg: "#fbbf24" };
    return `
      <tr class="dom-row ${isSel ? "selected" : ""}" onclick="selectSecSite('${s.id}')">
        <td>
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="badge provider" style="min-width:26px;text-align:center;font-weight:700">${escapeHtml(s.badge)}</span>
            <span style="font-weight:600">${escapeHtml(s.name)}</span>
          </div>
        </td>
        <td><span style="color:#94a3b8">${escapeHtml(s.domain)}</span></td>
        <td style="color:#34d399;font-weight:700">✓</td>
        <td style="color:${s.backup_ok ? "#34d399" : "#f87171"};font-weight:700">${s.backup_ok ? "✓" : "✕"}</td>
        <td style="color:#34d399;font-weight:700">✓</td>
        <td>
          <span style="display:inline-block;padding:2px 9px;border-radius:999px;font-weight:700;font-size:12px;background:${pCol.bg};color:${pCol.fg}">${s.protection}/100</span>
        </td>
        <td><span class="badge ${s.status_cls}">${escapeHtml(s.status)}</span></td>
        <td style="color:var(--muted);font-weight:700">•••</td>
      </tr>
    `;
  }).join("");

  return `
    <div class="section-banner">
      <h2>🛡️ Sicurezza ${renderInfoSvg("Sicurezza")}</h2>
      <p>Controllo completo della protezione, certificati, backup e stato dei tuoi siti.</p>
    </div>

    <div class="content-grid" style="grid-template-columns:1.65fr 1fr">
      <div style="display:flex;flex-direction:column;gap:16px">
        <div class="panel">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap">
            <div style="display:flex;align-items:center;gap:18px;flex:1;min-width:260px">
              <div class="donut" style="width:94px;height:94px;flex-shrink:0;background:conic-gradient(#10b981 331deg, #1e293b 0deg)">
                <div class="donut-inner" style="width:70px;height:70px;font-size:18px">${secScore}<span style="display:block;font-size:11px;color:var(--muted);font-weight:500">/ 100</span></div>
              </div>
              <div style="flex:1">
                <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                  <span style="font-weight:700;font-size:16px">Livello Protezione Generale</span>
                  <span class="badge online">Protetto</span>
                </div>
                <div class="detail-sub" style="margin-top:4px">Stato complessivo della sicurezza dei tuoi siti web</div>
                <div style="height:8px;border-radius:999px;background:#1e293b;margin-top:12px;overflow:hidden">
                  <div style="width:${secScore}%;height:100%;background:linear-gradient(90deg,#10b981,#34d399);border-radius:999px"></div>
                </div>
              </div>
            </div>
            <div style="padding:10px 14px;border-radius:10px;background:rgba(15,23,42,0.7);border:1px solid var(--border);text-align:center">
              <div style="color:#34d399;font-weight:700;font-size:13px">↗ +4%</div>
              <div class="detail-sub" style="font-size:11px;margin-top:2px">rispetto al mese<br/>precedente</div>
            </div>
          </div>
        </div>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,minmax(0,1fr));margin-bottom:0">
          <div class="kpi-card">
            <div class="kpi-label">🔒 SSL / Certificati</div>
            <div class="kpi-value">8</div>
            <div class="kpi-sub" style="color:#34d399">Validi</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">🗂️ Backup</div>
            <div class="kpi-value">7</div>
            <div class="kpi-sub" style="color:#34d399">Attivi</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">🖥️ DNS</div>
            <div class="kpi-value">8</div>
            <div class="kpi-sub" style="color:#34d399">Sicuri</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">⚠️ Avvisi</div>
            <div class="kpi-value">2</div>
            <div class="kpi-sub" style="color:#fbbf24">Da verificare</div>
          </div>
        </div>

        <div class="panel">
          <div style="font-weight:700;font-size:15px;margin-bottom:12px">🛡️ Stato Sicurezza Siti <span class="detail-sub">(8)</span></div>
          <div style="overflow-x:auto">
            <table>
              <thead>
                <tr>
                  <th>Sito / Progetto</th>
                  <th>Dominio</th>
                  <th>SSL</th>
                  <th>Backup</th>
                  <th>DNS</th>
                  <th>Protezione</th>
                  <th>Stato</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:16px">
        ${(() => {
          const dynAlerts = (typeof state !== "undefined" && state.modulesData && state.modulesData.sicurezza && Array.isArray(state.modulesData.sicurezza.alerts))
            ? state.modulesData.sicurezza.alerts
            : [
                { level: "warn", badge: "12 giorni", title: "SSL in scadenza", desc: "Il certificato di lapompeiana2.it scade tra 12 giorni." },
                { level: "crit", badge: "Critico", title: "Backup non attivo", desc: "Nessun backup configurato per lapompeiana2.it." }
              ];
          const alertsHtml = dynAlerts.length
            ? dynAlerts.map(a => {
                const isCrit = a.level === "crit";
                const boxBg = isCrit ? "rgba(248,113,113,0.08)" : "rgba(245,158,11,0.08)";
                const boxBorder = isCrit ? "rgba(248,113,113,0.35)" : "rgba(245,158,11,0.35)";
                const titleColor = isCrit ? "#f87171" : "#fbbf24";
                const badgeHtml = isCrit
                  ? `<span class="badge offline" style="font-size:11px">${escapeHtml(a.badge || "Critico")}</span>`
                  : `<span style="padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:rgba(245,158,11,0.2);color:#fbbf24">${escapeHtml(a.badge || "Avviso")}</span>`;
                return `
                  <div style="padding:12px;border-radius:10px;background:${boxBg};border:1px solid ${boxBorder}">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
                      <span style="font-weight:700;font-size:13px;color:${titleColor}">⚠️ ${escapeHtml(a.title || "Avviso sicurezza")}</span>
                      ${badgeHtml}
                    </div>
                    <div class="detail-sub" style="margin-top:4px">${escapeHtml(a.desc || "")}</div>
                  </div>
                `;
              }).join("")
            : `<div class="detail-sub">Nessun avviso attivo: certificati e backup risultano regolari.</div>`;
          return `
            <div class="panel">
              <div style="font-weight:700;font-size:15px;margin-bottom:12px">🛡️ Avvisi di Sicurezza <span class="detail-sub">(${dynAlerts.length})</span></div>
              <div style="display:flex;flex-direction:column;gap:10px">
                ${alertsHtml}
              </div>
            </div>
          `;
        })()}

        <div class="panel">
          <div style="font-weight:700;font-size:15px;margin-bottom:12px">🕒 Attività Recenti</div>
          <div style="display:flex;flex-direction:column;gap:12px">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
              <div>
                <div style="font-weight:700;font-size:13px;color:#34d399">✓ SSL verificato</div>
                <div class="detail-sub">dnainformatica.com – Certificato valido.</div>
              </div>
              <span class="act-time">Oggi, 10:24</span>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
              <div>
                <div style="font-weight:700;font-size:13px;color:#34d399">✓ Backup completato</div>
                <div class="detail-sub">hub.dnainformatica.com – Backup automatico.</div>
              </div>
              <span class="act-time">Oggi, 07:30</span>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
              <div>
                <div style="font-weight:700;font-size:13px;color:#60a5fa">ⓘ Record DNS aggiornato</div>
                <div class="detail-sub">archivio-libri.dnainformatica.com – Configurazione aggiornata.</div>
              </div>
              <span class="act-time">Ieri, 18:12</span>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
              <div>
                <div style="font-weight:700;font-size:13px;color:#34d399">✓ Controllo sicurezza completato</div>
                <div class="detail-sub">Scansione pianificata su tutti i siti.</div>
              </div>
              <span class="act-time">Ieri, 08:00</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="bottom-grid" style="grid-template-columns:1.45fr 1fr;margin-top:16px">
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <span style="font-weight:700;font-size:15px">📈 Andamento Livello di Protezione</span>
          <span class="badge online">+4%</span>
        </div>
        <div style="display:grid;grid-template-columns:30px 1fr;gap:8px;align-items:stretch">
          <div style="display:flex;flex-direction:column;justify-content:space-between;font-size:11px;color:var(--muted)">
            <span>100</span><span>95</span><span>90</span><span>85</span><span>80</span><span>75</span>
          </div>
          <div style="border-left:1px solid var(--border);border-bottom:1px solid var(--border);padding:6px 6px 0 6px;background:linear-gradient(180deg, rgba(16,185,129,0.18) 0%, rgba(16,185,129,0.02) 100%);border-radius:0 8px 0 0">
            <svg viewBox="0 0 520 130" style="width:100%;height:130px;display:block;overflow:visible">
              <polyline fill="none" stroke="#10b981" stroke-width="2.5" points="0,84 48,74 96,72 144,54 192,58 240,52 288,56 336,52 384,42 432,46 476,24 520,20" />
              <circle cx="520" cy="20" r="4.5" fill="#10b981" />
            </svg>
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--muted);margin-top:6px;padding-left:38px">
          <span>12 Nov</span><span>16 Nov</span><span>20 Nov</span><span>24 Nov</span><span>28 Nov</span><span>2 Dic</span><span>6 Dic</span><span>11 Dic</span>
        </div>
      </div>

      <div class="panel">
        <div style="font-weight:700;font-size:15px;margin-bottom:12px">🛡️ Distribuzione Stato Siti</div>
        <div class="ssl-box">
          <div class="donut" style="width:94px;height:94px;background:conic-gradient(#10b981 0deg 270deg, #f59e0b 270deg 360deg)">
            <div class="donut-inner" style="width:70px;height:70px;font-size:18px">8<span style="display:block;font-size:11px;color:var(--muted);font-weight:500">Siti</span></div>
          </div>
          <div class="kv-list" style="flex:1">
            <div class="kv-row"><span class="kv-k" style="color:#34d399">● Protetti</span><span class="kv-v">6 &nbsp; <span style="color:var(--muted);font-weight:400">75%</span></span></div>
            <div class="kv-row"><span class="kv-k" style="color:#fbbf24">● Attenzione</span><span class="kv-v">2 &nbsp; <span style="color:var(--muted);font-weight:400">25%</span></span></div>
            <div class="kv-row"><span class="kv-k" style="color:#f87171">● Critici</span><span class="kv-v">0 &nbsp; <span style="color:var(--muted);font-weight:400">0%</span></span></div>
          </div>
        </div>
      </div>
    </div>
  `;
}

const SOCIAL_SERIES = {
  totale: {
    label: "Andamento totale dei follower negli ultimi 30 giorni",
    color: "#38bdf8",
    ymin: 11500,
    ymax: 13000,
    points: [11620, 11780, 11760, 11840, 11990, 12010, 12160, 12140, 12280, 12420, 12560, 12650, 12720, 12640, 12680, 12790, 12740, 12845]
  },
  facebook: {
    label: "Andamento follower Facebook negli ultimi 30 giorni",
    color: "#3b82f6",
    ymin: 5000,
    ymax: 5400,
    points: [5110, 5125, 5140, 5152, 5165, 5178, 5190, 5202, 5212, 5220, 5228, 5234, 5241]
  },
  instagram: {
    label: "Andamento follower Instagram negli ultimi 30 giorni",
    color: "#e879f9",
    ymin: 4000,
    ymax: 4500,
    points: [4050, 4080, 4110, 4145, 4180, 4215, 4245, 4270, 4295, 4312, 4324, 4334]
  },
  linkedin: {
    label: "Andamento follower LinkedIn negli ultimi 30 giorni",
    color: "#0ea5e9",
    ymin: 1700,
    ymax: 1950,
    points: [1760, 1772, 1780, 1790, 1802, 1810, 1818, 1824, 1830, 1836, 1842]
  },
  x: {
    label: "Andamento follower X (Twitter) negli ultimi 30 giorni",
    color: "#94a3b8",
    ymin: 1300,
    ymax: 1500,
    points: [1355, 1362, 1370, 1378, 1386, 1395, 1402, 1410, 1416, 1422, 1428]
  }
};

const SOCIAL_AI_SETS = [
  [
    { icon: "📈", title: "Incrementa la frequenza", text: "Instagram sta crescendo rapidamente. Valuta 2–3 post aggiuntivi a settimana." },
    { icon: "🗓️", title: "Miglior orario di pubblicazione", text: "I tuoi contenuti ottengono più interazioni tra le 18:00 e le 21:00." },
    { icon: "🎯", title: "Contenuti consigliati", text: "I temi \"Sviluppo, VPS e DNA Hub\" generano il 32% di engagement in più." }
  ],
  [
    { icon: "🎬", title: "Più reel e dietro le quinte", text: "I reel brevi su Instagram e LinkedIn aumentano la copertura organica del +24%." },
    { icon: "💬", title: "Risposta rapida ai commenti", text: "Rispondere entro la prima ora migliora il ranking del post sui feed principali." },
    { icon: "🧩", title: "Caroselli tecnici sintetici", text: "Schede visive su performance, SSL e sicurezza ottengono più salvataggi." }
  ]
];

state.socialChannel = state.socialChannel || "totale";
state.socialTipIdx = state.socialTipIdx || 0;

function setSocialChannel(ch) {
  state.socialChannel = ch;
  render();
}

function cycleSocialSuggestions() {
  state.socialTipIdx = (state.socialTipIdx + 1) % SOCIAL_AI_SETS.length;
  render();
}

function renderSocialSection() {
  const ch = SOCIAL_SERIES[state.socialChannel] || SOCIAL_SERIES.totale;
  const tips = SOCIAL_AI_SETS[state.socialTipIdx % SOCIAL_AI_SETS.length];

  const w = 640;
  const h = 165;
  const padX = 10;
  const padY = 14;
  const span = Math.max(1, ch.ymax - ch.ymin);
  const stepX = (w - padX * 2) / Math.max(1, ch.points.length - 1);

  const coords = ch.points.map((val, idx) => {
    const x = padX + idx * stepX;
    const norm = Math.max(0, Math.min(1, (val - ch.ymin) / span));
    const y = h - padY - norm * (h - padY * 2);
    return [x.toFixed(1), y.toFixed(1)];
  });

  const linePts = coords.map(c => c.join(",")).join(" ");
  const areaPts = `${padX},${h - padY} ` + linePts + ` ${coords[coords.length - 1][0]},${h - padY}`;
  const lastPt = coords[coords.length - 1];

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(f =>
    Math.round(ch.ymax - f * span).toLocaleString("it-IT")
  );

  const channelCards = [
    { key: "facebook", icon: "f", iconBg: "#2563eb", name: "Facebook", count: "5.241", delta: "↗ +41", path: "0,34 45,28 90,30 135,20 180,22 220,12" },
    { key: "instagram", icon: "◎", iconBg: "linear-gradient(135deg,#f59e0b,#ec4899,#8b5cf6)", name: "Instagram", count: "4.334", delta: "↗ +201", path: "0,36 45,32 90,26 135,28 180,16 220,10" },
    { key: "linkedin", icon: "in", iconBg: "#0284c7", name: "LinkedIn", count: "1.842", delta: "↗ +18", path: "0,32 45,30 90,25 135,22 180,18 220,14" },
    { key: "x", icon: "𝕏", iconBg: "#1e293b", name: "X (Twitter)", count: "1.428", delta: "↗ +27", path: "0,35 45,29 90,31 135,23 180,19 220,15" }
  ];

  const topPosts = [
    {
      title: "DNA Hub V.001 è online! 🚀",
      meta: "LinkedIn · 28 Nov 2026",
      views: "3.842",
      likes: "412",
      comments: "56",
      eng: "8,9%",
      thumbBg: "linear-gradient(135deg,#0f172a,#1d4ed8)"
    },
    {
      title: "VPS Manager: gestione completa della tua VPS",
      meta: "Facebook · 20 Nov 2026",
      views: "2.961",
      likes: "287",
      comments: "48",
      eng: "7,8%",
      thumbBg: "linear-gradient(135deg,#1e293b,#0284c7)"
    },
    {
      title: "La Pompeiana 2: nuovo sito e nuove funzionalità",
      meta: "Instagram · 15 Nov 2026",
      views: "5.104",
      likes: "639",
      comments: "73",
      eng: "12,5%",
      thumbBg: "linear-gradient(135deg,#3b2f2f,#b45309)"
    }
  ];

  const recentActivities = [
    { badge: "in", badgeBg: "#0284c7", title: "Pubblicato nuovo post", sub: "DNA Hub - Aggiornamento V.001", time: "Oggi, 10:24" },
    { badge: "◎", badgeBg: "#db2777", title: "Pubblicato nuovo reel", sub: "Dietor le quinte dello sviluppo", time: "Ieri, 18:47" },
    { badge: "f", badgeBg: "#2563eb", title: "Aggiornata copertina pagina", sub: "Nuova grafica DNA Informatica", time: "10 Dic, 14:22" },
    { badge: "𝕏", badgeBg: "#334155", title: "Nuovo post pubblicato", sub: "Rilasciate nuove funzionalità", time: "9 Dic, 11:36" }
  ];

  return `
    <div class="section-banner">
      <h2>📣 Social ${renderInfoSvg("Social")}</h2>
      <p>Monitoraggio e analisi dei canali social, crescita, engagement e contenuti.</p>
    </div>

    <div class="panel" style="margin-bottom:16px;background:linear-gradient(90deg, rgba(168,85,247,0.16) 0%, rgba(30,41,59,0.72) 28%, rgba(15,23,42,0.88) 100%)">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:18px;flex-wrap:wrap">
        <div style="display:flex;align-items:center;gap:14px">
          <div style="display:grid;grid-template-columns:repeat(2,22px);gap:4px;padding:8px;border-radius:12px;background:rgba(15,23,42,0.8);border:1px solid var(--border)">
            <span style="width:22px;height:22px;border-radius:6px;background:#ec4899;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700">◎</span>
            <span style="width:22px;height:22px;border-radius:6px;background:#2563eb;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700">f</span>
            <span style="width:22px;height:22px;border-radius:6px;background:#0284c7;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700">in</span>
            <span style="width:22px;height:22px;border-radius:6px;background:#0f172a;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700">𝕏</span>
          </div>
          <div>
            <div style="font-weight:700;font-size:15px">Panoramica Social</div>
            <div style="display:flex;align-items:center;gap:10px;margin-top:4px;flex-wrap:wrap">
              <span style="color:#60a5fa;font-weight:700">👥</span>
              <span style="font-size:24px;font-weight:800;color:#fff">12.845</span>
              <span class="badge online" style="font-size:11px">↗ +287</span>
              <span class="detail-sub">rispetto al mese precedente</span>
            </div>
            <div class="detail-sub" style="margin-top:2px">Followers Totali</div>
          </div>
        </div>

        <div style="display:flex;align-items:center;gap:28px;flex-wrap:wrap">
          <div>
            <div style="display:flex;align-items:center;gap:8px">
              <span style="color:#e879f9;font-weight:700">◎</span>
              <span style="font-size:22px;font-weight:800;color:#fff">8,4%</span>
              <span class="badge online" style="font-size:11px">↗ +1,2%</span>
            </div>
            <div class="detail-sub" style="margin-top:2px">Engagement Medio</div>
          </div>

          <div>
            <div style="display:flex;align-items:center;gap:10px">
              <span style="color:#60a5fa;font-weight:700">📊</span>
              <span style="font-size:22px;font-weight:800;color:#fff">+2,3%</span>
              <svg viewBox="0 0 80 28" style="width:76px;height:26px;overflow:visible">
                <polyline fill="none" stroke="#10b981" stroke-width="2.2" points="0,22 20,17 40,19 60,10 80,5" />
              </svg>
            </div>
            <div class="detail-sub" style="margin-top:2px">Crescita Mensile</div>
          </div>
        </div>
      </div>
    </div>

    <div class="kpi-grid" style="grid-template-columns:repeat(4,minmax(0,1fr))">
      ${channelCards.map(c => `
        <div class="kpi-card" style="cursor:pointer;${state.socialChannel === c.key ? "border-color:#3b82f6" : ""}" onclick="setSocialChannel('${c.key}')">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
            <div style="display:flex;align-items:center;gap:9px">
              <span style="width:26px;height:26px;border-radius:8px;background:${c.iconBg};display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;color:#fff">${c.icon}</span>
              <span style="font-weight:700;font-size:14px">${escapeHtml(c.name)}</span>
            </div>
            <span class="badge online" style="font-size:11px">${escapeHtml(c.delta)}</span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:10px;margin-top:12px">
            <div>
              <div class="kpi-value" style="font-size:24px">${escapeHtml(c.count)}</div>
              <div class="detail-sub" style="margin-top:2px">Follower</div>
            </div>
            <svg viewBox="0 0 220 42" style="width:115px;height:40px;overflow:visible">
              <polyline fill="none" stroke="#38bdf8" stroke-width="2.2" points="${c.path}" />
            </svg>
          </div>
        </div>
      `).join("")}
    </div>

    <div class="content-grid" style="grid-template-columns:1.65fr 1fr">
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:10px">
          <div>
            <div style="font-weight:700;font-size:15px">📈 Crescita Followers</div>
            <div class="detail-sub" style="margin-top:2px">${escapeHtml(ch.label)}</div>
          </div>
          <div class="filter-pills">
            ${[
              ["totale", "Totale"],
              ["facebook", "Facebook"],
              ["instagram", "Instagram"],
              ["linkedin", "LinkedIn"],
              ["x", "X"]
            ].map(([k, lbl]) => `
              <button class="pill ${state.socialChannel === k ? "active" : ""}" onclick="setSocialChannel('${k}')">${lbl}</button>
            `).join("")}
          </div>
        </div>

        <div style="display:grid;grid-template-columns:46px 1fr;gap:8px;align-items:stretch">
          <div style="display:flex;flex-direction:column;justify-content:space-between;font-size:11px;color:var(--muted);padding:8px 0">
            ${yTicks.map(t => `<span>${t}</span>`).join("")}
          </div>
          <div style="border-left:1px solid var(--border);border-bottom:1px solid var(--border);padding:6px 4px 0 6px;">
            <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:165px;display:block;overflow:visible">
              <defs>
                <linearGradient id="dnaSocialGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="${ch.color}" stop-opacity="0.32" />
                  <stop offset="100%" stop-color="${ch.color}" stop-opacity="0.01" />
                </linearGradient>
              </defs>
              <polygon points="${areaPts}" fill="url(#dnaSocialGrad)" />
              <polyline fill="none" stroke="${ch.color}" stroke-width="2.5" points="${linePts}" />
              <circle cx="${lastPt[0]}" cy="${lastPt[1]}" r="4" fill="#fff" stroke="${ch.color}" stroke-width="2.5" />
            </svg>
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--muted);margin-top:6px;padding-left:54px">
          <span>12 Nov</span><span>15 Nov</span><span>18 Nov</span><span>21 Nov</span><span>24 Nov</span><span>27 Nov</span><span>30 Nov</span><span>3 Dic</span><span>6 Dic</span><span>9 Dic</span><span>11 Dic</span>
        </div>
      </div>

      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
          <div style="display:flex;align-items:center;gap:10px">
            <span style="color:#fbbf24;font-size:16px">🏆</span>
            <span style="font-weight:700;font-size:15px">Miglior Canale</span>
          </div>
          <span class="badge online">In crescita</span>
        </div>

        <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px">
          <span style="width:28px;height:28px;border-radius:8px;background:linear-gradient(135deg,#f59e0b,#ec4899,#8b5cf6);display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:13px">◎</span>
          <span style="font-weight:700;font-size:16px">Instagram</span>
        </div>

        <div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap">
          <div class="donut" style="width:94px;height:94px;background:conic-gradient(#ec4899 0deg 265deg, #3b82f6 265deg 360deg)">
            <div class="donut-inner" style="width:70px;height:70px;font-size:16px">11,0%<span style="display:block;font-size:10px;color:var(--muted);font-weight:500">Engagement</span></div>
          </div>
          <div class="kv-list" style="flex:1;min-width:140px">
            <div class="kv-row"><span class="kv-k">👥 +201</span><span class="kv-v" style="color:var(--muted);font-weight:400">Nuovi follower</span></div>
            <div class="kv-row"><span class="kv-k">📊 11,0%</span><span class="kv-v" style="color:var(--muted);font-weight:400">Engagement</span></div>
            <div class="kv-row"><span class="kv-k">↗ +4,8%</span><span class="kv-v" style="color:var(--muted);font-weight:400">Crescita</span></div>
          </div>
        </div>
      </div>
    </div>

    <div class="content-grid" style="grid-template-columns:1.5fr 1fr;margin-top:16px">
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
          <div><span style="color:#fbbf24">★</span> <span style="font-weight:700;font-size:15px">Top Post</span> <span class="detail-sub">(ultimi 30 giorni)</span></div>
          <span style="color:var(--muted);font-weight:700">•••</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px">
          ${topPosts.map(p => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px;border-radius:10px;background:rgba(15,23,42,0.65);border:1px solid var(--border);flex-wrap:wrap">
              <div style="display:flex;align-items:center;gap:12px">
                <div style="width:62px;height:42px;border-radius:8px;background:${p.thumbBg};border:1px solid var(--border);flex-shrink:0"></div>
                <div>
                  <div style="font-weight:700;font-size:13px">${escapeHtml(p.title)}</div>
                  <div class="detail-sub" style="margin-top:2px">${escapeHtml(p.meta)}</div>
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:12px;font-size:12px;color:var(--muted);flex-wrap:wrap">
                <span>👁️ ${escapeHtml(p.views)}</span>
                <span>♡ ${escapeHtml(p.likes)}</span>
                <span>💬 ${escapeHtml(p.comments)}</span>
                <span class="badge online" style="font-size:11px">${escapeHtml(p.eng)}</span>
              </div>
            </div>
          `).join("")}
        </div>
      </div>

      <div class="panel">
        <div style="font-weight:700;font-size:15px;margin-bottom:12px">🕒 Attività Recenti</div>
        <div style="display:flex;flex-direction:column;gap:12px">
          ${recentActivities.map(a => `
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
              <div style="display:flex;align-items:flex-start;gap:10px">
                <span style="width:24px;height:24px;border-radius:7px;background:${a.badgeBg};display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:11px;flex-shrink:0">${escapeHtml(a.badge)}</span>
                <div>
                  <div style="font-weight:700;font-size:13px">${escapeHtml(a.title)}</div>
                  <div class="detail-sub">${escapeHtml(a.sub)}</div>
                </div>
              </div>
              <span class="act-time">${escapeHtml(a.time)}</span>
            </div>
          `).join("")}
        </div>
      </div>
    </div>

    <div class="panel" style="margin-top:16px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px">
        <div>
          <div style="font-weight:700;font-size:15px">✨ Suggerimenti Social (AI) <span class="detail-sub" style="margin-left:8px;font-weight:400">Analisi intelligente e consigli per migliorare la tua presenza sui social.</span></div>
        </div>
        <button class="btn-primary" style="background:linear-gradient(90deg,#6366f1,#8b5cf6);border:0" onclick="cycleSocialSuggestions()">✦ Genera altri suggerimenti</button>
      </div>

      <div class="kpi-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:0">
        ${tips.map(t => `
          <div class="kpi-card" style="background:rgba(15,23,42,0.7)">
            <div style="display:flex;align-items:center;gap:8px;font-weight:700;font-size:13px">
              <span>${t.icon}</span><span>${escapeHtml(t.title)}</span>
            </div>
            <div class="detail-sub" style="margin-top:6px;line-height:1.45">${escapeHtml(t.text)}</div>
          </div>
        `).join("")}
      </div>
    </div>
  `;
}

const AI_INSIGHT_SETS = [
  [
    {
      site: "dnainformatica.com",
      icon: "📈",
      iconBg: "rgba(16,185,129,0.16)",
      title: "Crescita Traffico",
      desc: "DNA Informatica ha registrato un aumento del 18% del traffico organico negli ultimi 30 giorni.",
      tag: "Opportunità",
      tagBg: "rgba(16,185,129,0.16)",
      tagFg: "#34d399",
      metric: "+18%",
      metricFg: "#34d399",
      stroke: "#10b981",
      pts: "0,34 25,29 50,31 75,22 100,16 120,9"
    },
    {
      site: "lapompeiana2.it",
      icon: "⏱️",
      iconBg: "rgba(245,158,11,0.16)",
      title: "Prestazioni",
      desc: "La Pompeiana 2 ha perso il 9% nelle prestazioni mobile. Si consiglia di ottimizzare immagini e risorse.",
      tag: "Da Migliorare",
      tagBg: "rgba(251,191,36,0.16)",
      tagFg: "#fbbf24",
      metric: "-9%",
      metricFg: "#fbbf24",
      stroke: "#f59e0b",
      pts: "0,14 25,22 50,18 75,26 100,31 120,35"
    },
    {
      site: "archivio-libri.dnainformatica.com",
      icon: "🔍",
      iconBg: "rgba(59,130,246,0.16)",
      title: "Opportunità SEO",
      desc: "Archivio Libri potrebbe aumentare il traffico del 15% migliorando le pagine dedicate agli autori.",
      tag: "Suggerimento",
      tagBg: "rgba(59,130,246,0.16)",
      tagFg: "#60a5fa",
      metric: "+15%",
      metricFg: "#60a5fa",
      stroke: "#3b82f6",
      pts: "0,32 25,28 50,24 75,26 100,17 120,11"
    },
    {
      site: "lapompeiana2.it",
      icon: "🛡️",
      iconBg: "rgba(248,113,113,0.16)",
      title: "Sicurezza",
      desc: "È presente un certificato SSL in scadenza tra 12 giorni per il dominio lapompeiana2.it.",
      tag: "Azione Richiesta",
      tagBg: "rgba(248,113,113,0.18)",
      tagFg: "#f87171",
      metric: "📅 12 giorni",
      metricFg: "#e2e8f0",
      stroke: null,
      pts: ""
    }
  ],
  [
    {
      site: "hub.dnainformatica.com",
      icon: "⚡",
      iconBg: "rgba(59,130,246,0.16)",
      title: "Stabilità Infrastruttura",
      desc: "DNA Hub mantiene uptime 100% e tempi di risposta medi sotto i 150 ms sull'intera settimana.",
      tag: "Ottimo",
      tagBg: "rgba(16,185,129,0.16)",
      tagFg: "#34d399",
      metric: "+11%",
      metricFg: "#34d399",
      stroke: "#10b981",
      pts: "0,30 25,25 50,22 75,18 100,13 120,10"
    },
    {
      site: "dnainformatica.com",
      icon: "🎯",
      iconBg: "rgba(168,85,247,0.16)",
      title: "Conversioni Contatti",
      desc: "Le pagine /servizi e /contatti mostrano un incremento di interazioni da ricerca organica.",
      tag: "Opportunità",
      tagBg: "rgba(168,85,247,0.18)",
      tagFg: "#c084fc",
      metric: "+14%",
      metricFg: "#c084fc",
      stroke: "#a855f7",
      pts: "0,35 25,27 50,23 75,19 100,15 120,8"
    },
    {
      site: "lapompeiana2.it",
      icon: "💾",
      iconBg: "rgba(248,113,113,0.16)",
      title: "Piano Backup",
      desc: "Attiva un backup automatico giornaliero su lapompeiana2.it per azzerare il rischio di perdita dati.",
      tag: "Azione Richiesta",
      tagBg: "rgba(248,113,113,0.18)",
      tagFg: "#f87171",
      metric: "Critico",
      metricFg: "#f87171",
      stroke: null,
      pts: ""
    }
  ]
];

const AI_REC_SETS = [
  [
    { icon: "📄", title: "Pubblica nuovi contenuti", desc: "Crea 2–3 articoli sul blog per aumentare la visibilità organica.", cta: "Pianifica" },
    { icon: "🖼️", title: "Ottimizza le immagini", desc: "Riduci il peso delle immagini su La Pompeiana 2 (-35% stimato).", cta: "Analizza" },
    { icon: "&lt;/&gt;", title: "Aggiorna meta description", desc: "Migliora le descrizioni di 3 pagine per aumentare il CTR.", cta: "Visualizza" },
    { icon: "🔗", title: "Verifica i backlink", desc: "Controlla e aggiorna i link in ingresso per Archivio Libri.", cta: "Controlla" }
  ],
  [
    { icon: "🔒", title: "Rinnova certificato SSL", desc: "Pianifica il rinnovo anticipato del certificato per lapompeiana2.it.", cta: "Verifica" },
    { icon: "⚡", title: "Suddividi CSS inutilizzato", desc: "Riduci i fogli di stile bloccanti sulle pagine /servizi e /menu.", cta: "Ottimizza" },
    { icon: "🗺️", title: "Aggiorna sitemap XML", desc: "Invia le nuove pagine indicizzate per migliorare la copertura.", cta: "Invia" },
    { icon: "📊", title: "Monitora parole chiave", desc: "Tieni traccia delle keyword in top 10 per consolidare il ranking.", cta: "Apri" }
  ]
];

state.aiSiteFilter = state.aiSiteFilter || "all";
state.aiSetIdx = state.aiSetIdx || 0;
state.aiFeedback = state.aiFeedback || "";

function setAiSiteFilter(val) {
  state.aiSiteFilter = val;
  render();
}

function generateNewAiInsights() {
  state.aiSetIdx = (state.aiSetIdx + 1) % AI_INSIGHT_SETS.length;
  state.aiFeedback = "Nuovi insight e raccomandazioni AI generati.";
  render();
}

async function triggerAiAction(label) {
  state.aiFeedback = `Invio azione "${label}"...`;
  render();
  try {
    const res = await fetch("/api/ai-insights/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label })
    });
    const data = await res.json();
    if (res.ok && data && data.status === "ok") {
      state.aiFeedback = `Azione "${data.label || label}" registrata (${data.at || "ora"}).`;
    } else {
      state.aiFeedback = `Azione "${label}" avviata in locale (risposta server non confermata).`;
    }
  } catch (err) {
    state.aiFeedback = `Azione "${label}" avviata in locale (errore di rete verso l'API).`;
  }
  render();
}

function renderAiInsightsSection() {
  const rawInsights = AI_INSIGHT_SETS[state.aiSetIdx % AI_INSIGHT_SETS.length];
  const recs = AI_REC_SETS[state.aiSetIdx % AI_REC_SETS.length];
  const filtered = state.aiSiteFilter === "all"
    ? rawInsights
    : rawInsights.filter(item => item.site === state.aiSiteFilter);

  const siteOptions = [
    ["all", "Tutti i siti"],
    ["dnainformatica.com", "dnainformatica.com"],
    ["lapompeiana2.it", "lapompeiana2.it"],
    ["archivio-libri.dnainformatica.com", "archivio-libri.dnainformatica.com"],
    ["hub.dnainformatica.com", "hub.dnainformatica.com"]
  ];

  return `
    <div class="section-banner">
      <h2>✨ AI Insights ${renderInfoSvg("AI Insights")}</h2>
      <p>Analisi intelligente, suggerimenti e opportunità per migliorare la presenza online.</p>
    </div>

    <div class="panel" style="margin-bottom:16px;padding:18px;background:radial-gradient(circle at 12% 50%, rgba(59,130,246,0.28), rgba(139,92,246,0.16) 45%, rgba(15,23,42,0.92) 85%);border-color:rgba(99,102,241,0.35)">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:18px;flex-wrap:wrap">
        <div style="display:flex;align-items:center;gap:18px;flex:1;min-width:260px">
          <div style="width:74px;height:74px;border-radius:18px;background:linear-gradient(135deg,rgba(56,189,248,0.25),rgba(168,85,247,0.35));border:1px solid rgba(168,85,247,0.45);display:flex;flex-direction:column;align-items:center;justify-content:center;flex-shrink:0">
            <span style="font-size:20px">🧠</span>
            <span style="font-size:11px;font-weight:800;letter-spacing:0.06em;color:#e0e7ff">AI</span>
          </div>
          <div>
            <div style="display:flex;align-items:center;gap:8px">
              <span style="font-weight:800;font-size:16px;color:#fff">DNA Web</span>
              <span style="padding:2px 7px;border-radius:6px;background:linear-gradient(90deg,#6366f1,#a855f7);font-size:11px;font-weight:800;color:#fff">AI</span>
            </div>
            <div style="font-size:21px;font-weight:800;color:#fff;margin-top:2px">Il tuo consulente digitale intelligente</div>
            <div class="detail-sub" style="margin-top:4px;max-width:540px">Analizza i tuoi siti, i dati di traffico, le prestazioni e la sicurezza, e ti fornisce insight concreti e azioni consigliate.</div>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(3,minmax(108px,1fr));gap:10px">
          <div style="padding:12px 14px;border-radius:12px;background:rgba(15,23,42,0.72);border:1px solid var(--border);text-align:center">
            <div style="color:#fbbf24;font-size:14px">💡</div>
            <div style="font-size:22px;font-weight:800;color:#fff;margin-top:2px">7</div>
            <div class="detail-sub" style="font-size:11px">Insight Attivi</div>
          </div>
          <div style="padding:12px 14px;border-radius:12px;background:rgba(15,23,42,0.72);border:1px solid var(--border);text-align:center">
            <div style="color:#34d399;font-size:14px">☑️</div>
            <div style="font-size:22px;font-weight:800;color:#fff;margin-top:2px">2</div>
            <div class="detail-sub" style="font-size:11px">Azioni Consigliate</div>
          </div>
          <div style="padding:12px 14px;border-radius:12px;background:rgba(15,23,42,0.72);border:1px solid var(--border);text-align:center">
            <div style="color:#f87171;font-size:14px">⚠️</div>
            <div style="font-size:22px;font-weight:800;color:#fff;margin-top:2px">1</div>
            <div class="detail-sub" style="font-size:11px">Problema Prioritario</div>
          </div>
        </div>
      </div>
    </div>

    ${state.aiFeedback ? `
      <div style="padding:10px 14px;border-radius:10px;background:rgba(59,130,246,0.14);border:1px solid rgba(59,130,246,0.35);color:#93c5fd;font-size:12px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center">
        <span>✨ ${escapeHtml(state.aiFeedback)}</span>
        <button class="btn-secondary" style="padding:3px 8px;font-size:11px" onclick="state.aiFeedback='';render()">Chiudi</button>
      </div>
    ` : ""}

    <div class="content-grid" style="grid-template-columns:1.65fr 1fr">
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px">
          <div style="font-weight:700;font-size:15px">🎯 Insight Personalizzati</div>
          <select class="mini-input" style="width:auto;min-width:130px;padding:6px 10px" onchange="setAiSiteFilter(this.value)">
            ${siteOptions.map(([val, lbl]) => `
              <option value="${escapeHtml(val)}" ${state.aiSiteFilter === val ? "selected" : ""}>${escapeHtml(lbl)}</option>
            `).join("")}
          </select>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px">
          ${filtered.map(item => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:14px;padding:12px 14px;border-radius:12px;background:rgba(15,23,42,0.68);border:1px solid var(--border);flex-wrap:wrap">
              <div style="display:flex;align-items:center;gap:12px;flex:1;min-width:220px">
                <span style="width:36px;height:36px;border-radius:10px;background:${item.iconBg};display:inline-flex;align-items:center;justify-content:center;font-size:16px;flex-shrink:0">${item.icon}</span>
                <div>
                  <div style="font-weight:700;font-size:14px;color:#fff">${escapeHtml(item.title)}</div>
                  <div class="detail-sub" style="margin-top:2px;line-height:1.4">${escapeHtml(item.desc)}</div>
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:14px">
                <div style="text-align:right">
                  <span style="display:inline-block;padding:2px 9px;border-radius:999px;font-size:11px;font-weight:700;background:${item.tagBg};color:${item.tagFg}">${escapeHtml(item.tag)}</span>
                  <div style="margin-top:6px;display:flex;align-items:center;justify-content:flex-end;gap:8px">
                    <span style="font-weight:800;font-size:13px;color:${item.metricFg}">${escapeHtml(item.metric)}</span>
                    ${item.stroke ? `
                      <svg viewBox="0 0 120 40" style="width:74px;height:28px;overflow:visible">
                        <polyline fill="none" stroke="${item.stroke}" stroke-width="2.2" points="${item.pts}" />
                      </svg>
                    ` : ""}
                  </div>
                </div>
                <span style="color:var(--muted);font-weight:700">&gt;</span>
              </div>
            </div>
          `).join("")}
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:16px">
        <div class="panel">
          <div style="font-weight:700;font-size:15px;margin-bottom:12px">🎯 Priorità di oggi</div>
          <div style="display:flex;flex-direction:column;gap:10px">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;background:rgba(15,23,42,0.68);border:1px solid var(--border)">
              <div style="display:flex;align-items:center;gap:10px">
                <span style="width:22px;height:22px;border-radius:999px;background:rgba(248,113,113,0.18);color:#f87171;font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center">1</span>
                <span style="font-size:13px;font-weight:600">SSL in scadenza (lapompeiana2.it)</span>
              </div>
              <span class="badge offline" style="font-size:11px">Urgente</span>
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;background:rgba(15,23,42,0.68);border:1px solid var(--border)">
              <div style="display:flex;align-items:center;gap:10px">
                <span style="width:22px;height:22px;border-radius:999px;background:rgba(251,191,36,0.18);color:#fbbf24;font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center">2</span>
                <span style="font-size:13px;font-weight:600">Prestazioni mobile da ottimizzare</span>
              </div>
              <span style="padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:rgba(251,191,36,0.18);color:#fbbf24">Alta</span>
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;background:rgba(15,23,42,0.68);border:1px solid var(--border)">
              <div style="display:flex;align-items:center;gap:10px">
                <span style="width:22px;height:22px;border-radius:999px;background:rgba(59,130,246,0.18);color:#60a5fa;font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center">3</span>
                <span style="font-size:13px;font-weight:600">Miglioramento SEO (3 pagine)</span>
              </div>
              <span class="badge provider" style="font-size:11px">Media</span>
            </div>
          </div>
        </div>

        <div class="panel">
          <div style="font-weight:700;font-size:15px;margin-bottom:12px">📊 Stato globale siti</div>
          <div class="ssl-box">
            <div class="donut" style="width:92px;height:92px;background:conic-gradient(#10b981 0deg 225deg, #3b82f6 225deg 315deg, #f59e0b 315deg 360deg)">
              <div class="donut-inner" style="width:68px;height:68px;font-size:18px">88<span style="display:block;font-size:10px;color:var(--muted);font-weight:500">/ 100</span></div>
            </div>
            <div class="kv-list" style="flex:1">
              <div class="kv-row"><span class="kv-k" style="color:#34d399">● Ottimo</span><span class="kv-v">5</span></div>
              <div class="kv-row"><span class="kv-k" style="color:#60a5fa">● Buono</span><span class="kv-v">2</span></div>
              <div class="kv-row"><span class="kv-k" style="color:#fbbf24">● Da migliorare</span><span class="kv-v">1</span></div>
              <div class="kv-row"><span class="kv-k" style="color:#f87171">● Critico</span><span class="kv-v">0</span></div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="panel" style="margin-top:16px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px">
        <div>
          <div style="font-weight:700;font-size:15px">⚡ Raccomandazioni AI</div>
          <div class="detail-sub" style="margin-top:2px">Azioni concrete suggerite dall'intelligenza artificiale per migliorare i risultati.</div>
        </div>
        <button class="btn-primary" style="background:linear-gradient(90deg,#6366f1,#8b5cf6);border:0" onclick="generateNewAiInsights()">↻ Genera nuovi insight</button>
      </div>

      <div class="kpi-grid" style="grid-template-columns:repeat(4,minmax(0,1fr));margin-bottom:0">
        ${recs.map(r => `
          <div class="kpi-card" style="display:flex;flex-direction:column;justify-content:space-between;gap:12px;background:rgba(15,23,42,0.72)">
            <div>
              <div style="display:flex;align-items:center;gap:10px">
                <span style="width:30px;height:30px;border-radius:8px;background:rgba(99,102,241,0.16);color:#a5b4fc;display:inline-flex;align-items:center;justify-content:center;font-weight:700;font-size:13px">${r.icon}</span>
                <span style="font-weight:700;font-size:13px;color:#fff">${escapeHtml(r.title)}</span>
              </div>
              <div class="detail-sub" style="margin-top:8px;line-height:1.45">${escapeHtml(r.desc)}</div>
            </div>
            <div>
              <button class="btn-primary" style="background:linear-gradient(90deg,#6366f1,#8b5cf6);border:0;padding:6px 14px;font-size:12px" onclick="triggerAiAction('${escapeHtml(r.cta)}')">${escapeHtml(r.cta)}</button>
            </div>
          </div>
        `).join("")}
      </div>
    </div>
  `;
}

function renderDnaWebDashboard() {
  const futureSections = [
  ];

  const futureCards = futureSections.map(f => `
    <div class="kpi-card" style="cursor:pointer;display:flex;flex-direction:column;justify-content:space-between;gap:8px;" onclick="selectSection('${f.id}')">
      <div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <span style="font-weight:700;font-size:14px;color:#fff">${escapeHtml(f.label)}</span>
          <span class="badge provider" style="font-size:10px">In arrivo</span>
        </div>
        <div class="detail-sub" style="margin-top:6px;line-height:1.45">${escapeHtml(f.desc)}</div>
      </div>
      <div style="font-size:11px;color:#60a5fa;font-weight:600">Apri modulo →</div>
    </div>
  `).join("");

  return `
    <div class="section-banner">
      <h2>🧭 Dashboard DNA WEB ${renderInfoSvg("Dashboard")}</h2>
      <p>Panoramica unificata di Domini, SEO e voci future di DNA Web.</p>
    </div>

    <div style="display:flex;flex-direction:column;gap:28px;">
      <section>
        <div class="section-banner" style="margin-bottom:12px">
          <h3>🌐 Domini ${renderInfoSvg("Domini")}</h3>
          <p>Gestione centralizzata dei domini, provider, DNS, certificati SSL e stato dei siti web.</p>
        </div>
        ${renderKpis()}
        <div class="content-grid">
          ${renderTable()}
          ${renderDetail()}
        </div>
        ${renderBottomRow()}
      </section>

      <section style="padding-top:16px;border-top:1px solid var(--border);">
        ${typeof renderSeoSection === "function" ? renderSeoSection() : ""}
      </section>

      <section style="padding-top:16px;border-top:1px solid var(--border);">
        ${typeof renderAnalyticsSection === "function" ? renderAnalyticsSection() : ""}
      </section>

      <section style="padding-top:16px;border-top:1px solid var(--border);">
        ${typeof renderPerformanceSection === "function" ? renderPerformanceSection() : ""}
      </section>

      <section style="padding-top:16px;border-top:1px solid var(--border);">
        ${typeof renderSicurezzaSection === "function" ? renderSicurezzaSection() : ""}
      </section>

      <section style="padding-top:16px;border-top:1px solid var(--border);">
        ${typeof renderSocialSection === "function" ? renderSocialSection() : ""}
      </section>

      <section style="padding-top:16px;border-top:1px solid var(--border);">
        ${typeof renderAiInsightsSection === "function" ? renderAiInsightsSection() : ""}
      </section>

      <section style="padding-top:16px;border-top:1px solid var(--border);">
        <div class="section-banner" style="margin-bottom:12px">
          <h3>🚀 Voci Future ${renderInfoSvg("Voci Future", "Prossimi moduli e funzionalità in sviluppo nella suite DNA Web.")}</h3>
          <p>Prossimi moduli in fase di sviluppo all'interno della suite DNA Web.</p>
        </div>
        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(210px,1fr))">
          ${futureCards}
        </div>
      </section>
    </div>
  `;
}

function renderSectionBody(activeSection, currentTabObj) {
  if (activeSection === "dashboard") {
    return renderDnaWebDashboard();
  }
  if (activeSection === "domini") {
    return `
      <div class="section-banner">
        <h2>🌐 Domini ${renderInfoSvg("Domini")}</h2>
        <p>Gestione centralizzata dei domini, provider, DNS, certificati SSL e stato dei siti web.</p>
      </div>
      ${renderKpis()}
      <div class="content-grid">
        ${renderTable()}
        ${renderDetail()}
      </div>
      ${renderBottomRow()}
    `;
  }
  if (activeSection === "ai-insights" && typeof renderAiInsightsSection === "function") {
    return renderAiInsightsSection();
  }
  if (activeSection === "social" && typeof renderSocialSection === "function") {
    return renderSocialSection();
  }
  if (activeSection === "sicurezza" && typeof renderSicurezzaSection === "function") {
    return renderSicurezzaSection();
  }
  if (activeSection === "performance" && typeof renderPerformanceSection === "function") {
    return renderPerformanceSection();
  }
  if (activeSection === "analytics" && typeof renderAnalyticsSection === "function") {
    return renderAnalyticsSection();
  }
  if (activeSection === "seo" && typeof renderSeoSection === "function") {
    return renderSeoSection();
  }
  return `
    <div class="panel">
      <div class="detail-title">${escapeHtml(currentTabObj.label)}</div>
      <div class="detail-sub" style="margin-top:6px">
        Modulo <strong>${escapeHtml(currentTabObj.label)}</strong> in preparazione per DNA Web.
      </div>
    </div>
  `;
}
let __searchDebounceTimer = null;
function handleLiveSearch(setterFn, value, inputEl) {
  setterFn(value);
  clearTimeout(__searchDebounceTimer);
  __searchDebounceTimer = setTimeout(() => {
    const activeId = inputEl && inputEl.id ? inputEl.id : null;
    const selStart = inputEl ? inputEl.selectionStart : null;
    const selEnd = inputEl ? inputEl.selectionEnd : null;
    render();
    if (activeId) {
      const nextEl = document.getElementById(activeId);
      if (nextEl) {
        nextEl.focus();
        if (selStart !== null && selEnd !== null && typeof nextEl.setSelectionRange === "function") {
          try { nextEl.setSelectionRange(selStart, selEnd); } catch (_) {}
        }
      }
    }
  }, 60);
}

function render() {
  const root = document.getElementById("app");
  const isEmbed = new URLSearchParams(window.location.search).get("embed") === "1" || window.self !== window.top;
  const isDashboard = state.activeSection === "dashboard";
  const isDomini = state.activeSection === "domini";
  const currentTabObj = TABS.find(t => t.id === state.activeSection) || TABS[0];

  root.innerHTML = `
    ${isEmbed ? "" : `<header class="topbar">
      <div class="brand-box">
        <div class="brand-logo">DNA</div>
        <div>
          <div class="brand-title">DNA Hub</div>
          <div class="brand-sub">Centro operativo infrastrutture e servizi digitali</div>
        </div>
      </div>
      <div class="user-pill">
        <span>web.hub.dnainformatica.com</span>
        <div class="avatar">AN</div>
      </div>
    `}</header>

    <div class="shell" style="${isEmbed ? 'grid-template-columns:1fr;min-height:auto' : ''}">
      ${isEmbed ? "" : `<aside class="sidebar">
        <div class="nav-item">🏠 Dashboard</div>
        <div class="nav-item">🖥️ VPS Manager</div>
        <div class="nav-item active-parent">🌐 DNA Web ▾</div>
        <div class="sub-nav">
          ${TABS.map(t => `
            <div class="sub-item ${state.activeSection === t.id ? "active" : ""}" onclick="selectSection('${t.id}')">
              <span>•</span><span>${t.label}</span>
            </div>
          `).join("")}
        </div>
        <div class="nav-item">📁 Progetti</div>
        <div class="nav-item">⚙️ Servizi</div>
        <div class="nav-item">📚 DNA Knowledge</div>
        <div class="nav-item">👥 Utenti e Accessi</div>
        <div class="nav-item">🛠️ Impostazioni</div>
      `}</aside>

      <main class="main">
        <div class="module-header">
          <div class="module-title-wrap">
            <div class="module-icon">🌐</div>
            <div>
              <div class="module-title"><span>DNA Web</span>${renderInfoSvg("DNA Web")}</div>
              <div class="module-desc">Gestione domini, siti, SEO, performance e presenza digitale</div>
            </div>
          </div>
          <div class="top-tabs">${renderTopTabs()}</div>
        </div>

        ${renderSectionBody(state.activeSection, currentTabObj)}
      </main>
    </div>
  `;
}

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, m => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[m]));
}

function selectSection(id) {
  if (typeof syncFromHub === 'function') syncFromHub(); state.activeSection = id; render(); }
function setFilter(f) { state.filter = f; fetchDomains();
fetchModules(); }
function setQuery(q) { state.query = q; fetchDomains(); }
function selectDomain(id) { state.selectedId = id; render(); }
function setDetailTab(tab) { state.detailTab = tab; render(); }
function toggleAddForm() { state.showAddForm = !state.showAddForm; render(); }

async function submitNewDomain(e) {
  e.preventDefault();
  const body = {
    name: document.getElementById("newName").value,
    domain: document.getElementById("newDomain").value,
    provider: document.getElementById("newProvider").value || "Aruba",
    expires_at: document.getElementById("newExpires").value || "2027-06-30",
  };
  await fetch("/api/domains", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  state.showAddForm = false;
  await fetchDomains();
}

async function removeDomain(id) {
  await fetch(`/api/domains/${id}`, { method: "DELETE" });
  if (state.selectedId === id) state.selectedId = null;
  await fetchDomains();
}

async function runDomainCheck(id) {
  await fetch(`/api/domains/${id}/check`);
  await fetchDomains();
}

fetchDomains();

function applyHubTheme(themeObj) {
  if (!themeObj || typeof themeObj !== "object") return;
  const mode = themeObj.theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = mode;
  document.documentElement.dataset.hubTheme = mode;
  if (document.body) {
    document.body.classList.toggle("theme-light", mode === "light");
  }

  const accents = {
    emerald: { main: "#10b981", soft: "rgba(16, 185, 129, 0.16)" },
    blue: { main: "#2563eb", soft: "rgba(37, 99, 235, 0.16)" },
    purple: { main: "#7c3aed", soft: "rgba(124, 58, 237, 0.16)" },
    amber: { main: "#f59e0b", soft: "rgba(245, 158, 11, 0.16)" },
    rose: { main: "#e11d48", soft: "rgba(225, 29, 72, 0.16)" },
    gold: { main: "#eab308", soft: "rgba(234, 179, 8, 0.18)" },
  };
  const chosen = accents[themeObj.accent] || accents.emerald;
  document.documentElement.style.setProperty("--blue", chosen.main);
  document.documentElement.style.setProperty("--blue-soft", chosen.soft);
  document.documentElement.style.setProperty("--hub-accent", chosen.main);
  document.documentElement.style.setProperty("--green", chosen.main);
  document.documentElement.style.setProperty("--green-soft", chosen.soft);

  if (document.body) {
    document.body.classList.toggle("compact-ui", Boolean(themeObj.compact_ui));
    document.body.classList.toggle("no-animations", themeObj.animations === false);
  }
}

async function syncFromHub() {
  try {
    const res = await fetch("/api/hub/sync", { cache: "no-store" });
    if (!res.ok) return;
    const hubData = await res.json();
    state.hubSync = hubData;
    // Il tema è event-driven (postMessage), non polling: rimosso applyHubTheme qui
    const extra = Array.isArray(hubData?.domains_from_hub) ? hubData.domains_from_hub : (Array.isArray(hubData?.projects) ? hubData.projects : []);
    if (Array.isArray(state.domains) && hubData?.hub_reachable !== false) {
      const hubDomSet = new Set(extra.map(x => (x.domain || "").toLowerCase()).filter(Boolean));
      const hubIdSet = new Set(extra.map(x => String(x.id || "")).filter(Boolean));
      state.domains = state.domains.filter(d => d.source !== "dna_hub" || hubDomSet.has((d.domain || "").toLowerCase()) || hubIdSet.has(String(d.id)));
      const seenDom = new Set(state.domains.map(d => (d.domain || "").toLowerCase()));
      const seenId = new Set(state.domains.map(d => String(d.id)));
      for (const item of extra) {
        const domKey = (item.domain || "").toLowerCase();
        const idKey = String(item.id || "");
        if ((domKey && seenDom.has(domKey)) || (idKey && seenId.has(idKey))) continue;
        state.domains.push({
          ...item,
          id: item.id,
          name: item.name || item.domain || item.id,
          domain: item.domain || "",
          status: item.status || "Online",
          ssl_valid: item.ssl_valid ?? true,
          dns_status: item.dns_status || "OK",
          provider: item.provider || "Aruba Cloud",
          hosting: item.hosting || "VPS",
          vps: item.vps || "VPS 01",
          days_left: item.days_left ?? 365,
          dns_records: item.dns_records || [],
          architecture: item.architecture || ["Internet", "DNS", "VPS 01", "Nginx", "DNA Hub"],
        });
        if (domKey) seenDom.add(domKey);
        if (idKey) seenId.add(idKey);
      }
    }
    if (typeof render === "function") {
      render();
    }
  } catch (err) {
    // Fallback silenzioso se DNA Hub non risponde
  }
}

// Applica subito il tema salvato per evitare flash scuro all'avvio
try {
  const savedTheme = localStorage.getItem("dna_hub_theme");
  if (savedTheme) {
    applyHubTheme({
      theme: savedTheme === "light" ? "light" : "dark",
      accent: localStorage.getItem("dna_hub_accent") || "gold"
    });
  }
} catch (e) {}

syncFromHub();

if (!window.__dnaHubPollStarted) {
window.__dnaHubPollStarted = true;
setInterval(() => {
if (typeof syncFromHub === "function") syncFromHub();
}, 4000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && typeof syncFromHub === "function") syncFromHub();
});
window.addEventListener("focus", () => {
  if (typeof syncFromHub === "function") syncFromHub();
});
}


let __lastParentTheme = null;
let __lastParentThemeAt = 0;

let __appliedThemeSig = "";
window.addEventListener("message", (ev) => {
  const data = ev?.data;
  if (!data || data.type !== "dna-hub-theme") return;
  const nextTheme = { theme: data.theme === "light" ? "light" : "dark", accent: data.accent || "gold" };
  const sig = `${nextTheme.theme}|${nextTheme.accent}`;
  const prevTheme = __lastParentTheme;
  __lastParentTheme = nextTheme;
  __lastParentThemeAt = Date.now();
  const changed = !prevTheme || prevTheme.theme !== nextTheme.theme || prevTheme.accent !== nextTheme.accent || data.force === true;
  if (!changed && __appliedThemeSig === sig) return;
  __appliedThemeSig = sig;
  if (typeof applyHubTheme === "function") {
    applyHubTheme(nextTheme);
  }
  // Nessun render(): il tema è solo CSS, non ricostruisce il DOM
});
if (window.parent && window.parent !== window) {
  try { window.parent.postMessage({ type: "dna-web-ready" }, "*"); } catch (e) {}
}
