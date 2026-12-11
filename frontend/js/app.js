const state = {
  filter: "all",
  query: "",
  domains: [],
  selectedId: null,
  detailTab: "generale",
  kpis: { total: 0, online: 0, offline: 0, ssl_valid: 0, expiring: 0, expired: 0 },
  activities: [],
  showAddForm: false,
  activeSection: (new URLSearchParams(window.location.search).get("section") || "domini"),
};

const TABS = [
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

function render() {
  const root = document.getElementById("app");
  const isEmbed = new URLSearchParams(window.location.search).get("embed") === "1" || window.self !== window.top;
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

        ${isDomini ? `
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
        ` : `
          <div class="panel">
            <div class="detail-title">${escapeHtml(currentTabObj.label)}</div>
            <div class="detail-sub" style="margin-top:6px">
              Modulo <strong>${escapeHtml(currentTabObj.label)}</strong> pronto per essere collegato dopo il completamento di <strong>Domini</strong>.
            </div>
          </div>
        `}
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
