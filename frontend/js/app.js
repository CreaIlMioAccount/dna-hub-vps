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

function renderTopTabs() {
  return TABS.map(t => `
    <button class="tab-btn ${state.activeSection === t.id ? "active" : ""}" onclick="selectSection('${t.id}')">
      ${t.label}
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
          <input class="search-input" placeholder="Cerca dominio, nome o provider..." value="${escapeHtml(state.query)}" oninput="setQuery(this.value)" />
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

  const rowsHtml = filtered.map(s => {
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
      <h2>📊 SEO</h2>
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
            <input class="search-input" placeholder="Cerca sito o dominio..." value="${escapeHtml(state.seoQuery)}" oninput="setSeoQuery(this.value)" />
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


function renderDnaWebDashboard() {
  const futureSections = [
    { id: "analytics", label: "Analytics", desc: "Traffico web, sessioni, sorgenti e comportamento utenti." },
    { id: "performance", label: "Performance", desc: "Core Web Vitals, tempi di risposta e velocità di caricamento." },
    { id: "sicurezza", label: "Sicurezza", desc: "Intestazioni HTTP, vulnerabilità, firewall e monitoraggio minacce." },
    { id: "social", label: "Social", desc: "Presenza social, engagement, condivisioni e campagne collegate." },
    { id: "ai-insights", label: "AI Insights", desc: "Analisi predittiva, suggerimenti automatici e sintesi operative." },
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
      <h2>🧭 Dashboard DNA WEB</h2>
      <p>Panoramica unificata di Domini, SEO e voci future di DNA Web.</p>
    </div>

    <div style="display:flex;flex-direction:column;gap:28px;">
      <section>
        <div class="section-banner" style="margin-bottom:12px">
          <h3>🌐 Domini</h3>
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
        <div class="section-banner" style="margin-bottom:12px">
          <h3>🚀 Voci Future</h3>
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
        <h2>🌐 Domini</h2>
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
              <div class="module-title">DNA Web</div>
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

function selectSection(id) { state.activeSection = id; render(); }
function setFilter(f) { state.filter = f; fetchDomains(); }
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
