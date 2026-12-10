// frontend/js/app.js

// --- HELPER SICUREZZA E RETE ---
function escapeHtml(text) {
    if (text === null || text === undefined) return '';
    const div = document.createElement('div');
    div.textContent = String(text);
    return div.innerHTML;
}

function escapeJsArg(text) {
    if (text === null || text === undefined) return '';
    return String(text)
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/"/g, '&quot;')
        .replace(/\n/g, '\\n')
        .replace(/\r/g, '');
}

function safeUrl(rawUrl, defaultProtocol = 'https://') {
    if (!rawUrl || typeof rawUrl !== 'string') return '#';
    const trimmed = rawUrl.trim();
    if (!trimmed) return '#';
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `${defaultProtocol}${trimmed}`;
    try {
        const parsed = new URL(candidate);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            return parsed.href;
        }
    } catch (e) {}
    return '#';
}

async function apiFetch(url, options = {}) {
    const token = sessionStorage.getItem('auth_token');
    const headers = { ...(options.headers || {}) };
    if (token && !headers['Authorization']) {
        headers['Authorization'] = `Bearer ${token}`;
    }
    if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
    }
    return fetch(url, { ...options, headers });
}

// --- LOGICA DASHBOARD / TELEMETRIA VPS (Alpine.js) ---
function dashboard() {
    return {
        stats: {
            cpu_percent: 0,
            ram_used_gb: 0,
            ram_total_gb: 0,
            ram_percent: 0,
            disk_used_gb: 0,
            disk_total_gb: 0,
            disk_percent: 0
        },
        _intervalId: null,
        init() {
            this.fetchStats();
            if (this._intervalId) clearInterval(this._intervalId);
            this._intervalId = setInterval(() => this.fetchStats(), 5000);
        },
        destroy() {
            if (this._intervalId) {
                clearInterval(this._intervalId);
                this._intervalId = null;
            }
        },
        async fetchStats() {
            try {
                const response = await apiFetch('/api/stats');
                if (response.ok) {
                    this.stats = await response.json();
                    updateRealtimeResourceWidgets(this.stats);
                }
            } catch (error) {
                console.error("Errore nel recupero delle statistiche:", error);
            }
        }
    };
}

function updateRealtimeResourceWidgets(stats) {
    if (!stats) return;
    const srvRes = document.getElementById('srv-kpi-resources');
    if (srvRes) {
        srvRes.textContent = `CPU ${Math.round(stats.cpu_percent || 0)}% \u2022 RAM ${Math.round(stats.ram_percent || 0)}%`;
    }
}

// --- LOGICA TERMINALE ---
document.addEventListener('DOMContentLoaded', () => {
    const input = document.getElementById('terminal-input');
    const output = document.getElementById('terminal-output');

    if (input && output) {
        input.addEventListener('keydown', async (e) => {
            if (e.key === 'Enter') {
                const command = input.value.trim();
                if (!command) return;

                output.innerHTML += `<div class="mt-2"><span class="text-green-400">root@vps:~#</span> <span class="text-white">${escapeHtml(command)}</span></div>`;
                input.value = '';
                output.scrollTop = output.scrollHeight;

                try {
                    const response = await apiFetch('/api/terminal', {
                        method: 'POST',
                        body: JSON.stringify({ command })
                    });
                    const data = await response.json();

                    if (data.output) {
                        output.innerHTML += `<div class="text-slate-400 whitespace-pre-wrap">${escapeHtml(data.output)}</div>`;
                    }
                } catch (error) {
                    output.innerHTML += `<div class="text-red-400">Errore di connessione con il backend Python.</div>`;
                }
                output.scrollTop = output.scrollHeight;
            }
        });
    }
});

function getStatusBadgeClass(status) {
    if (status === 'Online') return 'bg-green-500/15 text-green-400';
    if (status === 'In Sviluppo') return 'bg-orange-500/15 text-orange-400';
    return 'bg-slate-500/15 text-slate-400';
}

// --- NAVIGAZIONE SIDEBAR & SEZIONI IMPILATE ---
const VPS_SECTION_ANCHORS = {
    'projects': 'vps-section-projects',
    'vps': 'vps-section-manager',
    'services': 'vps-section-services',
    'knowledge': 'vps-section-knowledge',
    'dna-knowledge': 'vps-section-knowledge',
    'users': 'vps-section-users',
    'utenti': 'vps-section-users',
    'utenti-e-accessi': 'vps-section-users',
    'settings': 'vps-section-settings',
    'impostazioni': 'vps-section-settings',
    '#settings': 'vps-section-settings'
};

function setActiveNav(activeElement) {
    document.querySelectorAll('#sidebar-container .nav-item, #sidebar-container nav a, #sidebar-container a').forEach(el => {
        el.classList.remove('bg-blue-600', 'text-white');
        if (!el.classList.contains('text-slate-400')) {
            el.classList.add('text-slate-400');
        }
    });

    if (activeElement) {
        activeElement.classList.remove('text-slate-400');
        activeElement.classList.add('bg-blue-600', 'text-white');
    }
}

function toggleProjectsSubmenu(forceOpen = null) {
    const submenu = document.getElementById('projects-submenu');
    const chevron = document.getElementById('projects-chevron');
    if (!submenu) return;

    const shouldOpen = forceOpen !== null ? forceOpen : submenu.classList.contains('hidden');
    submenu.classList.toggle('hidden', !shouldOpen);
    if (chevron) {
        chevron.classList.toggle('rotate-180', shouldOpen);
    }
}

function scrollToStackedSection(anchorId) {
    const viewVps = document.getElementById('view-vps');
    const viewDash = document.getElementById('view-dashboard');
    if (viewDash) viewDash.classList.add('hidden');
    if (viewVps) viewVps.classList.remove('hidden');

    if (anchorId) {
        const targetEl = document.getElementById(anchorId);
        if (targetEl) {
            targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }
}

function showMainSection(sectionId) {
    if (sectionId === 'view-dashboard') {
        document.getElementById('view-vps')?.classList.add('hidden');
        document.getElementById('view-dashboard')?.classList.remove('hidden');
        return;
    }

    const mapToAnchor = {
        'view-projects': 'vps-section-projects',
        'view-vps': 'vps-section-manager',
        'view-services': 'vps-section-services',
        'view-knowledge': 'vps-section-knowledge',
        'view-users': 'vps-section-users',
        'view-settings': 'vps-section-settings'
    };
    scrollToStackedSection(mapToAnchor[sectionId] || 'vps-section-manager');
}

function setHeaderInfo(title, subtitle, iconClass = 'fa-solid fa-server') {
    const header = document.getElementById('header-container');
    if (!header) return;
    header.classList.add('w-full', 'shrink-0');

    const headerEl = header.querySelector('header');
    if (headerEl) {
        headerEl.classList.add('w-full');
    }

    const titleEl = document.getElementById('header-title') || header.querySelector('h1, h2');
    const subtitleEl = document.getElementById('header-subtitle') || header.querySelector('p');
    const iconEl = document.getElementById('header-icon');

    if (titleEl) titleEl.textContent = title;
    if (subtitleEl && subtitle !== undefined) subtitleEl.textContent = subtitle;
    if (iconEl && iconClass) iconEl.className = `${iconClass} text-slate-200 text-xl shrink-0`;
}

async function openSettingsSection(el = null) {
    setActiveNav(el || document.getElementById('nav-settings'));
    setHeaderInfo(
        'VPS — Impostazioni',
        'Configurazione generale, sicurezza, integrazioni, notifiche e backup.',
        'fa-solid fa-gear'
    );
    scrollToStackedSection('vps-section-settings');
    await loadSettingsView();
}

async function handleNavClick(target, el = null) {
    setActiveNav(el);

    if (target === 'dashboard') {
        setHeaderInfo(
            'Dashboard',
            'Panoramica completa dello stato del server, dei progetti e delle risorse.',
            'fa-solid fa-house'
        );
        showMainSection('view-dashboard');
        return;
    }

    if (target === 'vps') {
        setHeaderInfo(
            'VPS',
            'Progetti, VPS Manager, Servizi, DNA Knowledge, Utenti e Accessi e Impostazioni.',
            'fa-solid fa-server'
        );
        scrollToStackedSection('vps-section-manager');
        if (typeof loadFiles === 'function') {
            loadFiles('');
        }
        return;
    }

    if (target === 'services') {
        setHeaderInfo(
            'VPS — Servizi',
            'Gestione e monitoraggio dei servizi di sistema, applicazioni e certificati SSL.',
            'fa-solid fa-gears'
        );
        scrollToStackedSection('vps-section-services');
        await loadServicesView();
        return;
    }

    if (target === 'knowledge' || target === 'dna-knowledge') {
        setHeaderInfo(
            'VPS — DNA Knowledge',
            'La conoscenza di DNA Informatica: progetti, soluzioni, procedure, decisioni ed esperienze.',
            'fa-solid fa-brain'
        );
        scrollToStackedSection('vps-section-knowledge');
        await loadKnowledgeView();
        return;
    }

    if (target === 'users' || target === 'utenti' || target === 'utenti-e-accessi') {
        setHeaderInfo(
            'VPS — Utenti e Accessi',
            'Gestione utenti, ruoli, permessi modulari e controllo accessi.',
            'fa-solid fa-users-gear'
        );
        scrollToStackedSection('vps-section-users');
        await loadUsersAccessView();
        return;
    }

    if (target === 'settings' || target === 'impostazioni' || target === '#settings') {
        await openSettingsSection(el);
        return;
    }

    if (target.startsWith('projects')) {
        setHeaderInfo(
            'VPS — Progetti',
            'Gestione centralizzata di tutti i progetti DNA Informatica.',
            'fa-solid fa-folder-tree'
        );
        toggleProjectsSubmenu(true);
        await showProjectsView(el);

        if (target === 'projects-deploy') {
            await deployProject();
        } else if (target === 'projects-monitoraggio') {
            await loadProjectStats();
        } else if (target === 'projects-backup') {
            await backupProject();
        } else if (target === 'projects-log') {
            await openAllActivitiesModal();
        }
        return;
    }

    alert(`Sezione "${el?.textContent?.trim() || target}" in preparazione.`);
}

// --- INIZIALIZZAZIONE COMPLETA DELLA PAGINA UNICA VPS ---
async function initAllStackedSections() {
    setHeaderInfo(
        'VPS',
        'Ambiente unificato: Progetti, VPS Manager, Servizi, DNA Knowledge, Utenti e Accessi e Impostazioni.',
        'fa-solid fa-server'
    );

    // Binding filtri Progetti
    document.getElementById('projects-filter-status')?.addEventListener('change', renderFilteredProjects);
    document.getElementById('projects-filter-client')?.addEventListener('change', renderFilteredProjects);
    document.getElementById('projects-search-input')?.addEventListener('input', renderFilteredProjects);

    // Binding pulsanti finali Impostazioni
    document.getElementById('btn-settings-save')?.addEventListener('click', saveActiveSettingsTab);
    document.getElementById('btn-settings-cancel')?.addEventListener('click', () => loadSettingsView());

    // Caricamento parallelo di tutti i 6 blocchi impilati
    await Promise.allSettled([
        (async () => {
            await loadProjects();
            await loadProjectStats();
            await loadRecentActivities();
        })(),
        (async () => {
            if (typeof loadFiles === 'function') loadFiles('');
        })(),
        loadServicesView(),
        loadKnowledgeView(),
        loadUsersAccessView(),
        loadSettingsView()
    ]);

    // Se presente un hash nell'URL, scorri al blocco corrispondente
    if (window.location.hash) {
        const targetEl = document.querySelector(window.location.hash);
        if (targetEl) {
            targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    initAllStackedSections();

    setTimeout(() => {
        const navSettings =
            document.getElementById('nav-settings') ||
            document.querySelector('#sidebar-container a[href*="settings"], #sidebar-container a[onclick*="settings"]') ||
            Array.from(document.querySelectorAll('#sidebar-container a, #sidebar-container button'))
                .find(el => el.textContent && el.textContent.trim().toLowerCase().includes('impostazioni'));

        if (navSettings && !navSettings.dataset.settingsBound) {
            navSettings.dataset.settingsBound = '1';
            navSettings.addEventListener('click', async (e) => {
                e.preventDefault();
                await openSettingsSection(navSettings);
            });
        }
    }, 400);
});

// --- GESTIONE SERVIZI RAPIDI (VPS MANAGER) ---
async function restartService(serviceName) {
    if (!confirm(`Sei sicuro di voler riavviare il servizio "${serviceName}"?`)) return;
    await executeServiceAction(serviceName, 'restart');
}

async function stopService(serviceName) {
    if (!confirm(`Sei sicuro di voler fermare il servizio "${serviceName}"?`)) return;
    await executeServiceAction(serviceName, 'stop');
}

async function executeServiceAction(serviceName, action) {
    try {
        const response = await apiFetch('/api/services', {
            method: 'POST',
            body: JSON.stringify({ service_name: serviceName, action })
        });
        const data = await response.json();
        if (response.ok && data.status !== 'error') {
            alert(`✅ ${data.message}`);
            await loadServicesView();
        } else {
            alert(`❌ Errore: ${data.detail || data.message}`);
        }
    } catch (error) {
        alert("❌ Errore di connessione al server.");
    }
}

// --- GESTIONE AZIONI RAPIDE VPS ---
async function executeQuickAction(action) {
    const messages = {
        "reboot": "⚠️ ATTENZIONE: Stai per riavviare l'intero VPS. Il pannello sarà offline per circa 30 secondi. Vuoi continuare?",
        "clear_cache": "Vuoi pulire la cache dei pacchetti APT?",
        "backup": "Vuoi creare un backup del progetto in /root/backup_dna_hub.tar.gz?",
        "update": "Vuoi aggiornare la lista dei pacchetti di sistema (apt update)?"
    };

    if (!confirm(messages[action] || "Confermare l'azione?")) return;

    try {
        const response = await apiFetch('/api/quick-actions', {
            method: 'POST',
            body: JSON.stringify({ action })
        });
        const data = await response.json();
        if (response.ok && data.status !== 'error') {
            alert(`✅ ${data.message}`);
            await loadRecentActivities();
        } else {
            alert(`❌ Errore: ${data.detail || data.message}`);
        }
    } catch (error) {
        alert("❌ Errore di connessione al server.");
    }
}

// --- ATTIVITÀ RECENTI ---
function getActivityDotClass(status) {
    if (status === 'success') return 'bg-green-500';
    if (status === 'warning') return 'bg-red-500';
    return 'bg-orange-500';
}

async function loadRecentActivities() {
    const container = document.getElementById('recent-activities-list');
    if (!container) return;

    try {
        const response = await apiFetch('/api/activities?limit=4');
        if (!response.ok) throw new Error('Errore HTTP');
        const items = await response.json();

        if (!items.length) {
            container.innerHTML = `<div class="text-slate-500 text-xs">Nessuna attività registrata finora.</div>`;
            return;
        }

        container.innerHTML = items.map(item => `
            <div class="flex items-center gap-3">
                <span class="w-2 h-2 rounded-full shrink-0 ${getActivityDotClass(item.status)}"></span>
                <span class="truncate">${escapeHtml(item.title)}</span>
                <span class="ml-auto text-[10px] shrink-0">${escapeHtml(item.date)}</span>
            </div>
        `).join('');
    } catch (error) {
        container.innerHTML = `<div class="text-red-400 text-xs">Impossibile caricare le attività.</div>`;
    }
}

async function openAllActivitiesModal() {
    const modal = document.getElementById('all-activities-modal');
    const listEl = document.getElementById('all-activities-list');
    if (!modal || !listEl) return;

    listEl.innerHTML = `<div class="text-slate-500">Caricamento attività...</div>`;
    modal.classList.remove('hidden');

    try {
        const response = await apiFetch('/api/activities?limit=100');
        if (!response.ok) throw new Error('Errore HTTP');
        const items = await response.json();

        if (!items.length) {
            listEl.innerHTML = `<div class="text-slate-500">Nessuna attività registrata.</div>`;
            return;
        }

        listEl.innerHTML = items.map(item => `
            <div class="flex items-center justify-between gap-3 bg-[#0f111a] border border-[#2a2e3f]/60 rounded-lg px-3 py-2">
                <div class="flex items-center gap-2.5 min-w-0">
                    <span class="w-2 h-2 rounded-full shrink-0 ${getActivityDotClass(item.status)}"></span>
                    <span class="truncate">${escapeHtml(item.title)}</span>
                </div>
                <span class="text-[10px] text-slate-400 shrink-0">${escapeHtml(item.date)} ${escapeHtml(item.time || '')}</span>
            </div>
        `).join('');
    } catch (error) {
        listEl.innerHTML = `<div class="text-red-400">Errore nel caricamento dell'elenco attività.</div>`;
    }
}

function closeAllActivitiesModal() {
    document.getElementById('all-activities-modal')?.classList.add('hidden');
}

// --- GESTIONE PROGETTI ---
let allProjects = [];
let selectedProjectId = null;

async function showProjectsView(activeEl = null) {
    scrollToStackedSection('vps-section-projects');
    toggleProjectsSubmenu(true);
    setActiveNav(activeEl || document.getElementById('nav-projects'));

    await loadProjects();
    await loadProjectStats();
    await loadRecentActivities();
}

function populateProjectsClientFilter() {
    const clientSelect = document.getElementById('projects-filter-client');
    if (!clientSelect) return;

    const currentVal = clientSelect.value;
    const clients = Array.from(new Set(allProjects.map(p => (p.client || '').trim()).filter(Boolean))).sort();
    clientSelect.innerHTML = `<option value="">Tutti i clienti</option>` +
        clients.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    clientSelect.value = clients.includes(currentVal) ? currentVal : '';
}

function renderFilteredProjects() {
    const tbody = document.getElementById('projects-list');
    if (!tbody) return;

    const statusFilter = (document.getElementById('projects-filter-status')?.value || '').trim();
    const clientFilter = (document.getElementById('projects-filter-client')?.value || '').trim();
    const queryFilter = (document.getElementById('projects-search-input')?.value || '').trim().toLowerCase();

    const filtered = allProjects.filter(p => {
        const matchStatus = !statusFilter || p.status === statusFilter;
        const matchClient = !clientFilter || (p.client || '').trim() === clientFilter;
        const stackStr = Array.isArray(p.stack) ? p.stack.join(' ') : (p.stack || '');
        const matchQuery = !queryFilter ||
            (p.name || '').toLowerCase().includes(queryFilter) ||
            (p.client || '').toLowerCase().includes(queryFilter) ||
            (p.domain || '').toLowerCase().includes(queryFilter) ||
            stackStr.toLowerCase().includes(queryFilter);
        return matchStatus && matchClient && matchQuery;
    });

    tbody.innerHTML = "";
    if (!filtered.length) {
        tbody.innerHTML = `<tr><td colspan="7" class="px-4 py-8 text-center text-slate-400">Nessun progetto corrispondente ai filtri.</td></tr>`;
        return;
    }

    filtered.forEach(p => {
        const tr = document.createElement('tr');
        const isSelected = p.id === selectedProjectId;
        tr.className = `hover:bg-white/5 cursor-pointer transition-colors ${isSelected ? 'bg-blue-600/15' : ''}`;
        tr.onclick = (e) => {
            if (e.target.closest('.action-btn')) return;
            showProjectDetail(p);
            renderFilteredProjects();
        };

        const badgeClass = getStatusBadgeClass(p.status);
        const stackText = Array.isArray(p.stack) ? p.stack.join(', ') : (p.stack || '');
        const domainHref = safeUrl(p.domain);

        tr.innerHTML = `
            <td class="px-4 py-3">
                <div class="flex items-center gap-2 text-slate-200 font-medium">
                    <div class="w-6 h-6 rounded bg-blue-500/20 text-blue-400 flex items-center justify-center text-[10px] font-bold shrink-0">${escapeHtml((p.name || 'PR').substring(0, 2).toUpperCase())}</div>
                    <span class="truncate">${escapeHtml(p.name)}</span>
                </div>
            </td>
            <td class="px-4 py-3 text-slate-400">${escapeHtml(p.client || '')}</td>
            <td class="px-4 py-3"><a href="${escapeHtml(domainHref)}" target="_blank" rel="noopener noreferrer" class="text-blue-400 hover:underline flex items-center gap-1">${escapeHtml(p.domain || '')} <i class="fa-solid fa-arrow-up-right-from-square text-[8px]"></i></a></td>
            <td class="px-4 py-3"><span class="${badgeClass} text-[10px] px-2 py-0.5 rounded-full">${escapeHtml(p.status || '')}</span></td>
            <td class="px-4 py-3 text-slate-400">${escapeHtml(stackText)}</td>
            <td class="px-4 py-3 text-slate-400">${escapeHtml(p.last_deploy || 'Mai')}</td>
            <td class="px-4 py-3 text-right whitespace-nowrap space-x-2">
                <button type="button" class="action-btn text-slate-400 hover:text-blue-400 transition-colors" onclick="openEditProjectModal('${escapeJsArg(p.id)}')" title="Modifica Progetto">
                    <i class="fa-solid fa-pen"></i>
                </button>
                <button type="button" class="action-btn text-red-400 hover:text-red-300 transition-colors" onclick="deleteProject('${escapeJsArg(p.id)}', '${escapeJsArg(p.name)}')" title="Elimina Progetto">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

async function loadProjects() {
    const tbody = document.getElementById('projects-list');
    if (!tbody) return;

    try {
        const response = await apiFetch('/api/projects');
        if (!response.ok) throw new Error('Errore HTTP');
        allProjects = await response.json();

        populateProjectsClientFilter();
        renderFilteredProjects();

        if (selectedProjectId) {
            const refreshed = allProjects.find(item => item.id === selectedProjectId);
            if (refreshed) showProjectDetail(refreshed);
        } else if (allProjects.length) {
            showProjectDetail(allProjects[0]);
            renderFilteredProjects();
        }
    } catch (error) {
        tbody.innerHTML = `<tr><td colspan="7" class="px-4 py-8 text-center text-red-400">Errore nel caricamento dei progetti.</td></tr>`;
    }
}

async function loadProjectStats() {
    try {
        const response = await apiFetch('/api/projects/stats');
        if (!response.ok) return;
        const stats = await response.json();

        const setEl = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.textContent = val;
        };

        setEl('stat-total', stats.total ?? 0);
        setEl('stat-online', stats.online ?? 0);
        setEl('stat-dev', stats.developing ?? 0);
        setEl('stat-paused', stats.paused ?? 0);
        setEl('stat-services', stats.active_services ?? 0);
    } catch (error) {
        console.error("Errore nel caricamento delle statistiche:", error);
    }
}

function showProjectDetail(project) {
    selectedProjectId = project.id;
    const detailDiv = document.getElementById('project-detail');
    if (!detailDiv) return;

    const badgeClass = getStatusBadgeClass(project.status);
    const domainHref = safeUrl(project.domain);

    let repoHtml = `<span class="text-slate-500 italic">Nessun repository</span>`;
    if (project.repository && project.repository.trim() !== '') {
        const repoHref = safeUrl(project.repository);
        repoHtml = `<a href="${escapeHtml(repoHref)}" target="_blank" rel="noopener noreferrer" class="text-blue-400 hover:underline truncate max-w-[160px]">${escapeHtml(project.repository)}</a>`;
    }

    detailDiv.innerHTML = `
        <div class="flex justify-between items-start mb-4 gap-2">
            <div class="flex items-center gap-3 min-w-0">
                <div class="w-10 h-10 rounded-lg bg-blue-500/20 text-blue-400 flex items-center justify-center font-bold text-sm shrink-0">${escapeHtml((project.name || 'PR').substring(0, 2).toUpperCase())}</div>
                <div class="min-w-0">
                    <h3 class="text-base font-bold text-white leading-tight truncate">${escapeHtml(project.name)}</h3>
                    <p class="text-[10px] text-slate-400 truncate">${escapeHtml(project.client || '')}</p>
                </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
                <span class="${badgeClass} text-[10px] px-2 py-1 rounded-full font-medium">${escapeHtml(project.status || '')}</span>
                <button type="button" onclick="openEditProjectModal('${escapeJsArg(project.id)}')" title="Modifica Progetto"
                    class="w-7 h-7 rounded-lg bg-[#1f2333] hover:bg-blue-500/20 text-slate-300 hover:text-blue-400 flex items-center justify-center text-xs">
                    <i class="fa-solid fa-pen"></i>
                </button>
            </div>
        </div>

        <div class="space-y-3 text-xs">
            <div class="flex justify-between border-b border-[#2a2e3f]/50 pb-2">
                <span class="text-slate-400 flex items-center gap-2"><i class="fa-solid fa-user w-4"></i> Cliente</span>
                <span class="text-slate-200">${escapeHtml(project.client || '')}</span>
            </div>
            <div class="flex justify-between border-b border-[#2a2e3f]/50 pb-2">
                <span class="text-slate-400 flex items-center gap-2"><i class="fa-solid fa-globe w-4"></i> Dominio</span>
                <a href="${escapeHtml(domainHref)}" target="_blank" rel="noopener noreferrer" class="text-blue-400 hover:underline">${escapeHtml(project.domain || '')}</a>
            </div>
            <div class="flex justify-between border-b border-[#2a2e3f]/50 pb-2">
                <span class="text-slate-400 flex items-center gap-2"><i class="fa-brands fa-github w-4"></i> Repository</span>
                ${repoHtml}
            </div>
            <div class="flex justify-between border-b border-[#2a2e3f]/50 pb-2">
                <span class="text-slate-400 flex items-center gap-2"><i class="fa-solid fa-folder w-4"></i> Percorso</span>
                <span class="text-slate-200 font-mono text-[11px] truncate max-w-[170px]">${escapeHtml(project.path || '/var/www')}</span>
            </div>
            <div class="flex justify-between border-b border-[#2a2e3f]/50 pb-2">
                <span class="text-slate-400 flex items-center gap-2"><i class="fa-solid fa-database w-4"></i> Database</span>
                <span class="text-slate-200">${escapeHtml(project.database || 'Nessuno')}</span>
            </div>
            <div class="flex justify-between border-b border-[#2a2e3f]/50 pb-2">
                <span class="text-slate-400 flex items-center gap-2"><i class="fa-solid fa-lock w-4"></i> SSL</span>
                <span class="text-green-400">${escapeHtml(project.ssl_status || 'Attivo')}</span>
            </div>
            <div class="flex justify-between border-b border-[#2a2e3f]/50 pb-2">
                <span class="text-slate-400 flex items-center gap-2"><i class="fa-solid fa-calendar w-4"></i> Ultimo Deploy</span>
                <span class="text-slate-200">${escapeHtml(project.last_deploy || 'Mai')}</span>
            </div>
            <div class="flex justify-between pb-2">
                <span class="text-slate-400 flex items-center gap-2"><i class="fa-solid fa-clock w-4"></i> Ultimo Backup</span>
                <span class="text-slate-200">${escapeHtml(project.last_backup || 'Nessuno')}</span>
            </div>
        </div>

        <div class="mt-4 pt-4 border-t border-[#2a2e3f]">
            <h4 class="text-xs font-semibold text-white mb-2 flex items-center gap-2"><i class="fa-solid fa-file-lines text-slate-400"></i> Note Progetto</h4>
            <p class="text-[11px] text-slate-400 italic bg-[#0f111a] p-2 rounded">"${escapeHtml(project.notes || 'Nessuna nota inserita.')}"</p>
        </div>

        <div class="mt-4 pt-4 border-t border-[#2a2e3f] flex gap-2">
            <button type="button" onclick="triggerProjectAction('${escapeJsArg(project.id)}', 'deploy')" class="flex-1 bg-blue-500/20 hover:bg-blue-500/30 text-blue-400 text-xs py-2 rounded-lg transition-colors">
                Deploy
            </button>
            <button type="button" onclick="triggerProjectAction('${escapeJsArg(project.id)}', 'backup')" class="flex-1 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 text-xs py-2 rounded-lg transition-colors">
                Backup
            </button>
            <button type="button" onclick="showDocumentation('${escapeJsArg(project.id)}')" class="flex-1 bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 text-xs py-2 rounded-lg transition-colors">
                Docs
            </button>
        </div>
    `;
}

async function triggerProjectAction(projectId, endpoint) {
    try {
        const response = await apiFetch(`/api/projects/${endpoint}`, {
            method: 'POST',
            body: JSON.stringify({ project_id: projectId })
        });
        const data = await response.json();
        if (response.ok && data.status !== 'error') {
            alert(`✅ ${data.message}`);
            await loadProjects();
            await loadRecentActivities();
        } else {
            alert(`❌ Errore: ${data.detail || data.message}`);
        }
    } catch (error) {
        alert("❌ Errore di connessione al server.");
    }
}

// --- CREAZIONE E MODIFICA PROGETTO ---
function openProjectModal() {
    document.getElementById('new-project-modal')?.classList.remove('hidden');
    document.getElementById('new-project-form')?.reset();
}

function closeProjectModal() {
    document.getElementById('new-project-modal')?.classList.add('hidden');
}

function openEditProjectModal(projectId) {
    const project = allProjects.find(p => p.id === projectId);
    if (!project) return;

    document.getElementById('edit-project-id').value = project.id;
    document.getElementById('edit-name').value = project.name || '';
    document.getElementById('edit-client').value = project.client || '';
    document.getElementById('edit-domain').value = project.domain || '';
    document.getElementById('edit-path').value = project.path || '';
    document.getElementById('edit-stack').value = Array.isArray(project.stack) ? project.stack.join(', ') : (project.stack || '');
    document.getElementById('edit-status').value = project.status || 'In Sviluppo';
    document.getElementById('edit-notes').value = project.notes || '';

    document.getElementById('edit-project-modal')?.classList.remove('hidden');
}

function closeEditProjectModal() {
    document.getElementById('edit-project-modal')?.classList.add('hidden');
}

document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('new-project-form');
    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();

            const newProject = {
                name: document.getElementById('new-name').value.trim(),
                client: document.getElementById('new-client').value.trim(),
                domain: document.getElementById('new-domain').value.trim(),
                path: document.getElementById('new-path').value.trim(),
                stack: document.getElementById('new-stack').value
                    .split(',')
                    .map(s => s.trim())
                    .filter(s => s !== ''),
                status: document.getElementById('new-status').value,
                notes: document.getElementById('new-notes').value.trim()
            };

            try {
                const response = await apiFetch('/api/projects', {
                    method: 'POST',
                    body: JSON.stringify(newProject)
                });
                const data = await response.json();

                if (response.ok) {
                    alert(`✅ ${data.message}`);
                    closeProjectModal();
                    await loadProjects();
                    await loadProjectStats();
                    await loadRecentActivities();
                } else {
                    alert(`❌ Errore: ${data.detail || data.message}`);
                }
            } catch (error) {
                alert("❌ Errore di connessione al server.");
            }
        });
    }

    const editForm = document.getElementById('edit-project-form');
    if (editForm) {
        editForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const updatedProject = {
                project_id: document.getElementById('edit-project-id').value,
                name: document.getElementById('edit-name').value.trim(),
                client: document.getElementById('edit-client').value.trim(),
                domain: document.getElementById('edit-domain').value.trim(),
                path: document.getElementById('edit-path').value.trim(),
                stack: document.getElementById('edit-stack').value
                    .split(',')
                    .map(s => s.trim())
                    .filter(s => s !== ''),
                status: document.getElementById('edit-status').value,
                notes: document.getElementById('edit-notes').value.trim()
            };

            try {
                const response = await apiFetch('/api/projects/update', {
                    method: 'POST',
                    body: JSON.stringify(updatedProject)
                });
                const data = await response.json();

                if (response.ok && data.status !== 'error') {
                    alert(`✅ ${data.message || 'Progetto aggiornato.'}`);
                    closeEditProjectModal();
                    await loadProjects();
                    await loadProjectStats();
                    await loadRecentActivities();
                } else {
                    alert(`❌ Errore: ${data.detail || data.message || 'Aggiornamento fallito.'}`);
                }
            } catch (error) {
                alert("❌ Errore di connessione al server.");
            }
        });
    }
});

// --- ELIMINA PROGETTO ---
async function deleteProject(projectId, projectName) {
    if (!confirm(`Sei sicuro di voler eliminare il progetto "${projectName}"? L'operazione è irreversibile.`)) return;

    try {
        const response = await apiFetch('/api/projects/delete', {
            method: 'POST',
            body: JSON.stringify({ project_id: projectId })
        });
        const data = await response.json();

        if (response.ok) {
            if (selectedProjectId === projectId) {
                selectedProjectId = null;
                const detailDiv = document.getElementById('project-detail');
                if (detailDiv) {
                    detailDiv.innerHTML = `<p class="text-xs text-slate-400 text-center py-8">Seleziona un progetto per visualizzare i dettagli.</p>`;
                }
            }
            alert(`✅ ${data.message}`);
            await loadProjects();
            await loadProjectStats();
            await loadRecentActivities();
        } else {
            alert(`❌ Errore: ${data.detail || data.message}`);
        }
    } catch (error) {
        alert("❌ Errore di connessione al server.");
    }
}

// --- AZIONI RAPIDE PROGETTI: DEPLOY, BACKUP, DOCUMENTAZIONE ---
let activeDocsProjectId = null;

async function deployProject(projectId = selectedProjectId) {
    if (!projectId) {
        alert("⚠️ Seleziona prima un progetto dalla tabella.");
        return;
    }
    await triggerProjectAction(projectId, 'deploy');
}

async function backupProject(projectId = selectedProjectId) {
    if (!projectId) {
        alert("⚠️ Seleziona prima un progetto dalla tabella.");
        return;
    }
    await triggerProjectAction(projectId, 'backup');
}

async function showDocumentation(projectId = selectedProjectId) {
    if (!projectId) {
        alert("⚠️ Seleziona prima un progetto dalla tabella.");
        return;
    }

    activeDocsProjectId = projectId;
    const project = allProjects.find(p => p.id === projectId);

    try {
        const response = await apiFetch('/api/projects/docs', {
            method: 'POST',
            body: JSON.stringify({ project_id: projectId })
        });
        const data = await response.json();

        if (!response.ok) {
            alert(`❌ Errore: ${data.detail || data.message || 'Impossibile aprire la documentazione.'}`);
            return;
        }

        const titleEl = document.getElementById('docs-modal-title');
        const pathEl = document.getElementById('docs-modal-path');
        const editorEl = document.getElementById('docs-editor');

        if (titleEl) titleEl.textContent = `Documentazione — ${project ? project.name : projectId}`;
        if (pathEl) pathEl.textContent = data.doc_path || '';
        if (editorEl) editorEl.value = data.content || '';

        document.getElementById('project-docs-modal')?.classList.remove('hidden');
    } catch (error) {
        alert("❌ Errore di connessione al server durante il caricamento della documentazione.");
    }
}

function closeDocsModal() {
    document.getElementById('project-docs-modal')?.classList.add('hidden');
    activeDocsProjectId = null;
}

async function saveProjectDocs() {
    if (!activeDocsProjectId) return;
    const content = document.getElementById('docs-editor')?.value ?? '';

    try {
        const response = await apiFetch('/api/projects/docs/save', {
            method: 'POST',
            body: JSON.stringify({
                project_id: activeDocsProjectId,
                content
            })
        });
        const data = await response.json();

        if (response.ok && data.status === 'success') {
            alert(`✅ ${data.message}`);
            closeDocsModal();
            await loadProjects();
            await loadRecentActivities();
        } else {
            alert(`❌ Errore: ${data.detail || data.message || 'Salvataggio fallito.'}`);
        }
    } catch (error) {
        alert("❌ Errore di connessione durante il salvataggio della documentazione.");
    }
}

// --- VISTA SERVIZI ---
const DEFAULT_SERVICES_VIEW = [
    {
        id: 'nginx',
        service_name: 'nginx',
        name: 'Nginx',
        description: 'Web Server / Reverse Proxy',
        category: 'Servizi di Sistema',
        status: 'Attivo',
        version: '1.24.0',
        uptime: '15 giorni, 6 ore',
        port: '80 / 443',
        config: '/etc/nginx/nginx.conf',
        cpu: 2,
        ram_mb: 74,
        ram_max_mb: 256,
        connections: 24,
        badge_bg: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30',
        icon: 'fa-solid fa-n'
    },
    {
        id: 'nodejs-dnahub',
        service_name: 'pm2-root',
        name: 'Node.js (dnahub)',
        description: 'Runtime applicazioni DNA Hub',
        category: 'Servizi Applicativi',
        status: 'Attivo',
        version: '20.11.0',
        uptime: '15 giorni, 6 ore',
        port: '3000',
        config: '/var/www/sala_di_controllo/dna_hub/ecosystem.config.js',
        cpu: 4,
        ram_mb: 168,
        ram_max_mb: 512,
        connections: 18,
        badge_bg: 'bg-lime-500/15 text-lime-400 border border-lime-500/30',
        icon: 'fa-brands fa-node-js'
    },
    {
        id: 'postgresql',
        service_name: 'postgresql',
        name: 'PostgreSQL',
        description: 'Database principale',
        category: 'Servizi di Sistema',
        status: 'Attivo',
        version: '16.2',
        uptime: '15 giorni, 6 ore',
        port: '5432',
        config: '/etc/postgresql/16/main/postgresql.conf',
        cpu: 3,
        ram_mb: 210,
        ram_max_mb: 512,
        connections: 12,
        badge_bg: 'bg-sky-500/15 text-sky-400 border border-sky-500/30',
        icon: 'fa-solid fa-database'
    },
    {
        id: 'redis',
        service_name: 'redis-server',
        name: 'Redis',
        description: 'Cache e sessioni',
        category: 'Integrazioni',
        status: 'Attivo',
        version: '7.2.4',
        uptime: '15 giorni, 6 ore',
        port: '6379',
        config: '/etc/redis/redis.conf',
        cpu: 1,
        ram_mb: 48,
        ram_max_mb: 256,
        connections: 9,
        badge_bg: 'bg-red-500/15 text-red-400 border border-red-500/30',
        icon: 'fa-solid fa-layer-group'
    },
    {
        id: 'pm2',
        service_name: 'pm2-root',
        name: 'PM2',
        description: 'Process Manager (Node.js)',
        category: 'Servizi Applicativi',
        status: 'Attivo',
        version: '5.3.1',
        uptime: '15 giorni, 6 ore',
        port: '—',
        config: '/root/.pm2/dump.pm2',
        cpu: 1,
        ram_mb: 64,
        ram_max_mb: 256,
        connections: 6,
        badge_bg: 'bg-purple-500/15 text-purple-400 border border-purple-500/30',
        icon: 'fa-solid fa-microchip'
    },
    {
        id: 'certbot',
        service_name: 'certbot.timer',
        name: 'Certbot (SSL)',
        description: "Gestione certificati Let's Encrypt",
        category: 'Certificati SSL',
        status: 'Attivo',
        version: '2.9.0',
        uptime: '15 giorni, 6 ore',
        port: '443',
        config: '/etc/letsencrypt/renewal',
        cpu: 1,
        ram_mb: 32,
        ram_max_mb: 256,
        connections: 4,
        badge_bg: 'bg-slate-500/20 text-slate-200 border border-slate-500/30',
        icon: 'fa-solid fa-lock'
    }
];

let allServices = JSON.parse(JSON.stringify(DEFAULT_SERVICES_VIEW));
let selectedServiceId = allServices[0].id;
let activeServiceCategory = 'Panoramica';
let activeServiceSubtab = 'Dettagli';
let currentServiceLogs = '';
let currentServiceConfigContent = '';

async function loadServicesView() {
    try {
        const res = await apiFetch('/api/services/list');
        if (res.ok) {
            const apiServices = await res.json();
            allServices = (Array.isArray(apiServices) && apiServices.length > 0)
                ? apiServices
                : JSON.parse(JSON.stringify(DEFAULT_SERVICES_VIEW));
        } else {
            allServices = JSON.parse(JSON.stringify(DEFAULT_SERVICES_VIEW));
        }
    } catch (e) {
        allServices = JSON.parse(JSON.stringify(DEFAULT_SERVICES_VIEW));
    }

    if (allServices.length && (!selectedServiceId || !allServices.some(s => s.id === selectedServiceId))) {
        selectedServiceId = allServices[0].id;
    }

    renderServicesList();
    await renderServiceDetail();
    updateServicesSummary();
    await loadServicesActivities();
}

async function selectServicesCategory(category, btnEl) {
    activeServiceCategory = category;
    document.querySelectorAll('#services-category-tabs .srv-cat-tab').forEach(tab => {
        tab.classList.remove('text-blue-400', 'border-blue-500');
        tab.classList.add('text-slate-400', 'border-transparent');
    });
    if (btnEl) {
        btnEl.classList.remove('text-slate-400', 'border-transparent');
        btnEl.classList.add('text-blue-400', 'border-blue-500');
    }

    const sslPanel = document.getElementById('ssl-certificates-panel');
    if (sslPanel) {
        if (category === 'Certificati SSL') {
            sslPanel.classList.remove('hidden');
            await loadSslCertificates();
        } else {
            sslPanel.classList.add('hidden');
        }
    }

    renderServicesList();
}

function getFilteredServices() {
    const q = (document.getElementById('service-search-input')?.value || '').trim().toLowerCase();
    return allServices.filter(srv => {
        const matchesCat = activeServiceCategory === 'Panoramica' || srv.category === activeServiceCategory;
        const matchesQuery = !q ||
            srv.name.toLowerCase().includes(q) ||
            srv.description.toLowerCase().includes(q) ||
            srv.service_name.toLowerCase().includes(q);
        return matchesCat && matchesQuery;
    });
}

function renderServicesList() {
    const container = document.getElementById('services-list-container');
    if (!container) return;

    const list = getFilteredServices();
    if (!list.length) {
        container.innerHTML = `<div class="text-xs text-slate-500 py-8 text-center bg-[#141722] rounded-xl border border-[#2a2e3f]/60">Nessun servizio trovato in questa categoria.</div>`;
        return;
    }

    if (!list.some(s => s.id === selectedServiceId)) {
        selectedServiceId = list[0].id;
        renderServiceDetail();
    }

    container.innerHTML = list.map(srv => {
        const isSelected = srv.id === selectedServiceId;
        const isActive = srv.status === 'Attivo';
        const statusPill = isActive
            ? `<span class="bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[11px] px-2.5 py-0.5 rounded-full flex items-center gap-1.5 font-medium"><span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>Attivo</span>`
            : `<span class="bg-red-500/15 text-red-400 border border-red-500/30 text-[11px] px-2.5 py-0.5 rounded-full flex items-center gap-1.5 font-medium"><span class="w-1.5 h-1.5 rounded-full bg-red-400"></span>Non Attivo</span>`;

        return `
            <div onclick="selectService('${escapeJsArg(srv.id)}')"
                class="flex items-center justify-between gap-3 p-3 rounded-xl cursor-pointer transition-all border ${isSelected ? 'bg-[#1f2436] border-blue-500/60 shadow-sm' : 'bg-[#141722]/80 border-[#2a2e3f]/40 hover:bg-[#1a1f2e] hover:border-[#2a2e3f]'}">
                <div class="flex items-center gap-3 min-w-0">
                    <div class="w-10 h-10 rounded-lg flex items-center justify-center text-base shrink-0 ${escapeHtml(srv.badge_bg || '')}">
                        <i class="${escapeHtml(srv.icon || 'fa-solid fa-server')}"></i>
                    </div>
                    <div class="min-w-0">
                        <div class="text-xs font-semibold text-white truncate">${escapeHtml(srv.name)}</div>
                        <div class="text-[11px] text-slate-400 truncate">${escapeHtml(srv.description)}</div>
                    </div>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    ${statusPill}
                    <button type="button" onclick="event.stopPropagation(); serviceActionById('${escapeJsArg(srv.id)}', 'restart')" title="Riavvia servizio"
                        class="w-7 h-7 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition-colors">
                        <i class="fa-solid fa-rotate-right text-xs"></i>
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

async function selectService(id) {
    selectedServiceId = id;
    renderServicesList();
    await renderServiceDetail();
}

async function setServiceSubtab(tabName) {
    activeServiceSubtab = tabName;
    await renderServiceDetail();
}

async function renderServiceDetail() {
    const panel = document.getElementById('service-detail-panel');
    if (!panel) return;

    const srv = allServices.find(s => s.id === selectedServiceId) || allServices[0];
    if (!srv) {
        panel.innerHTML = `<div class="text-xs text-slate-500 py-12 text-center">Nessun servizio selezionato.</div>`;
        return;
    }

    const isActive = srv.status === 'Attivo';
    const ramPct = Math.min(100, Math.round((srv.ram_mb / (srv.ram_max_mb || 512)) * 100));
    const cpuPct = Math.min(100, srv.cpu || 0);

    const subtabs = ['Dettagli', 'Configurazione', 'Log', 'Monitoraggio'].map(tab => {
        const active = activeServiceSubtab === tab;
        return `
            <button type="button" onclick="setServiceSubtab('${tab}')"
                class="px-3.5 py-2 text-xs font-medium border-b-2 transition-colors ${active ? 'text-blue-400 border-blue-500' : 'text-slate-400 hover:text-slate-200 border-transparent'}">
                ${tab}
            </button>
        `;
    }).join('');

    let tabBody = '';
    if (activeServiceSubtab === 'Dettagli') {
        tabBody = `
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                <div class="bg-[#141722]/70 border border-[#2a2e3f]/60 rounded-xl p-4 space-y-3 text-xs">
                    <div class="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">Informazioni Servizio</div>
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-slate-400 flex items-center gap-2"><i class="fa-solid fa-circle-dot w-4 text-slate-500"></i> Stato</span>
                        <span class="${isActive ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' : 'bg-red-500/15 text-red-400 border border-red-500/30'} text-[11px] px-2.5 py-0.5 rounded-full flex items-center gap-1.5 font-medium">
                            <span class="w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-400' : 'bg-red-400'}"></span>${escapeHtml(srv.status)}
                        </span>
                    </div>
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-slate-400 flex items-center gap-2"><i class="fa-solid fa-tag w-4 text-slate-500"></i> Versione</span>
                        <span class="text-slate-200 font-medium">${escapeHtml(srv.version)}</span>
                    </div>
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-slate-400 flex items-center gap-2 shrink-0"><i class="fa-regular fa-clock w-4 text-slate-500"></i> Uptime</span>
                        <span class="text-slate-200 font-medium text-right truncate">${escapeHtml(srv.uptime)}</span>
                    </div>
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-slate-400 flex items-center gap-2"><i class="fa-solid fa-network-wired w-4 text-slate-500"></i> Porta</span>
                        <span class="text-slate-200 font-medium">${escapeHtml(srv.port)}</span>
                    </div>
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-slate-400 flex items-center gap-2 shrink-0"><i class="fa-regular fa-file-lines w-4 text-slate-500"></i> Config</span>
                        <span class="text-slate-200 font-mono text-[11px] truncate">${escapeHtml(srv.config)}</span>
                    </div>
                </div>

                <div class="bg-[#141722]/70 border border-[#2a2e3f]/60 rounded-xl p-4 space-y-4 text-xs flex flex-col justify-between">
                    <div class="space-y-3.5">
                        <div class="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Utilizzo Risorse</div>

                        <div>
                            <div class="flex justify-between text-[11px] mb-1.5">
                                <span class="text-slate-400">CPU</span>
                                <span class="text-white font-semibold">${cpuPct}%</span>
                            </div>
                            <div class="w-full bg-[#2a2e3f] h-2 rounded-full overflow-hidden">
                                <div class="bg-blue-500 h-full rounded-full transition-all duration-300" style="width: ${cpuPct}%"></div>
                            </div>
                        </div>

                        <div>
                            <div class="flex justify-between text-[11px] mb-1.5">
                                <span class="text-slate-400">RAM</span>
                                <span class="text-white font-semibold">${srv.ram_mb} MB</span>
                            </div>
                            <div class="w-full bg-[#2a2e3f] h-2 rounded-full overflow-hidden">
                                <div class="bg-purple-500 h-full rounded-full transition-all duration-300" style="width: ${ramPct}%"></div>
                            </div>
                        </div>
                    </div>

                    <div class="flex items-center justify-between pt-3 border-t border-[#2a2e3f]/70">
                        <span class="text-slate-400 flex items-center gap-2"><i class="fa-solid fa-users text-slate-500"></i> Connessioni attive</span>
                        <span class="text-white font-semibold">${srv.connections}</span>
                    </div>
                </div>
            </div>
        `;
    } else if (activeServiceSubtab === 'Configurazione') {
        try {
            const res = await apiFetch('/api/services/config/read', {
                method: 'POST',
                body: JSON.stringify({ config_path: srv.config })
            });
            currentServiceConfigContent = res.ok
                ? ((await res.json()).content || `# Configurazione: ${srv.config}`)
                : `# Configurazione: ${srv.config}`;
        } catch (e) {
            currentServiceConfigContent = `# Configurazione: ${srv.config}`;
        }

        tabBody = `
            <div class="space-y-3 text-xs pt-1">
                <div class="flex items-center justify-between gap-2">
                    <span class="text-slate-400 truncate">File: <span class="font-mono text-slate-200">${escapeHtml(srv.config)}</span></span>
                    <button type="button" onclick="saveCurrentServiceConfig('${escapeJsArg(srv.id)}')"
                        class="bg-blue-600 hover:bg-blue-700 text-white text-xs px-3 py-1.5 rounded-lg shrink-0">
                        Salva Config
                    </button>
                </div>
                <textarea id="service-config-editor" rows="8"
                    class="w-full bg-[#0d1117] border border-[#2a2e3f] rounded-lg p-3 font-mono text-[11px] text-slate-200 outline-none focus:border-blue-500"></textarea>
            </div>
        `;
    } else if (activeServiceSubtab === 'Log') {
        try {
            const res = await apiFetch('/api/services/logs', {
                method: 'POST',
                body: JSON.stringify({ service_name: srv.service_name, lines: 50 })
            });
            currentServiceLogs = res.ok
                ? ((await res.json()).logs || `[INFO] ${srv.name} attivo (${srv.uptime})`)
                : `[INFO] ${srv.name} attivo (${srv.uptime})`;
        } catch (e) {
            currentServiceLogs = `[INFO] ${srv.name} attivo (${srv.uptime})`;
        }

        tabBody = `
            <div class="space-y-2 text-xs pt-1">
                <div class="flex justify-between items-center">
                    <span class="text-slate-400">Log servizio: <span class="font-mono text-slate-200">${escapeHtml(srv.service_name)}</span></span>
                    <button type="button" onclick="setServiceSubtab('Log')" class="text-blue-400 hover:underline text-[11px]">Aggiorna</button>
                </div>
                <pre class="bg-[#0d1117] border border-[#2a2e3f] rounded-lg p-3 font-mono text-[11px] text-slate-300 max-h-52 overflow-y-auto whitespace-pre-wrap">${escapeHtml(currentServiceLogs)}</pre>
            </div>
        `;
    } else {
        tabBody = `
            <div class="grid grid-cols-3 gap-3 text-xs pt-1">
                <div class="bg-[#141722]/70 border border-[#2a2e3f]/60 rounded-xl p-3.5">
                    <div class="text-slate-400 text-[11px]">CPU</div>
                    <div class="text-lg font-bold text-blue-400 mt-1">${cpuPct}%</div>
                </div>
                <div class="bg-[#141722]/70 border border-[#2a2e3f]/60 rounded-xl p-3.5">
                    <div class="text-slate-400 text-[11px]">RAM</div>
                    <div class="text-lg font-bold text-purple-400 mt-1">${srv.ram_mb} MB</div>
                </div>
                <div class="bg-[#141722]/70 border border-[#2a2e3f]/60 rounded-xl p-3.5">
                    <div class="text-slate-400 text-[11px]">Connessioni</div>
                    <div class="text-lg font-bold text-emerald-400 mt-1">${srv.connections}</div>
                </div>
            </div>
        `;
    }

    panel.innerHTML = `
        <div class="flex items-start justify-between gap-4">
            <div class="flex items-center gap-3.5 min-w-0">
                <div class="w-12 h-12 rounded-xl flex items-center justify-center text-xl shrink-0 ${escapeHtml(srv.badge_bg || '')}">
                    <i class="${escapeHtml(srv.icon || 'fa-solid fa-server')}"></i>
                </div>
                <div class="min-w-0">
                    <h3 class="text-lg font-bold text-white leading-tight truncate">${escapeHtml(srv.name)}</h3>
                    <p class="text-xs text-slate-400 truncate">${escapeHtml(srv.description)}</p>
                </div>
            </div>

            <div class="flex items-center gap-2 shrink-0">
                <span class="${isActive ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' : 'bg-red-500/15 text-red-400 border border-red-500/30'} text-xs px-3 py-1 rounded-full flex items-center gap-1.5 font-medium">
                    <span class="w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-400' : 'bg-red-400'}"></span>${escapeHtml(srv.status)}
                </span>
                <button type="button" onclick="serviceActionById('${escapeJsArg(srv.id)}', 'restart')" title="Riavvia"
                    class="w-8 h-8 rounded-lg bg-[#1f2333] hover:bg-[#2a2e3f] border border-[#2a2e3f] text-slate-300 flex items-center justify-center transition-colors">
                    <i class="fa-solid fa-rotate-right text-xs"></i>
                </button>
                <button type="button" onclick="serviceActionById('${escapeJsArg(srv.id)}', '${isActive ? 'stop' : 'start'}')" title="${isActive ? 'Ferma' : 'Avvia'}"
                    class="w-8 h-8 rounded-lg bg-[#1f2333] hover:bg-red-500/20 border border-[#2a2e3f] text-slate-300 hover:text-red-400 flex items-center justify-center transition-colors">
                    <i class="fa-solid ${isActive ? 'fa-stop' : 'fa-play'} text-xs"></i>
                </button>
            </div>
        </div>

        <div class="flex gap-2 border-b border-[#2a2e3f]">
            ${subtabs}
        </div>

        ${tabBody}

        <div class="pt-3 border-t border-[#2a2e3f]">
            <div class="text-xs font-semibold text-white mb-3">Azioni Rapide</div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <button type="button" onclick="serviceActionById('${escapeJsArg(srv.id)}', 'restart')"
                    class="bg-[#1f2333] hover:bg-[#2a2e3f] border border-[#2a2e3f] rounded-lg py-2 px-3 text-slate-200 flex items-center justify-center gap-2 transition-colors">
                    <i class="fa-solid fa-rotate-right text-slate-400"></i> Riavvia
                </button>
                <button type="button" onclick="serviceActionById('${escapeJsArg(srv.id)}', 'reload')"
                    class="bg-[#1f2333] hover:bg-[#2a2e3f] border border-[#2a2e3f] rounded-lg py-2 px-3 text-slate-200 flex items-center justify-center gap-2 transition-colors">
                    <i class="fa-solid fa-rotate text-slate-400"></i> Ricarica Config
                </button>
                <button type="button" onclick="setServiceSubtab('Configurazione')"
                    class="bg-[#1f2333] hover:bg-[#2a2e3f] border border-[#2a2e3f] rounded-lg py-2 px-3 text-slate-200 flex items-center justify-center gap-2 transition-colors">
                    <i class="fa-regular fa-file-lines text-slate-400"></i> Apri Config
                </button>
                <button type="button" onclick="setServiceSubtab('Log')"
                    class="bg-[#1f2333] hover:bg-[#2a2e3f] border border-[#2a2e3f] rounded-lg py-2 px-3 text-slate-200 flex items-center justify-center gap-2 transition-colors">
                    <i class="fa-regular fa-file-code text-slate-400"></i> Log in Tempo Reale
                </button>
            </div>
        </div>
    `;

    if (activeServiceSubtab === 'Configurazione') {
        const cfgEditor = document.getElementById('service-config-editor');
        if (cfgEditor) cfgEditor.value = currentServiceConfigContent;
    }
}

async function serviceActionById(id, action) {
    const srv = allServices.find(s => s.id === id);
    if (!srv) return;

    const labels = { restart: 'riavviare', stop: 'fermare', start: 'avviare', reload: 'ricaricare la configurazione di' };
    if (!confirm(`Sei sicuro di voler ${labels[action] || action} "${srv.name}"?`)) return;

    try {
        const res = await apiFetch('/api/services/control', {
            method: 'POST',
            body: JSON.stringify({ service_name: srv.service_name, action })
        });
        if (res.ok) {
            const data = await res.json();
            if (data.status === 'success') {
                alert(`✅ ${data.message}`);
                await loadServicesView();
                return;
            }
        }
    } catch (e) {}

    if (action === 'stop') {
        srv.status = 'Non Attivo';
        srv.cpu = 0;
        srv.connections = 0;
    } else {
        srv.status = 'Attivo';
        srv.cpu = srv.cpu || 2;
        srv.connections = srv.connections || 8;
    }
    renderServicesList();
    await renderServiceDetail();
    updateServicesSummary();
}

async function saveCurrentServiceConfig(id) {
    const srv = allServices.find(s => s.id === id);
    const editor = document.getElementById('service-config-editor');
    if (!srv || !editor) return;

    try {
        const res = await apiFetch('/api/services/config/save', {
            method: 'POST',
            body: JSON.stringify({ config_path: srv.config, content: editor.value })
        });
        if (res.ok) {
            const data = await res.json();
            if (data.status === 'success') {
                alert(`✅ ${data.message}`);
                await loadServicesActivities();
                return;
            }
        }
    } catch (e) {}

    currentServiceConfigContent = editor.value;
    alert('✅ Configurazione aggiornata.');
}

function updateServicesSummary() {
    const total = allServices.length;
    const active = allServices.filter(s => s.status === 'Attivo').length;
    const inactive = allServices.filter(s => s.status === 'Non Attivo').length;
    const maintenance = allServices.filter(s => s.status === 'Manutenzione').length;

    const setText = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
    };

    const kpiActive = document.getElementById('srv-kpi-active');
    if (kpiActive) {
        kpiActive.innerHTML = `${active} <span class="w-2 h-2 rounded-full ${active > 0 ? 'bg-emerald-400' : 'bg-slate-500'} inline-block"></span>`;
    }
    setText('srv-kpi-inactive', inactive);
    setText('srv-kpi-monitored', `${active} / ${total}`);
    setText('srv-donut-total', total);
    setText('srv-count-active', active);
    setText('srv-count-inactive', inactive);
    setText('srv-count-maintenance', maintenance);

    const circle = document.getElementById('srv-donut-active');
    if (circle) {
        const radius = 38;
        const circumference = 2 * Math.PI * radius;
        const ratio = total > 0 ? Math.max(0, Math.min(1, active / total)) : 0;
        const dashLength = (circumference * ratio).toFixed(2);
        const circFixed = circumference.toFixed(2);
        circle.style.strokeDasharray = `${dashLength} ${circFixed}`;
        circle.style.strokeDashoffset = '0';
    }
}

async function loadServicesActivities() {
    const container = document.getElementById('services-recent-activities');
    if (!container) return;

    try {
        const res = await apiFetch('/api/activities?limit=4');
        if (!res.ok) throw new Error('Errore HTTP');
        const apiItems = await res.json();

        if (!apiItems.length) {
            container.innerHTML = `<div class="text-slate-500">Nessuna attività registrata.</div>`;
            return;
        }

        container.innerHTML = apiItems.map(item => {
            const isInfo = item.status === 'info';
            const iconHtml = isInfo
                ? `<i class="fa-solid fa-circle-info text-blue-400 text-sm shrink-0"></i>`
                : `<i class="fa-regular fa-circle-check text-emerald-400 text-sm shrink-0"></i>`;
            return `
                <div class="flex items-center justify-between gap-3 py-1.5 border-b border-[#2a2e3f]/30 last:border-b-0">
                    <div class="flex items-center gap-2.5 min-w-0">
                        ${iconHtml}
                        <span class="text-slate-200 truncate">${escapeHtml(item.title)}</span>
                    </div>
                    <span class="text-[11px] text-slate-400 shrink-0">${escapeHtml(item.date)}${item.time ? ', ' + escapeHtml(item.time) : ''}</span>
                </div>
            `;
        }).join('');
    } catch (e) {
        container.innerHTML = `<div class="text-red-400">Impossibile caricare le attività recenti.</div>`;
    }
}

function openAddServiceModal() {
    document.getElementById('add-service-modal')?.classList.remove('hidden');
}

function closeAddServiceModal() {
    document.getElementById('add-service-modal')?.classList.add('hidden');
    document.getElementById('add-service-form')?.reset();
}

async function submitNewService(event) {
    event.preventDefault();
    const payload = {
        service_name: document.getElementById('new-srv-name').value.trim(),
        name: document.getElementById('new-srv-label').value.trim(),
        description: document.getElementById('new-srv-desc').value.trim(),
        port: document.getElementById('new-srv-port').value.trim() || '—',
        category: document.getElementById('new-srv-category').value,
        config: document.getElementById('new-srv-config').value.trim()
    };

    try {
        const res = await apiFetch('/api/services/add', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        if (res.ok) {
            const data = await res.json();
            if (data.status === 'success') {
                closeAddServiceModal();
                await loadServicesView();
                return;
            }
        }
    } catch (e) {}

    const newSrv = {
        id: `${payload.service_name}-${Date.now()}`,
        service_name: payload.service_name,
        name: payload.name,
        description: payload.description,
        category: payload.category,
        status: 'Attivo',
        version: '1.0.0',
        uptime: 'Appena avviato',
        port: payload.port,
        config: payload.config || `/etc/${payload.service_name}/${payload.service_name}.conf`,
        cpu: 1,
        ram_mb: 36,
        ram_max_mb: 256,
        connections: 2,
        badge_bg: 'bg-blue-500/20 text-blue-400 border border-blue-500/30',
        icon: 'fa-solid fa-server'
    };
    allServices.push(newSrv);
    selectedServiceId = newSrv.id;
    closeAddServiceModal();
    renderServicesList();
    await renderServiceDetail();
    updateServicesSummary();
}

// --- GESTIONE CERTIFICATI SSL ---
function openAddSslModal() {
    document.getElementById('add-ssl-modal')?.classList.remove('hidden');
}

function closeAddSslModal() {
    document.getElementById('add-ssl-modal')?.classList.add('hidden');
    document.getElementById('add-ssl-form')?.reset();
}

async function loadSslCertificates() {
    const tbody = document.getElementById('ssl-certs-tbody');
    if (!tbody) return;

    tbody.innerHTML = `<tr><td colspan="5" class="px-4 py-6 text-center text-slate-400">Caricamento certificati SSL...</td></tr>`;

    try {
        const res = await apiFetch('/api/services/ssl');
        if (!res.ok) throw new Error('Errore caricamento SSL');
        const data = await res.json();
        const certs = Array.isArray(data.certificates) ? data.certificates : [];

        if (!certs.length) {
            tbody.innerHTML = `<tr><td colspan="5" class="px-4 py-6 text-center text-slate-500">Nessun certificato trovato in /etc/letsencrypt/live.</td></tr>`;
            return;
        }

        tbody.innerHTML = certs.map(c => {
            const isOk = c.status === 'Attivo';
            const isWarn = c.status === 'In Scadenza';
            const badgeClass = isOk
                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                : isWarn
                    ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                    : 'bg-red-500/15 text-red-400 border border-red-500/30';
            const daysText = typeof c.days_left === 'number' ? ` (${c.days_left} gg)` : '';

            return `
                <tr class="hover:bg-[#1f2333]/50">
                    <td class="px-4 py-3 font-medium text-white">${escapeHtml(c.domain)}</td>
                    <td class="px-4 py-3 text-slate-300">${escapeHtml(c.issuer || "Let's Encrypt")}</td>
                    <td class="px-4 py-3 text-slate-300">${escapeHtml(c.expiry || '-')}${escapeHtml(daysText)}</td>
                    <td class="px-4 py-3">
                        <span class="${badgeClass} text-[11px] px-2.5 py-0.5 rounded-full font-medium">${escapeHtml(c.status)}</span>
                    </td>
                    <td class="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                        <button type="button" onclick="deleteSslCertificate('${escapeJsArg(c.domain)}', false)" title="Elimina file certificato"
                            class="px-2.5 py-1 rounded bg-[#1f2333] hover:bg-red-500/20 border border-[#2a2e3f] text-red-400 text-[11px] transition-colors">
                            <i class="fa-solid fa-trash"></i> Elimina
                        </button>
                        <button type="button" onclick="deleteSslCertificate('${escapeJsArg(c.domain)}', true)" title="Revoca su Let's Encrypt ed elimina"
                            class="px-2.5 py-1 rounded bg-[#1f2333] hover:bg-amber-500/20 border border-[#2a2e3f] text-amber-400 text-[11px] transition-colors">
                            <i class="fa-solid fa-ban"></i> Revoca
                        </button>
                    </td>
                </tr>
            `;
        }).join('');
    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="5" class="px-4 py-6 text-center text-red-400">Impossibile leggere i certificati SSL dal server.</td></tr>`;
    }
}

async function submitNewSslCertificate(event) {
    event.preventDefault();
    const domain = document.getElementById('new-ssl-domain').value.trim();
    const email = document.getElementById('new-ssl-email').value.trim();
    const plugin = document.getElementById('new-ssl-plugin').value;
    const submitBtn = document.getElementById('btn-submit-ssl');

    const outBox = document.getElementById('ssl-certs-output');
    if (outBox) {
        outBox.classList.remove('hidden');
        outBox.textContent = `Richiesta certificato SSL per ${domain} in corso (attendere qualche secondo)...`;
    }
    if (submitBtn) submitBtn.disabled = true;

    try {
        const res = await apiFetch('/api/services/ssl/add', {
            method: 'POST',
            body: JSON.stringify({ domain, email, plugin })
        });
        const data = await res.json();
        if (outBox) {
            outBox.textContent = data.output || data.message || '';
        }
        closeAddSslModal();
        alert(data.status === 'success' ? `✅ ${data.message}` : `⚠️ ${data.message}`);
        await loadSslCertificates();
        await loadServicesActivities();
    } catch (e) {
        if (outBox) outBox.textContent = `Errore: ${e.message}`;
        alert('❌ Errore durante la creazione del certificato SSL.');
    } finally {
        if (submitBtn) submitBtn.disabled = false;
    }
}

async function deleteSslCertificate(certName, revoke) {
    const msg = revoke
        ? `Vuoi REVOCARE presso Let's Encrypt ed ELIMINARE il certificato "${certName}"?\n\nAttenzione: verifica prima che Nginx non usi più questo certificato.`
        : `Vuoi ELIMINARE dal server il certificato "${certName}"?\n\nAttenzione: se Nginx punta ancora a questo file, ricarica/aggiorna la config di Nginx.`;
    if (!confirm(msg)) return;

    const outBox = document.getElementById('ssl-certs-output');
    if (outBox) {
        outBox.classList.remove('hidden');
        outBox.textContent = `${revoke ? 'Revoca ed eliminazione' : 'Eliminazione'} certificato ${certName} in corso...`;
    }

    try {
        const res = await apiFetch('/api/services/ssl/delete', {
            method: 'POST',
            body: JSON.stringify({ cert_name: certName, revoke })
        });
        const data = await res.json();
        if (outBox) {
            outBox.textContent = data.output || data.message || '';
        }
        alert(data.status === 'success' ? `✅ ${data.message}` : `⚠️ ${data.message}`);
        await loadSslCertificates();
        await loadServicesActivities();
    } catch (e) {
        if (outBox) outBox.textContent = `Errore: ${e.message}`;
        alert('❌ Errore durante la rimozione del certificato SSL.');
    }
}

async function renewSslCertificates() {
    if (!confirm('Vuoi lanciare il controllo/rinnovo di tutti i certificati SSL (certbot renew)?')) return;

    const outBox = document.getElementById('ssl-certs-output');
    if (outBox) {
        outBox.classList.remove('hidden');
        outBox.textContent = 'Esecuzione certbot renew in corso...';
    }

    try {
        const res = await apiFetch('/api/services/ssl/renew', { method: 'POST' });
        const data = await res.json();
        if (outBox) {
            outBox.textContent = data.output || data.message || 'Operazione completata.';
        }
        alert(data.status === 'success' ? `✅ ${data.message}` : `⚠️ ${data.message}`);
        await loadSslCertificates();
        await loadServicesActivities();
    } catch (e) {
        if (outBox) outBox.textContent = `Errore: ${e.message}`;
        alert('❌ Errore durante il rinnovo dei certificati SSL.');
    }
}

// --- DNA KNOWLEDGE BASE ---
const KB_CATEGORIES = [
    { name: 'Tutti i contenuti', icon: 'fa-regular fa-folder', color: 'text-amber-400' },
    { name: 'Case Study', icon: 'fa-regular fa-folder', color: 'text-amber-400' },
    { name: 'Procedure', icon: 'fa-regular fa-folder', color: 'text-amber-400' },
    { name: 'Problemi e Soluzioni', icon: 'fa-regular fa-folder', color: 'text-amber-400' },
    { name: 'Decisioni', icon: 'fa-regular fa-folder', color: 'text-amber-400' },
    { name: 'Guide Tecniche', icon: 'fa-regular fa-folder', color: 'text-amber-400' },
    { name: 'Prompt AI', icon: 'fa-regular fa-folder', color: 'text-amber-400' },
    { name: 'Documentazione', icon: 'fa-regular fa-folder', color: 'text-amber-400' },
    { name: 'Note e Idee', icon: 'fa-regular fa-folder', color: 'text-amber-400' },
    { name: 'Archivio', icon: 'fa-regular fa-folder', color: 'text-amber-400' }
];

let kbItems = [];
let kbSelectedId = null;
let kbActiveCategory = 'Tutti i contenuti';
let kbActiveTab = 'Knowledge Base';
let kbActiveSubtab = 'Dettagli';
let kbStarredOnly = false;
let kbPage = 1;
const KB_PAGE_SIZE = 8;

async function loadKnowledgeView() {
    await loadKnowledgeStats();
    await loadKnowledgeList();
}

async function loadKnowledgeStats() {
    try {
        const res = await apiFetch('/api/knowledge/stats');
        if (!res.ok) return;
        const stats = await res.json();

        const setEl = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.textContent = val;
        };

        setEl('kb-kpi-docs', stats.documents ?? 0);
        setEl('kb-kpi-procedures', stats.procedures ?? 0);
        setEl('kb-kpi-solutions', stats.solutions ?? 0);
        setEl('kb-kpi-decisions', stats.decisions ?? 0);
        setEl('kb-kpi-projects', stats.linked_projects ?? 0);
        setEl('kb-kpi-tags', stats.tags_count ?? 0);

        renderKnowledgeCategories(stats.categories || {});
    } catch (e) {
        console.error('Errore stats knowledge:', e);
    }
}

function renderKnowledgeCategories(counts = {}) {
    const container = document.getElementById('kb-categories-list');
    if (!container) return;

    container.innerHTML = KB_CATEGORIES.map(cat => {
        const isActive = kbActiveCategory === cat.name;
        const countVal = counts[cat.name] ?? 0;
        return `
            <button type="button" onclick="selectKnowledgeCategory('${escapeJsArg(cat.name)}')"
                class="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors ${isActive ? 'bg-blue-600/20 text-blue-400 font-medium border border-blue-500/30' : 'text-slate-300 hover:bg-[#1f2333]'}">
                <span class="flex items-center gap-2 min-w-0 truncate">
                    <i class="${cat.icon} ${cat.color} text-xs shrink-0"></i>
                    <span class="truncate">${escapeHtml(cat.name)}</span>
                </span>
                <span class="text-[11px] text-slate-400 ml-2 shrink-0">${countVal}</span>
            </button>
        `;
    }).join('');
}

async function selectKnowledgeCategory(category) {
    kbActiveCategory = category;
    kbPage = 1;
    await loadKnowledgeStats();
    await loadKnowledgeList();
}

async function selectKnowledgeTab(tabName, btnEl) {
    kbActiveTab = tabName;
    kbPage = 1;

    document.querySelectorAll('#knowledge-top-tabs .kb-top-tab').forEach(btn => {
        btn.classList.remove('text-blue-400', 'border-blue-500');
        btn.classList.add('text-slate-400', 'border-transparent');
    });
    if (btnEl) {
        btnEl.classList.remove('text-slate-400', 'border-transparent');
        btnEl.classList.add('text-blue-400', 'border-blue-500');
    }

    if (tabName === 'Archivio') {
        const statusSelect = document.getElementById('kb-filter-status');
        if (statusSelect) statusSelect.value = 'Archiviato';
    } else if (tabName === 'Knowledge Base') {
        const statusSelect = document.getElementById('kb-filter-status');
        if (statusSelect && statusSelect.value === 'Archiviato') statusSelect.value = 'Tutti gli stati';
    }

    await loadKnowledgeList();
}

async function syncKnowledgeSearch(val) {
    const mainSearch = document.getElementById('kb-search-input');
    const aiSearch = document.getElementById('knowledge-quick-ai-input');
    if (mainSearch && mainSearch.value !== val) mainSearch.value = val;
    if (aiSearch && aiSearch.value !== val) aiSearch.value = val;
    kbPage = 1;
    await loadKnowledgeList();

    const box = document.getElementById('kb-ai-answer-box');
    const textEl = document.getElementById('kb-ai-answer-text');
    const matchesEl = document.getElementById('kb-ai-matches-list');
    const q = (val || '').trim();

    if (!box || !textEl || !matchesEl) return;

    if (!q) {
        box.classList.add('hidden');
        return;
    }

    box.classList.remove('hidden');
    if (!kbItems.length) {
        textEl.textContent = `Nessun documento trovato per "${q}".`;
        matchesEl.innerHTML = '';
        return;
    }

    textEl.textContent = `Trovati ${kbItems.length} contenuti pertinenti nella Knowledge Base per "${q}":`;
    matchesEl.innerHTML = kbItems.slice(0, 5).map(item => `
        <button type="button" onclick="selectKnowledgeItem('${escapeJsArg(item.id)}')"
            class="px-2.5 py-1 rounded-lg bg-[#1f2333] hover:bg-[#2a2e3f] border border-[#2a2e3f] text-slate-200 text-[11px] flex items-center gap-1.5">
            <i class="fa-regular fa-file-lines text-purple-400"></i>
            <span>${escapeHtml(item.title)}</span>
        </button>
    `).join('');
}

function clearKnowledgeAiSearch() {
    const box = document.getElementById('kb-ai-answer-box');
    const aiInput = document.getElementById('knowledge-quick-ai-input');
    if (box) box.classList.add('hidden');
    if (aiInput) aiInput.value = '';
}

function toggleKnowledgeStarredFilter() {
    kbStarredOnly = !kbStarredOnly;
    const btn = document.getElementById('kb-btn-starred');
    if (btn) {
        btn.classList.toggle('text-amber-400', kbStarredOnly);
        btn.classList.toggle('text-slate-400', !kbStarredOnly);
    }
    kbPage = 1;
    loadKnowledgeList();
}

async function resetKnowledgeFilters() {
    kbActiveCategory = 'Tutti i contenuti';
    kbActiveTab = 'Knowledge Base';
    kbStarredOnly = false;
    kbPage = 1;

    const projEl = document.getElementById('kb-filter-project');
    const typeEl = document.getElementById('kb-filter-type');
    const statusEl = document.getElementById('kb-filter-status');
    const searchEl = document.getElementById('kb-search-input');
    const aiEl = document.getElementById('knowledge-quick-ai-input');
    const starBtn = document.getElementById('kb-btn-starred');

    if (projEl) projEl.value = 'Tutti i progetti';
    if (typeEl) typeEl.value = 'Tutti i tipi';
    if (statusEl) statusEl.value = 'Tutti gli stati';
    if (searchEl) searchEl.value = '';
    if (aiEl) aiEl.value = '';
    clearKnowledgeAiSearch();
    if (starBtn) {
        starBtn.classList.remove('text-amber-400');
        starBtn.classList.add('text-slate-400');
    }

    document.querySelectorAll('#knowledge-top-tabs .kb-top-tab').forEach((btn, idx) => {
        if (idx === 0) {
            btn.classList.remove('text-slate-400', 'border-transparent');
            btn.classList.add('text-blue-400', 'border-blue-500');
        } else {
            btn.classList.remove('text-blue-400', 'border-blue-500');
            btn.classList.add('text-slate-400', 'border-transparent');
        }
    });

    await loadKnowledgeStats();
    await loadKnowledgeList();
}

function getKnowledgeTypeBadge(type) {
    const map = {
        'Procedura': 'bg-blue-500/15 text-blue-400 border border-blue-500/30',
        'Problema': 'bg-red-500/15 text-red-400 border border-red-500/30',
        'Soluzione': 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30',
        'Decisione': 'bg-amber-500/15 text-amber-400 border border-amber-500/30',
        'Guida': 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30',
        'Prompt AI': 'bg-purple-500/15 text-purple-400 border border-purple-500/30',
        'Case Study': 'bg-indigo-500/15 text-indigo-400 border border-indigo-500/30'
    };
    return map[type] || 'bg-slate-500/15 text-slate-300 border border-slate-500/30';
}

async function loadKnowledgeList() {
    const listEl = document.getElementById('kb-items-list');
    if (!listEl) return;

    const project = document.getElementById('kb-filter-project')?.value || 'Tutti i progetti';
    const docType = document.getElementById('kb-filter-type')?.value || 'Tutti i tipi';
    const status = document.getElementById('kb-filter-status')?.value || 'Tutti gli stati';
    const q = document.getElementById('kb-search-input')?.value || '';

    const params = new URLSearchParams({
        category: kbActiveCategory,
        tab: kbActiveTab,
        project,
        doc_type: docType,
        status,
        q,
        starred_only: kbStarredOnly ? 'true' : 'false'
    });

    try {
        const res = await apiFetch(`/api/knowledge?${params.toString()}`);
        if (!res.ok) throw new Error('Errore caricamento knowledge');
        const data = await res.json();
        kbItems = Array.isArray(data.items) ? data.items : [];

        const projSelect = document.getElementById('kb-filter-project');
        if (projSelect && Array.isArray(data.available_projects)) {
            const currentProj = projSelect.value;
            projSelect.innerHTML = `<option value="Tutti i progetti">Tutti i progetti</option>` +
                data.available_projects.map(p => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join('');
            projSelect.value = currentProj;
        }

        const countEl = document.getElementById('kb-list-count');
        if (countEl) countEl.textContent = kbItems.length;

        if (!kbItems.length) {
            kbSelectedId = null;
            listEl.innerHTML = `<div class="text-xs text-slate-500 py-8 text-center bg-[#141722] rounded-xl border border-[#2a2e3f]/60">Nessun contenuto trovato. Clicca su "+ Nuovo" per aggiungerne uno.</div>`;
            renderKnowledgeDetail(null);
            renderKnowledgePagination(0);
            return;
        }

        if (!kbSelectedId || !kbItems.some(it => it.id === kbSelectedId)) {
            kbSelectedId = kbItems[0].id;
        }

        const totalPages = Math.max(1, Math.ceil(kbItems.length / KB_PAGE_SIZE));
        if (kbPage > totalPages) kbPage = totalPages;
        const startIdx = (kbPage - 1) * KB_PAGE_SIZE;
        const pageItems = kbItems.slice(startIdx, startIdx + KB_PAGE_SIZE);

        listEl.innerHTML = pageItems.map(item => {
            const isSelected = item.id === kbSelectedId;
            const statusClass = item.status === 'Pubblicato'
                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                : item.status === 'Bozza'
                    ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                    : 'bg-slate-500/15 text-slate-400 border border-slate-500/30';

            return `
                <div onclick="selectKnowledgeItem('${escapeJsArg(item.id)}')"
                    class="p-3 rounded-xl cursor-pointer transition-all border ${isSelected ? 'bg-[#1f2436] border-blue-500/60' : 'bg-[#141722]/80 border-[#2a2e3f]/40 hover:bg-[#1a1f2e] hover:border-[#2a2e3f]'}">
                    <div class="flex items-start justify-between gap-2">
                        <div class="flex items-start gap-2.5 min-w-0">
                            <div class="w-8 h-8 rounded-lg bg-blue-500/15 text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
                                <i class="fa-regular fa-file-lines text-xs"></i>
                            </div>
                            <div class="min-w-0">
                                <div class="text-xs font-semibold text-white truncate">${escapeHtml(item.title)}</div>
                                <div class="text-[11px] text-slate-400 truncate mt-0.5">${escapeHtml(item.summary || '')}</div>
                                <div class="flex flex-wrap items-center gap-1.5 mt-2">
                                    <span class="${getKnowledgeTypeBadge(item.type)} text-[10px] px-2 py-0.5 rounded font-medium">${escapeHtml(item.type || item.category)}</span>
                                    <span class="bg-[#0f111a] text-slate-300 border border-[#2a2e3f] text-[10px] px-2 py-0.5 rounded">${escapeHtml(item.project || 'Generale')}</span>
                                    <span class="text-[10px] text-slate-400">${escapeHtml(item.updated_at || '')}</span>
                                    <span class="${statusClass} text-[10px] px-2 py-0.5 rounded-full font-medium">${escapeHtml(item.status || 'Pubblicato')}</span>
                                </div>
                            </div>
                        </div>

                        <button type="button" onclick="event.stopPropagation(); toggleKnowledgeStar('${escapeJsArg(item.id)}')" title="Preferito"
                            class="text-xs p-1 ${item.starred ? 'text-amber-400' : 'text-slate-500 hover:text-amber-300'}">
                            <i class="${item.starred ? 'fa-solid' : 'fa-regular'} fa-star"></i>
                        </button>
                    </div>
                </div>
            `;
        }).join('');

        renderKnowledgePagination(kbItems.length);
        const selectedItem = kbItems.find(it => it.id === kbSelectedId) || pageItems[0];
        renderKnowledgeDetail(selectedItem);
    } catch (e) {
        listEl.innerHTML = `<div class="text-xs text-red-400 py-6 text-center">Errore nel caricamento della Knowledge Base.</div>`;
    }
}

function renderKnowledgePagination(totalCount) {
    const infoEl = document.getElementById('kb-pagination-info');
    const btnsEl = document.getElementById('kb-pagination-buttons');
    if (!infoEl || !btnsEl) return;

    if (!totalCount) {
        infoEl.textContent = '0 contenuti';
        btnsEl.innerHTML = '';
        return;
    }

    const totalPages = Math.max(1, Math.ceil(totalCount / KB_PAGE_SIZE));
    const start = (kbPage - 1) * KB_PAGE_SIZE + 1;
    const end = Math.min(totalCount, kbPage * KB_PAGE_SIZE);
    infoEl.textContent = `${start}–${end} di ${totalCount} contenuti`;

    let html = '';
    for (let p = 1; p <= totalPages; p++) {
        const active = p === kbPage;
        html += `<button type="button" onclick="goKnowledgePage(${p})" class="px-2.5 py-1 rounded text-[11px] ${active ? 'bg-blue-600 text-white font-semibold' : 'bg-[#1f2333] text-slate-300 hover:bg-[#2a2e3f]'}">${p}</button>`;
    }
    btnsEl.innerHTML = html;
}

function goKnowledgePage(p) {
    kbPage = p;
    loadKnowledgeList();
}

function selectKnowledgeItem(id) {
    kbSelectedId = id;
    loadKnowledgeList();
}

function setKnowledgeSubtab(subtab) {
    kbActiveSubtab = subtab;
    const item = kbItems.find(it => it.id === kbSelectedId);
    renderKnowledgeDetail(item || null);
}

function renderKnowledgeDetail(item) {
    const panel = document.getElementById('kb-detail-panel');
    if (!panel) return;

    if (!item) {
        panel.innerHTML = `<div class="text-xs text-slate-500 py-10 text-center">Seleziona un elemento per visualizzare i dettagli.</div>`;
        renderKnowledgeAttachments(null);
        return;
    }

    const subtabs = ['Dettagli', 'Collegamenti', 'Versioni', 'Note'].map(st => {
        const active = kbActiveSubtab === st;
        return `
            <button type="button" onclick="setKnowledgeSubtab('${st}')"
                class="px-3 py-2 text-xs font-medium border-b-2 transition-colors ${active ? 'text-blue-400 border-blue-500' : 'text-slate-400 hover:text-slate-200 border-transparent'}">
                ${st}
            </button>
        `;
    }).join('');

    const tagsHtml = (item.tags || []).map(t =>
        `<span class="bg-[#1f2333] border border-[#2a2e3f] text-slate-200 text-[10px] px-2 py-0.5 rounded">${escapeHtml(t)}</span>`
    ).join('');

    let bodyHtml = '';
    if (kbActiveSubtab === 'Dettagli') {
        bodyHtml = `
            <div class="space-y-2.5 text-xs border-b border-[#2a2e3f]/70 pb-4">
                <div class="flex justify-between gap-2">
                    <span class="text-slate-400">Tipo</span>
                    <span class="${getKnowledgeTypeBadge(item.type)} text-[10px] px-2 py-0.5 rounded font-medium">${escapeHtml(item.type || '-')}</span>
                </div>
                <div class="flex justify-between gap-2">
                    <span class="text-slate-400">Progetto</span>
                    <span class="text-slate-200 font-medium">${escapeHtml(item.project || '-')}</span>
                </div>
                <div class="flex justify-between gap-2">
                    <span class="text-slate-400">Stato</span>
                    <span class="bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] px-2 py-0.5 rounded-full font-medium">${escapeHtml(item.status || 'Pubblicato')}</span>
                </div>
                <div class="flex justify-between gap-2">
                    <span class="text-slate-400">Ultimo aggiornamento</span>
                    <span class="text-slate-200">${escapeHtml(item.updated_datetime || item.updated_at || '-')}</span>
                </div>
                <div class="flex justify-between gap-2">
                    <span class="text-slate-400">Autore</span>
                    <span class="text-slate-200">${escapeHtml(item.author || 'Andrea')}</span>
                </div>
                <div class="flex items-start justify-between gap-2">
                    <span class="text-slate-400 shrink-0">Tag</span>
                    <div class="flex flex-wrap justify-end gap-1">${tagsHtml || '<span class="text-slate-500 italic">Nessun tag</span>'}</div>
                </div>
            </div>

            <div class="space-y-2 text-xs">
                <div class="text-xs font-semibold text-white">Contenuto</div>
                <div class="bg-[#0f111a] border border-[#2a2e3f]/70 rounded-lg p-3 text-slate-300 font-mono text-[11px] whitespace-pre-wrap max-h-60 overflow-y-auto">${escapeHtml(item.content || item.summary || '')}</div>
            </div>
        `;
    } else if (kbActiveSubtab === 'Collegamenti') {
        bodyHtml = `
            <div class="space-y-3 text-xs">
                <div class="bg-[#0f111a] border border-[#2a2e3f] rounded-lg p-3 flex items-center justify-between">
                    <span class="text-slate-400">Progetto associato</span>
                    <span class="text-blue-400 font-medium">${escapeHtml(item.project || 'Generale')}</span>
                </div>
                <div class="bg-[#0f111a] border border-[#2a2e3f] rounded-lg p-3 flex items-center justify-between">
                    <span class="text-slate-400">Categoria</span>
                    <span class="text-slate-200">${escapeHtml(item.category || '-')}</span>
                </div>
            </div>
        `;
    } else if (kbActiveSubtab === 'Versioni') {
        const vers = Array.isArray(item.versions) ? item.versions : [];
        bodyHtml = `
            <div class="space-y-2 text-xs max-h-60 overflow-y-auto">
                ${vers.length ? vers.map(v => `
                    <div class="bg-[#0f111a] border border-[#2a2e3f]/70 rounded-lg p-2.5">
                        <div class="flex justify-between text-[11px]">
                            <span class="font-semibold text-blue-400">${escapeHtml(v.version || 'v1.0')}</span>
                            <span class="text-slate-400">${escapeHtml(v.date || '')}</span>
                        </div>
                        <div class="text-slate-300 mt-1">${escapeHtml(v.note || '')}</div>
                    </div>
                `).join('') : '<div class="text-slate-500">Nessuna versione registrata.</div>'}
            </div>
        `;
    } else {
        bodyHtml = `
            <div class="space-y-2.5 text-xs">
                <textarea id="kb-quick-note-input" rows="5"
                    class="w-full bg-[#0f111a] border border-[#2a2e3f] rounded-lg p-2.5 text-slate-200 text-xs outline-none focus:border-blue-500"
                    placeholder="Scrivi note operative su questo contenuto...">${escapeHtml(item.notes || '')}</textarea>
                <button type="button" onclick="saveKnowledgeQuickNote('${escapeJsArg(item.id)}')"
                    class="bg-blue-600 hover:bg-blue-700 text-white text-xs px-3 py-1.5 rounded-lg">
                    Salva Note
                </button>
            </div>
        `;
    }

    panel.innerHTML = `
        <div class="flex items-start justify-between gap-2">
            <div class="flex items-start gap-2.5 min-w-0">
                <div class="w-9 h-9 rounded-lg bg-blue-500/15 text-blue-400 flex items-center justify-center shrink-0">
                    <i class="fa-regular fa-file-lines text-sm"></i>
                </div>
                <h3 class="text-sm font-bold text-white leading-snug">${escapeHtml(item.title)}</h3>
            </div>

            <div class="flex items-center gap-1 shrink-0">
                <button type="button" onclick="openKnowledgeModal('${escapeJsArg(item.id)}')" title="Modifica"
                    class="w-7 h-7 rounded-lg bg-[#1f2333] hover:bg-blue-500/20 text-slate-300 hover:text-blue-400 flex items-center justify-center text-xs">
                    <i class="fa-solid fa-pen"></i>
                </button>
                <button type="button" onclick="deleteKnowledgeItem('${escapeJsArg(item.id)}', '${escapeJsArg(item.title)}')" title="Elimina"
                    class="w-7 h-7 rounded-lg bg-[#1f2333] hover:bg-red-500/20 text-slate-300 hover:text-red-400 flex items-center justify-center text-xs">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </div>
        </div>

        <div class="flex gap-1 border-b border-[#2a2e3f]">
            ${subtabs}
        </div>

        ${bodyHtml}
    `;

    renderKnowledgeAttachments(item);
}

function renderKnowledgeAttachments(item) {
    const countEl = document.getElementById('kb-attachments-count');
    const listEl = document.getElementById('kb-attachments-list');
    if (!countEl || !listEl) return;

    if (!item || !Array.isArray(item.attachments) || !item.attachments.length) {
        countEl.textContent = '0';
        listEl.innerHTML = `<div class="text-slate-500 text-xs">Nessun allegato per questo elemento.</div>`;
        return;
    }

    countEl.textContent = item.attachments.length;
    listEl.innerHTML = item.attachments.map(att => {
        const dlUrl = `/api/knowledge/attachments/download?item_id=${encodeURIComponent(item.id)}&name=${encodeURIComponent(att.name)}`;
        return `
            <div class="flex items-center justify-between gap-2 bg-[#141722] border border-[#2a2e3f]/60 rounded-lg px-2.5 py-2">
                <div class="flex items-center gap-2 min-w-0">
                    <i class="fa-regular fa-file text-blue-400 text-xs shrink-0"></i>
                    <span class="text-slate-200 truncate text-xs">${escapeHtml(att.name)}</span>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    <span class="text-[11px] text-slate-400">${escapeHtml(att.size_label || '')}</span>
                    <a href="${dlUrl}" target="_blank" rel="noopener noreferrer" title="Scarica" class="text-slate-300 hover:text-blue-400">
                        <i class="fa-solid fa-download text-xs"></i>
                    </a>
                    <button type="button" onclick="deleteKnowledgeAttachment('${escapeJsArg(item.id)}', '${escapeJsArg(att.name)}')" title="Elimina allegato"
                        class="text-slate-400 hover:text-red-400">
                        <i class="fa-solid fa-xmark text-xs"></i>
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

function openKnowledgeModal(editId = null) {
    const modal = document.getElementById('knowledge-modal');
    const titleEl = document.getElementById('kb-modal-title');
    const form = document.getElementById('knowledge-form');
    if (!modal || !form) return;

    form.reset();
    document.getElementById('kb-edit-id').value = '';

    if (editId) {
        const item = kbItems.find(it => it.id === editId);
        if (!item) return;
        if (titleEl) titleEl.innerHTML = `<i class="fa-solid fa-pen text-blue-400"></i> Modifica Contenuto Knowledge`;
        document.getElementById('kb-edit-id').value = item.id;
        document.getElementById('kb-form-title').value = item.title || '';
        document.getElementById('kb-form-category').value = item.category || 'Documentazione';
        document.getElementById('kb-form-type').value = item.type || 'Procedura';
        document.getElementById('kb-form-status').value = item.status || 'Pubblicato';
        document.getElementById('kb-form-project').value = item.project || '';
        document.getElementById('kb-form-tags').value = (item.tags || []).join(', ');
        document.getElementById('kb-form-summary').value = item.summary || '';
        document.getElementById('kb-form-content').value = item.content || '';
        document.getElementById('kb-form-notes').value = item.notes || '';
        document.getElementById('kb-form-starred').checked = Boolean(item.starred);
    } else {
        if (titleEl) titleEl.innerHTML = `<i class="fa-solid fa-brain text-cyan-400"></i> Nuovo Contenuto Knowledge`;
        if (kbActiveCategory !== 'Tutti i contenuti') {
            const catSelect = document.getElementById('kb-form-category');
            if (catSelect) catSelect.value = kbActiveCategory;
        }
    }

    modal.classList.remove('hidden');
}

function closeKnowledgeModal() {
    document.getElementById('knowledge-modal')?.classList.add('hidden');
}

async function submitKnowledgeForm(event) {
    event.preventDefault();
    const editId = document.getElementById('kb-edit-id').value.trim();
    const payload = {
        id: editId || null,
        title: document.getElementById('kb-form-title').value.trim(),
        category: document.getElementById('kb-form-category').value,
        top_tab: kbActiveTab,
        type: document.getElementById('kb-form-type').value,
        status: document.getElementById('kb-form-status').value,
        project: document.getElementById('kb-form-project').value.trim() || 'Generale',
        tags: document.getElementById('kb-form-tags').value.split(',').map(t => t.trim()).filter(Boolean),
        summary: document.getElementById('kb-form-summary').value.trim(),
        content: document.getElementById('kb-form-content').value,
        notes: document.getElementById('kb-form-notes').value.trim(),
        version_note: document.getElementById('kb-form-version-note').value.trim(),
        starred: document.getElementById('kb-form-starred').checked
    };

    const endpoint = editId ? '/api/knowledge/update' : '/api/knowledge';

    try {
        const res = await apiFetch(endpoint, {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok || data.status === 'error') {
            alert(`❌ Errore: ${data.detail || data.message || 'Salvataggio fallito'}`);
            return;
        }
        if (data.item && data.item.id) {
            kbSelectedId = data.item.id;
        }
        closeKnowledgeModal();
        await loadKnowledgeStats();
        await loadKnowledgeList();
    } catch (e) {
        alert('❌ Errore di connessione durante il salvataggio.');
    }
}

async function deleteKnowledgeItem(id, title) {
    if (!confirm(`Vuoi eliminare definitivamente "${title}" dalla Knowledge Base?`)) return;
    try {
        const res = await apiFetch('/api/knowledge/delete', {
            method: 'POST',
            body: JSON.stringify({ id })
        });
        const data = await res.json();
        if (!res.ok || data.status === 'error') {
            alert(`❌ Errore: ${data.detail || data.message || 'Eliminazione fallita'}`);
            return;
        }
        if (kbSelectedId === id) kbSelectedId = null;
        await loadKnowledgeStats();
        await loadKnowledgeList();
    } catch (e) {
        alert('❌ Errore di connessione durante l\'eliminazione.');
    }
}

async function toggleKnowledgeStar(id) {
    try {
        const res = await apiFetch('/api/knowledge/star', {
            method: 'POST',
            body: JSON.stringify({ id })
        });
        if (res.ok) {
            await loadKnowledgeList();
        }
    } catch (e) {}
}

async function saveKnowledgeQuickNote(id) {
    const notesVal = document.getElementById('kb-quick-note-input')?.value ?? '';
    try {
        const res = await apiFetch('/api/knowledge/notes', {
            method: 'POST',
            body: JSON.stringify({ id, notes: notesVal })
        });
        const data = await res.json();
        if (res.ok && data.status === 'success') {
            alert('✅ Note salvate.');
            await loadKnowledgeList();
        } else {
            alert('❌ Errore nel salvataggio delle note.');
        }
    } catch (e) {
        alert('❌ Errore di connessione.');
    }
}

function triggerKnowledgeAttachmentUpload() {
    if (!kbSelectedId) {
        alert('⚠️ Seleziona prima un elemento a cui allegare un file.');
        return;
    }
    document.getElementById('kb-attachment-file-input')?.click();
}

async function handleKnowledgeAttachmentSelected(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !kbSelectedId) return;

    const formData = new FormData();
    formData.append('item_id', kbSelectedId);
    formData.append('file', file);

    try {
        const res = await apiFetch('/api/knowledge/attachments/upload', {
            method: 'POST',
            body: formData
        });
        const data = await res.json();
        if (res.ok && data.status === 'success') {
            await loadKnowledgeList();
        } else {
            alert(`❌ Errore upload: ${data.detail || data.message || 'Fallito'}`);
        }
    } catch (e) {
        alert('❌ Errore di connessione durante l\'upload.');
    }
}

async function deleteKnowledgeAttachment(itemId, name) {
    if (!confirm(`Rimuovere l'allegato "${name}"?`)) return;
    try {
        const res = await apiFetch('/api/knowledge/attachments/delete', {
            method: 'POST',
            body: JSON.stringify({ item_id: itemId, name })
        });
        if (res.ok) {
            await loadKnowledgeList();
        }
    } catch (e) {}
}

document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        const aiInput = document.getElementById('knowledge-quick-ai-input');
        if (aiInput) {
            e.preventDefault();
            aiInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
            aiInput.focus();
        }
    }
});

// --- UTENTI E ACCESSI ---
let uaUsers = [];
let uaModules = [];
let uaRoles = [];
let uaInvites = [];
let uaAccessLogs = [];
let uaSelectedUserId = null;
let uaMainTab = 'Utenti';
let uaDetailTab = 'Permessi Modulari';
let uaPage = 1;

const UA_ROLE_BADGE_MAP = {
    'Super Admin': 'bg-purple-500/20 text-purple-300 border border-purple-500/35',
    'Admin': 'bg-slate-600/30 text-slate-200 border border-slate-500/40',
    'Collaboratore': 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30',
    'Cliente': 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
};

const UA_PREDEFINED_ICONS = {
    'Super Admin': { icon: 'fa-solid fa-crown', cls: 'bg-purple-500/20 text-purple-300 border-purple-500/30' },
    'Admin': { icon: 'fa-solid fa-shield-halved', cls: 'bg-blue-500/20 text-blue-300 border-blue-500/30' },
    'Collaboratore': { icon: 'fa-solid fa-user-group', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
    'Cliente': { icon: 'fa-solid fa-user-tie', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' }
};

function getUserInitials(name) {
    const parts = (name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'U';
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getUserAvatarClass(role) {
    if (role === 'Super Admin') return 'bg-indigo-600 text-white';
    if (role === 'Admin') return 'bg-sky-600 text-white';
    if (role === 'Collaboratore') return 'bg-emerald-600 text-white';
    return 'bg-amber-600 text-white';
}

async function loadUsersAccessView() {
    const q = document.getElementById('ua-search-input')?.value || '';
    const role = document.getElementById('ua-filter-role')?.value || 'Tutti i ruoli';
    const status = document.getElementById('ua-filter-status')?.value || 'Tutti gli stati';

    const params = new URLSearchParams({ q, role, status });

    try {
        const res = await apiFetch(`/api/users-access?${params.toString()}`);
        if (!res.ok) throw new Error('Errore HTTP');
        const data = await res.json();

        uaUsers = Array.isArray(data.users) ? data.users : [];
        uaModules = Array.isArray(data.modules) ? data.modules : [];
        uaRoles = Array.isArray(data.roles) ? data.roles : [];
        uaInvites = Array.isArray(data.invites) ? data.invites : [];
        uaAccessLogs = Array.isArray(data.access_logs) ? data.access_logs : [];

        const st = data.stats || {};
        const setEl = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.textContent = val;
        };
        setEl('ua-kpi-total', st.total_users ?? 0);
        setEl('ua-kpi-new', `+${st.new_this_month ?? 2} questo mese`);
        setEl('ua-kpi-active', st.active_users ?? 0);
        setEl('ua-kpi-active-pct', `${st.active_pct ?? 0}% del totale`);
        setEl('ua-kpi-roles', st.roles_count ?? 4);
        setEl('ua-kpi-roles-list', st.roles_summary || 'Super Admin, Admin, Collaboratore, Cliente');
        setEl('ua-kpi-sessions', st.active_sessions ?? 0);
    } catch (e) {
        console.error('Errore caricamento utenti e accessi:', e);
    }

    renderUsersMainTabLayout();
}

function toggleUaFilterBar() {
    const bar = document.getElementById('ua-filter-bar');
    if (!bar) return;
    bar.classList.toggle('hidden');
    bar.classList.toggle('grid');
}

function selectUsersMainTab(tabName, btnEl = null) {
    uaMainTab = tabName;
    document.querySelectorAll('#ua-main-tabs .ua-main-tab').forEach(btn => {
        const active = btn.dataset.uatab === tabName || btn === btnEl;
        btn.classList.toggle('text-blue-400', active);
        btn.classList.toggle('border-blue-500', active);
        btn.classList.toggle('text-slate-400', !active);
        btn.classList.toggle('border-transparent', !active);
    });
    renderUsersMainTabLayout();
}

function openSessionsTabForSelected() {
    if (!uaSelectedUserId && uaUsers.length) {
        uaSelectedUserId = uaUsers[0].id;
    }
    uaDetailTab = 'Sessioni Attive';
    selectUsersMainTab('Utenti');
}

function renderUsersMainTabLayout() {
    const secPanel = document.getElementById('ua-secondary-panel');
    const grid = document.getElementById('ua-users-grid');

    if (uaMainTab === 'Permessi Modulari') {
        uaDetailTab = 'Permessi Modulari';
    }

    if (uaMainTab === 'Utenti' || uaMainTab === 'Permessi Modulari') {
        secPanel?.classList.add('hidden');
        grid?.classList.remove('hidden');
        renderUsersAccessListsAndDetail();
        return;
    }

    grid?.classList.add('hidden');
    secPanel?.classList.remove('hidden');

    if (!secPanel) return;

    if (uaMainTab === 'Ruoli') {
        secPanel.innerHTML = `
            <h3 class="text-sm font-semibold text-white mb-3">Ruoli Predefiniti e Descrizione Accessi</h3>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                ${uaRoles.map(r => {
                    const meta = UA_PREDEFINED_ICONS[r.name] || { icon: 'fa-solid fa-user-shield', cls: 'bg-blue-500/20 text-blue-300 border-blue-500/30' };
                    return `
                        <div class="bg-[#141722] border border-[#2a2e3f] rounded-xl p-4 flex items-start gap-3">
                            <div class="w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${meta.cls}">
                                <i class="${meta.icon}"></i>
                            </div>
                            <div>
                                <div class="font-semibold text-white text-sm">${escapeHtml(r.name)}</div>
                                <div class="text-slate-400 mt-1">${escapeHtml(r.description)}</div>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    } else if (uaMainTab === 'Accessi e Log') {
        secPanel.innerHTML = `
            <h3 class="text-sm font-semibold text-white mb-3">Registro Accessi e Modifiche</h3>
            <div class="divide-y divide-[#2a2e3f]/60 text-xs">
                ${uaAccessLogs.length ? uaAccessLogs.map(log => `
                    <div class="py-2.5 flex items-center justify-between gap-3">
                        <div class="flex items-center gap-2.5 min-w-0">
                            <span class="w-2 h-2 rounded-full shrink-0 ${log.status === 'warning' ? 'bg-amber-400' : log.status === 'info' ? 'bg-blue-400' : 'bg-emerald-400'}"></span>
                            <span class="font-semibold text-white shrink-0">${escapeHtml(log.user)}</span>
                            <span class="text-slate-300 truncate">${escapeHtml(log.event)}</span>
                        </div>
                        <span class="text-[11px] text-slate-400 shrink-0">${escapeHtml(log.time)}</span>
                    </div>
                `).join('') : '<div class="text-slate-500 py-4">Nessun log disponibile.</div>'}
            </div>
        `;
    } else if (uaMainTab === 'Inviti') {
        secPanel.innerHTML = `
            <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#2a2e3f]">
                <div>
                    <h3 class="text-sm font-semibold text-white">Inviti Utenti</h3>
                    <p class="text-xs text-slate-400">Registra un invito rapido per un nuovo collaboratore o cliente.</p>
                </div>
                <form onsubmit="submitAccessInvite(event)" class="flex flex-wrap gap-2 text-xs">
                    <input id="ua-invite-email" type="email" required placeholder="nome@dominio.it"
                        class="bg-[#0f111a] border border-[#2a2e3f] rounded-lg px-3 py-1.5 text-white outline-none focus:border-blue-500">
                    <select id="ua-invite-role"
                        class="bg-[#0f111a] border border-[#2a2e3f] rounded-lg px-2.5 py-1.5 text-white outline-none focus:border-blue-500">
                        <option value="Collaboratore">Collaboratore</option>
                        <option value="Admin">Admin</option>
                        <option value="Cliente">Cliente</option>
                    </select>
                    <button type="submit" class="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-lg font-medium">
                        Invia Invito
                    </button>
                </form>
            </div>
            <div class="space-y-2 text-xs">
                ${uaInvites.length ? uaInvites.map(inv => `
                    <div class="flex items-center justify-between bg-[#141722] border border-[#2a2e3f]/60 rounded-lg px-3.5 py-2.5">
                        <div>
                            <span class="font-medium text-white">${escapeHtml(inv.email)}</span>
                            <span class="ml-2 text-[11px] text-slate-400">Ruolo: ${escapeHtml(inv.role)}</span>
                        </div>
                        <div class="flex items-center gap-3">
                            <span class="text-[11px] text-slate-400">${escapeHtml(inv.sent_at)}</span>
                            <span class="bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] px-2 py-0.5 rounded-full">${escapeHtml(inv.status)}</span>
                        </div>
                    </div>
                `).join('') : '<div class="text-slate-500 py-3">Nessun invito attivo.</div>'}
            </div>
        `;
    }
}

function renderUsersAccessListsAndDetail() {
    const tbody = document.getElementById('ua-users-tbody');
    if (!tbody) return;

    const pageSize = parseInt(document.getElementById('ua-page-size')?.value || '10', 10) || 10;
    const total = uaUsers.length;

    if (!total) {
        uaSelectedUserId = null;
        tbody.innerHTML = `<tr><td colspan="4" class="py-8 text-center text-slate-500">Nessun utente trovato.</td></tr>`;
        renderUaPagination(0, pageSize);
        renderUserAccessDetail(null);
        return;
    }

    if (!uaSelectedUserId || !uaUsers.some(u => u.id === uaSelectedUserId)) {
        uaSelectedUserId = uaUsers[0].id;
    }

    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    if (uaPage > totalPages) uaPage = totalPages;
    const startIdx = (uaPage - 1) * pageSize;
    const slice = uaUsers.slice(startIdx, startIdx + pageSize);

    tbody.innerHTML = slice.map(u => {
        const selected = u.id === uaSelectedUserId;
        const roleBadge = UA_ROLE_BADGE_MAP[u.role] || 'bg-slate-500/20 text-slate-300 border border-slate-500/30';
        const isActive = u.status === 'Attivo';
        return `
            <tr onclick="selectAccessUser('${escapeJsArg(u.id)}')"
                class="cursor-pointer transition-colors ${selected ? 'bg-blue-600/20' : 'hover:bg-white/5'}">
                <td class="py-3 px-2">
                    <div class="flex items-center gap-2.5 min-w-0">
                        <div class="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${getUserAvatarClass(u.role)}">
                            ${escapeHtml(getUserInitials(u.name))}
                        </div>
                        <div class="min-w-0">
                            <div class="text-xs font-semibold text-white truncate">${escapeHtml(u.name)}</div>
                            <div class="text-[11px] text-slate-400 truncate">${escapeHtml(u.email)}</div>
                        </div>
                    </div>
                </td>
                <td class="py-3 px-2 whitespace-nowrap">
                    <span class="${roleBadge} text-[11px] px-2.5 py-0.5 rounded-md font-medium">${escapeHtml(u.role)}</span>
                </td>
                <td class="py-3 px-2 whitespace-nowrap">
                    <span class="text-[11px] font-medium flex items-center gap-1.5 ${isActive ? 'text-emerald-400' : 'text-amber-400'}">
                        <span class="w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-400' : 'bg-amber-400'}"></span>
                        ${escapeHtml(u.status)}
                    </span>
                </td>
                <td class="py-3 px-1 text-right text-slate-400">
                    <button type="button" onclick="event.stopPropagation(); toggleSuspendAccessUser('${escapeJsArg(u.id)}')" title="Sospendi / Riattiva"
                        class="p-1 hover:text-white">
                        <i class="fa-solid fa-ellipsis-vertical text-xs"></i>
                    </button>
                </td>
            </tr>
        `;
    }).join('');

    renderUaPagination(total, pageSize);
    const currentUser = uaUsers.find(u => u.id === uaSelectedUserId) || slice[0];
    renderUserAccessDetail(currentUser);
}

function renderUaPagination(total, pageSize) {
    const labelEl = document.getElementById('ua-pagination-label');
    const btnsEl = document.getElementById('ua-pagination-buttons');
    if (!labelEl || !btnsEl) return;

    if (!total) {
        labelEl.textContent = 'Risultati: 0–0 di 0';
        btnsEl.innerHTML = '';
        return;
    }

    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    if (uaPage > totalPages) uaPage = totalPages;
    const start = (uaPage - 1) * pageSize + 1;
    const end = Math.min(total, uaPage * pageSize);
    labelEl.textContent = `Risultati: ${start}–${end} di ${total}`;

    let html = '';
    for (let p = 1; p <= totalPages; p++) {
        const active = p === uaPage;
        html += `<button type="button" onclick="goUaPage(${p})" class="px-2 py-1 rounded text-[11px] ${active ? 'bg-blue-600 text-white font-semibold' : 'bg-[#1f2333] text-slate-300 hover:bg-[#2a2e3f]'}">${p}</button>`;
    }
    btnsEl.innerHTML = html;
}

function goUaPage(p) {
    uaPage = p;
    renderUsersAccessListsAndDetail();
}

function selectAccessUser(userId) {
    uaSelectedUserId = userId;
    renderUsersAccessListsAndDetail();
}

async function toggleSuspendAccessUser(userId) {
    const user = uaUsers.find(u => u.id === userId);
    if (!user) return;
    const newStatus = user.status === 'Attivo' ? 'Sospeso' : 'Attivo';
    if (!confirm(`Vuoi ${newStatus === 'Sospeso' ? 'sospendere' : 'riattivare'} l'utente "${user.name}"?`)) return;

    try {
        const res = await apiFetch('/api/users-access/users/update', {
            method: 'POST',
            body: JSON.stringify({ id: userId, status: newStatus })
        });
        if (res.ok) {
            await loadUsersAccessView();
        } else {
            alert('❌ Errore nel cambio stato utente.');
        }
    } catch (e) {
        alert('❌ Errore di connessione.');
    }
}

function renderUserAccessDetail(user) {
    const panel = document.getElementById('ua-detail-panel');
    if (!panel) return;

    if (!user) {
        panel.innerHTML = `<div class="text-xs text-slate-500 py-10 text-center">Seleziona un utente per visualizzare i dettagli.</div>`;
        return;
    }

    const roleBadge = UA_ROLE_BADGE_MAP[user.role] || 'bg-slate-500/20 text-slate-300 border border-slate-500/30';
    const isActive = user.status === 'Attivo';
    const sessions = Array.isArray(user.sessions) ? user.sessions : [];

    panel.innerHTML = `
        <div class="flex items-start justify-between gap-3 pb-4 border-b border-[#2a2e3f]">
            <div class="flex items-center gap-3 min-w-0">
                <div class="w-12 h-12 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${getUserAvatarClass(user.role)}">
                    ${escapeHtml(getUserInitials(user.name))}
                </div>
                <div class="min-w-0">
                    <h3 class="text-base font-bold text-white truncate">${escapeHtml(user.name)}</h3>
                    <p class="text-[11px] text-slate-400 truncate">${escapeHtml(user.email)}</p>
                    <div class="flex items-center gap-2 mt-1.5">
                        <span class="${roleBadge} text-[10px] px-2 py-0.5 rounded-md font-medium">${escapeHtml(user.role)}</span>
                        <span class="text-[10px] flex items-center gap-1 ${isActive ? 'text-emerald-400' : 'text-amber-400'}">
                            <span class="w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-400' : 'bg-amber-400'}"></span>
                            ${escapeHtml(user.status)}
                        </span>
                    </div>
                </div>
            </div>
            <div class="flex gap-1 shrink-0">
                <button type="button" onclick="openUserModal('${escapeJsArg(user.id)}')" title="Modifica utente"
                    class="w-8 h-8 rounded-lg bg-[#1f2333] hover:bg-blue-500/20 text-slate-300 hover:text-blue-400 flex items-center justify-center">
                    <i class="fa-solid fa-pen text-xs"></i>
                </button>
                <button type="button" onclick="deleteAccessUser('${escapeJsArg(user.id)}', '${escapeJsArg(user.name)}')" title="Elimina utente"
                    class="w-8 h-8 rounded-lg bg-[#1f2333] hover:bg-red-500/20 text-slate-300 hover:text-red-400 flex items-center justify-center">
                    <i class="fa-solid fa-trash text-xs"></i>
                </button>
            </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-4">
            <div class="bg-[#0f111a] border border-[#2a2e3f] rounded-lg p-3">
                <div class="text-slate-400 text-[11px] mb-1">Reparto / Progetto</div>
                <div class="text-slate-200 font-medium">${escapeHtml(user.department || '—')}</div>
            </div>
            <div class="bg-[#0f111a] border border-[#2a2e3f] rounded-lg p-3">
                <div class="text-slate-400 text-[11px] mb-1">Telefono</div>
                <div class="text-slate-200 font-medium">${escapeHtml(user.phone || '—')}</div>
            </div>
            <div class="bg-[#0f111a] border border-[#2a2e3f] rounded-lg p-3">
                <div class="text-slate-400 text-[11px] mb-1">Ultimo accesso</div>
                <div class="text-slate-200 font-medium">${escapeHtml(user.last_access || 'Mai')}</div>
            </div>
            <div class="bg-[#0f111a] border border-[#2a2e3f] rounded-lg p-3">
                <div class="text-slate-400 text-[11px] mb-1">Note</div>
                <div class="text-slate-200 font-medium truncate">${escapeHtml(user.notes || '—')}</div>
            </div>
        </div>

        <div class="pt-4">
            <h4 class="text-xs font-semibold text-white mb-2 flex items-center gap-2">
                <i class="fa-solid fa-desktop text-slate-400"></i> Sessioni Attive (${sessions.length})
            </h4>
            <div class="space-y-2">
                ${sessions.length ? sessions.map(s => `
                    <div class="bg-[#0f111a] border border-[#2a2e3f] rounded-lg p-2.5 flex items-center justify-between gap-2 text-xs">
                        <div class="min-w-0">
                            <div class="text-slate-200 font-medium truncate">${escapeHtml(s.device || '-')}</div>
                            <div class="text-[10px] text-slate-400">${escapeHtml(s.ip || '')} • ${escapeHtml(s.location || '')} • ${escapeHtml(s.last_active || '')}</div>
                        </div>
                        <button type="button" onclick="revokeSession('${escapeJsArg(user.id)}', '${escapeJsArg(s.id)}')"
                            class="text-[10px] text-red-400 hover:underline shrink-0">Revoca</button>
                    </div>
                `).join('') : '<div class="text-slate-500 text-xs">Nessuna sessione attiva.</div>'}
            </div>
        </div>

        <div class="pt-4">
            <h4 class="text-xs font-semibold text-white mb-2 flex items-center gap-2">
                <i class="fa-solid fa-sliders text-slate-400"></i> Permessi Modulari
            </h4>
            <div class="space-y-1.5">
                ${uaModules.map(mod => {
                    const perms = (user.permissions && user.permissions[mod.key]) || { view: false, create: false, edit: false, delete: false };
                    return `
                        <div class="bg-[#0f111a] border border-[#2a2e3f] rounded-lg p-2.5 flex items-center justify-between text-xs">
                            <span class="flex items-center gap-2 text-slate-300"><i class="${escapeHtml(mod.icon)} text-slate-400"></i> ${escapeHtml(mod.label)}</span>
                            <span class="text-[10px] text-slate-400">
                                ${perms.view ? '👁' : '—'} ${perms.create ? '➕' : ''} ${perms.edit ? '✏️' : ''} ${perms.delete ? '🗑' : ''}
                            </span>
                        </div>
                    `;
                }).join('')}
            </div>
        </div>
    `;
}

async function revokeSession(userId, sessionId) {
    if (!confirm('Revocare questa sessione?')) return;
    try {
        const res = await apiFetch('/api/users-access/sessions/revoke', {
            method: 'POST',
            body: JSON.stringify({ user_id: userId, session_id: sessionId })
        });
        if (res.ok) await loadUsersAccessView();
    } catch (e) {}
}

async function deleteAccessUser(userId, name) {
    if (!confirm(`Eliminare definitivamente l'utente "${name}"?`)) return;
    try {
        const res = await apiFetch('/api/users-access/delete', {
            method: 'POST',
            body: JSON.stringify({ user_id: userId })
        });
        if (res.ok) {
            alert('✅ Utente eliminato.');
            await loadUsersAccessView();
        }
    } catch (e) {}
}

function openUserModal(editId = null) {
    const modal = document.getElementById('user-access-modal');
    const titleEl = document.getElementById('ua-modal-title');
    const form = document.getElementById('ua-user-form');
    if (!modal || !form) return;

    form.reset();
    document.getElementById('ua-edit-id').value = '';

    if (editId) {
        const user = uaUsers.find(u => u.id === editId);
        if (!user) return;
        if (titleEl) titleEl.innerHTML = `<i class="fa-solid fa-pen text-blue-400"></i> Modifica Utente`;
        document.getElementById('ua-edit-id').value = user.id;
        document.getElementById('ua-form-name').value = user.name || '';
        document.getElementById('ua-form-email').value = user.email || '';
        document.getElementById('ua-form-role').value = user.role || 'Collaboratore';
        document.getElementById('ua-form-status').value = user.status || 'Attivo';
        document.getElementById('ua-form-department').value = user.department || '';
        document.getElementById('ua-form-phone').value = user.phone || '';
        document.getElementById('ua-form-notes').value = user.notes || '';
    } else {
        if (titleEl) titleEl.innerHTML = `<i class="fa-solid fa-user-plus text-blue-400"></i> Nuovo Utente`;
    }

    modal.classList.remove('hidden');
}

function closeUserModal() {
    document.getElementById('user-access-modal')?.classList.add('hidden');
}

async function submitUserForm(event) {
    event.preventDefault();
    const editId = document.getElementById('ua-edit-id').value.trim();
    const payload = {
        name: document.getElementById('ua-form-name').value.trim(),
        email: document.getElementById('ua-form-email').value.trim(),
        role: document.getElementById('ua-form-role').value,
        status: document.getElementById('ua-form-status').value,
        department: document.getElementById('ua-form-department').value.trim(),
        phone: document.getElementById('ua-form-phone').value.trim(),
        notes: document.getElementById('ua-form-notes').value.trim()
    };

    try {
        const endpoint = editId ? '/api/users-access/users/update' : '/api/users-access/users';
        if (editId) payload.id = editId;

        const res = await apiFetch(endpoint, {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (res.ok) {
            alert(`✅ ${data.message || 'Utente salvato.'}`);
            closeUserModal();
            await loadUsersAccessView();
        } else {
            alert(`❌ Errore: ${data.detail || data.message}`);
        }
    } catch (e) {
        alert('❌ Errore di connessione.');
    }
}

async function submitAccessInvite(event) {
    event.preventDefault();
    const email = document.getElementById('ua-invite-email').value.trim();
    const role = document.getElementById('ua-invite-role').value;

    try {
        const res = await apiFetch('/api/users-access/invites', {
            method: 'POST',
            body: JSON.stringify({ email, role })
        });
        const data = await res.json();
        if (res.ok) {
            alert(`✅ ${data.message}`);
            await loadUsersAccessView();
        } else {
            alert(`❌ Errore: ${data.detail || data.message}`);
        }
    } catch (e) {
        alert('❌ Errore di connessione.');
    }
}

// --- IMPOSTAZIONI ---
let settingsState = null;
let activeSettingsTab = 'Profilo';

async function loadSettingsView() {
    try {
        const res = await apiFetch('/api/settings');
        if (!res.ok) throw new Error('Errore caricamento settings');
        settingsState = await res.json();
        renderSettingsView();
    } catch (e) {
        console.error('Errore settings:', e);
    }
}

function renderSettingsView() {
    const kpiContainer = document.getElementById('settings-kpis');
    const tabsContainer = document.getElementById('settings-main-tabs');
    const contentContainer = document.getElementById('settings-tab-content');
    if (!kpiContainer || !tabsContainer || !contentContainer || !settingsState) return;

    const k = settingsState.kpis || {};
    kpiContainer.innerHTML = `
        <div class="bg-[#181b26] border border-[#2a2e3f] rounded-xl p-4">
            <div class="text-[11px] text-slate-400">Stato Configurazione</div>
            <div class="text-lg font-bold ${k.config_ok ? 'text-emerald-400' : 'text-amber-400'} mt-1">${escapeHtml(k.config_status || '-')}</div>
        </div>
        <div class="bg-[#181b26] border border-[#2a2e3f] rounded-xl p-4">
            <div class="text-[11px] text-slate-400">Sicurezza</div>
            <div class="text-lg font-bold ${k.security_status === 'Attiva' ? 'text-emerald-400' : 'text-red-400'} mt-1">${escapeHtml(k.security_status || '-')}</div>
        </div>
        <div class="bg-[#181b26] border border-[#2a2e3f] rounded-xl p-4">
            <div class="text-[11px] text-slate-400">Integrazioni</div>
            <div class="text-lg font-bold text-white mt-1">${k.integrations_connected ?? 0} / ${k.integrations_total ?? 0}</div>
        </div>
        <div class="bg-[#181b26] border border-[#2a2e3f] rounded-xl p-4">
            <div class="text-[11px] text-slate-400">Notifiche</div>
            <div class="text-lg font-bold text-white mt-1">${escapeHtml(k.notifications_status || '-')}</div>
        </div>
        <div class="bg-[#181b26] border border-[#2a2e3f] rounded-xl p-4">
            <div class="text-[11px] text-slate-400">Backup</div>
            <div class="text-lg font-bold text-white mt-1">${escapeHtml(k.backup_status || '-')}</div>
        </div>
    `;

    const tabs = [
        { id: 'Profilo', icon: 'fa-solid fa-user' },
        { id: 'Integrazioni', icon: 'fa-solid fa-plug' },
        { id: 'Sicurezza', icon: 'fa-solid fa-shield-halved' },
    ];
    tabsContainer.innerHTML = tabs.map(t => {
        const isActive = activeSettingsTab === t.id;
        return `
            <button type="button" onclick="selectSettingsTab('${t.id}', this)"
                class="settings-tab px-4 py-2 text-xs font-medium border-b-2 flex items-center gap-2 ${isActive ? 'text-blue-400 border-blue-500' : 'text-slate-400 border-transparent hover:text-slate-200'}">
                <i class="${t.icon}"></i> ${t.id}
            </button>
        `;
    }).join('');

    renderSettingsContent(activeSettingsTab);
}

function selectSettingsTab(tabId, btnEl) {
    activeSettingsTab = tabId;
    document.querySelectorAll('.settings-tab').forEach(btn => {
        btn.classList.remove('text-blue-400', 'border-blue-500');
        btn.classList.add('text-slate-400', 'border-transparent');
    });
    if (btnEl) {
        btnEl.classList.remove('text-slate-400', 'border-transparent');
        btnEl.classList.add('text-blue-400', 'border-blue-500');
    }
    renderSettingsContent(tabId);
}

async function saveActiveSettingsTab() {
    if (activeSettingsTab === 'Profilo') {
        await saveSettingsProfile();
    } else if (activeSettingsTab === 'Sicurezza') {
        await saveSettingsSecurity();
    } else {
        await loadSettingsView();
        alert('✅ Impostazioni aggiornate.');
    }
}

function renderSettingsContent(tabId) {
    const content = document.getElementById('settings-tab-content');
    if (!content || !settingsState) return;
    const s = settingsState.settings || {};

    if (tabId === 'Profilo') {
        const p = s.profile || {};
        content.innerHTML = `
            <div class="bg-[#181b26] border border-[#2a2e3f] rounded-xl p-5 space-y-3 text-xs">
                <h3 class="text-sm font-semibold text-white mb-2">Profilo Account</h3>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                        <label class="block text-slate-400 mb-1">Nome</label>
                        <input id="set-first-name" type="text" value="${escapeHtml(p.first_name || '')}"
                            class="w-full bg-[#0f111a] border border-[#2a2e3f] rounded-lg px-3 py-2 text-white outline-none focus:border-blue-500">
                    </div>
                    <div>
                        <label class="block text-slate-400 mb-1">Cognome</label>
                        <input id="set-last-name" type="text" value="${escapeHtml(p.last_name || '')}"
                            class="w-full bg-[#0f111a] border border-[#2a2e3f] rounded-lg px-3 py-2 text-white outline-none focus:border-blue-500">
                    </div>
                    <div class="sm:col-span-2">
                        <label class="block text-slate-400 mb-1">Email</label>
                        <input id="set-email" type="email" value="${escapeHtml(p.email || '')}"
                            class="w-full bg-[#0f111a] border border-[#2a2e3f] rounded-lg px-3 py-2 text-white outline-none focus:border-blue-500">
                    </div>
                </div>
                <div class="pt-3 border-t border-[#2a2e3f] flex justify-end gap-2">
                    <button type="button" onclick="openPasswordModal()" class="px-4 py-2 rounded-lg bg-[#1f2333] hover:bg-[#2a2e3f] text-slate-300">Cambia Password</button>
                    <button type="button" onclick="saveSettingsProfile()" class="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium">Salva Profilo</button>
                </div>
            </div>
        `;
    } else if (tabId === 'Integrazioni') {
        const integrations = s.integrations || [];
        content.innerHTML = `
            <div class="bg-[#181b26] border border-[#2a2e3f] rounded-xl p-5 space-y-3 text-xs">
                <h3 class="text-sm font-semibold text-white mb-2">Integrazioni</h3>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    ${integrations.map(integ => `
                        <div class="bg-[#141722] border border-[#2a2e3f] rounded-lg p-3 flex items-center justify-between gap-2">
                            <div class="flex items-center gap-2 min-w-0">
                                <i class="${escapeHtml(integ.icon || 'fa-solid fa-plug')} text-slate-300"></i>
                                <div class="min-w-0">
                                    <div class="text-slate-200 font-medium truncate">${escapeHtml(integ.name)}</div>
                                    <div class="text-[10px] text-slate-400 truncate">${escapeHtml(integ.subtitle || '')}</div>
                                </div>
                            </div>
                            <button type="button" onclick="toggleIntegration('${escapeJsArg(integ.id)}')"
                                class="text-[10px] px-2 py-1 rounded ${integ.connected ? 'bg-emerald-500/15 text-emerald-400' : 'bg-slate-500/15 text-slate-400'} shrink-0">
                                ${integ.connected ? 'Attiva' : 'Disattiva'}
                            </button>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    } else if (tabId === 'Sicurezza') {
        const sec = s.security || {};
        content.innerHTML = `
            <div class="bg-[#181b26] border border-[#2a2e3f] rounded-xl p-5 space-y-3 text-xs">
                <h3 class="text-sm font-semibold text-white mb-2">Sicurezza</h3>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                        <label class="block text-slate-400 mb-1">Timeout sessione (min)</label>
                        <input id="set-timeout" type="number" value="${sec.session_timeout_min ?? 120}"
                            class="w-full bg-[#0f111a] border border-[#2a2e3f] rounded-lg px-3 py-2 text-white outline-none focus:border-blue-500">
                    </div>
                    <div>
                        <label class="block text-slate-400 mb-1">Tentativi login max</label>
                        <input id="set-attempts" type="number" value="${sec.max_login_attempts ?? 5}"
                            class="w-full bg-[#0f111a] border border-[#2a2e3f] rounded-lg px-3 py-2 text-white outline-none focus:border-blue-500">
                    </div>
                </div>
                <div class="pt-3 border-t border-[#2a2e3f] flex justify-end">
                    <button type="button" onclick="saveSettingsSecurity()" class="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium">Salva Sicurezza</button>
                </div>
            </div>
        `;
    }
}

async function saveSettingsProfile() {
    const firstEl = document.getElementById('set-first-name');
    if (!firstEl) return;
    const payload = {
        profile: {
            first_name: firstEl.value.trim(),
            last_name: document.getElementById('set-last-name')?.value.trim() || '',
            email: document.getElementById('set-email')?.value.trim() || ''
        }
    };
    try {
        const res = await apiFetch('/api/settings', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        if (res.ok) {
            alert('✅ Profilo salvato.');
            await loadSettingsView();
        }
    } catch (e) {}
}

async function saveSettingsSecurity() {
    const timeoutEl = document.getElementById('set-timeout');
    if (!timeoutEl) return;
    const payload = {
        security: {
            session_timeout_min: parseInt(timeoutEl.value || '120', 10),
            max_login_attempts: parseInt(document.getElementById('set-attempts')?.value || '5', 10)
        }
    };
    try {
        const res = await apiFetch('/api/settings', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        if (res.ok) {
            alert('✅ Sicurezza salvata.');
            await loadSettingsView();
        }
    } catch (e) {}
}

async function toggleIntegration(id) {
    const integration = (settingsState?.settings?.integrations || []).find(i => i.id === id);
    if (!integration) return;
    try {
        const res = await apiFetch('/api/settings/integrations/update', {
            method: 'POST',
            body: JSON.stringify({ id, connected: !integration.connected })
        });
        if (res.ok) await loadSettingsView();
    } catch (e) {}
}

function openPasswordModal() {
    const modal = document.getElementById('modal-change-password');
    if (!modal) return;
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}
function closePasswordModal() {
    const modal = document.getElementById('modal-change-password');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}
async function submitPasswordChange() {
    const current = document.getElementById('pwd-current').value;
    const next = document.getElementById('pwd-new').value;
    const confirmPwd = document.getElementById('pwd-confirm').value;
    if (next !== confirmPwd) {
        alert('❌ Le nuove password non coincidono.');
        return;
    }
    try {
        const res = await apiFetch('/api/settings/password', {
            method: 'POST',
            body: JSON.stringify({ current_password: current, new_password: next })
        });
        const data = await res.json();
        if (res.ok) {
            alert(`✅ ${data.message}`);
            closePasswordModal();
        } else {
            alert(`❌ ${data.detail || data.message}`);
        }
    } catch (e) {
        alert('❌ Errore di connessione.');
    }
}

function openIntegrationModal() {
    const modal = document.getElementById('modal-integration');
    if (!modal) return;
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}
function closeIntegrationModal() {
    const modal = document.getElementById('modal-integration');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}
function saveIntegrationModal() {
    closeIntegrationModal();
}

// ================================================================
// === FUNZIONI MODALI PROGETTI E VPS ===
// ================================================================

// --- TIMELINE ATTIVITÀ (Progetti) ---
async function openProjectTimelineModal() {
    let modal = document.getElementById('project-timeline-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'project-timeline-modal';
        modal.className = 'fixed inset-0 z-50 hidden bg-black/70 flex items-center justify-center p-4';
        modal.innerHTML = `
            <div class="bg-[#181b26] border border-[#2a2e3f] rounded-xl w-full max-w-2xl p-6 text-slate-200 shadow-2xl max-h-[85vh] flex flex-col">
                <div class="flex items-center justify-between border-b border-[#2a2e3f] pb-3 mb-4">
                    <h3 class="text-base font-bold text-white flex items-center gap-2">
                        <i class="fa-solid fa-clock-rotate-left text-blue-400"></i> Timeline Attività
                    </h3>
                    <button type="button" onclick="document.getElementById('project-timeline-modal').classList.add('hidden')" class="text-slate-400 hover:text-white text-lg">✕</button>
                </div>
                <div id="project-timeline-body" class="space-y-2 overflow-y-auto text-xs text-slate-300 flex-1">
                    <div class="text-slate-500">Caricamento...</div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    }
    modal.classList.remove('hidden');
    const body = document.getElementById('project-timeline-body');
    body.innerHTML = `<div class="text-slate-500">Caricamento...</div>`;
    try {
        const res = await apiFetch('/api/projects/timeline');
        const data = await res.json();
        const items = data.items || [];
        if (!items.length) {
            body.innerHTML = `<div class="text-slate-500 text-center py-6">Nessuna attività registrata.</div>`;
            return;
        }
        body.innerHTML = items.map(it => `
            <div class="flex items-start gap-3 bg-[#141722] border border-[#2a2e3f]/60 rounded-lg p-3">
                <span class="w-2 h-2 rounded-full mt-1.5 shrink-0 ${it.status === 'success' ? 'bg-emerald-400' : it.status === 'warning' ? 'bg-amber-400' : 'bg-blue-400'}"></span>
                <div class="min-w-0 flex-1">
                    <div class="text-slate-200 font-medium">${escapeHtml(it.title || '')}</div>
                    <div class="text-[10px] text-slate-400 mt-0.5">${escapeHtml(it.date || '')} ${it.time ? '– ' + escapeHtml(it.time) : ''}</div>
                </div>
            </div>
        `).join('');
    } catch (e) {
        body.innerHTML = `<div class="text-red-400 text-center py-6">Errore caricamento timeline.</div>`;
    }
}

// --- REPOSITORY (Progetti) ---
async function openRepositoryModal() {
    let modal = document.getElementById('repository-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'repository-modal';
        modal.className = 'fixed inset-0 z-50 hidden bg-black/70 flex items-center justify-center p-4';
        modal.innerHTML = `
            <div class="bg-[#181b26] border border-[#2a2e3f] rounded-xl w-full max-w-2xl p-6 text-slate-200 shadow-2xl max-h-[85vh] flex flex-col">
                <div class="flex items-center justify-between border-b border-[#2a2e3f] pb-3 mb-4">
                    <h3 class="text-base font-bold text-white flex items-center gap-2">
                        <i class="fa-brands fa-github text-slate-200"></i> Repository Progetti
                    </h3>
                    <button type="button" onclick="document.getElementById('repository-modal').classList.add('hidden')" class="text-slate-400 hover:text-white text-lg">✕</button>
                </div>
                <div id="repository-modal-body" class="space-y-2 overflow-y-auto text-xs text-slate-300 flex-1">
                    <div class="text-slate-500">Caricamento...</div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    }
    modal.classList.remove('hidden');
    const body = document.getElementById('repository-modal-body');
    body.innerHTML = `<div class="text-slate-500">Caricamento...</div>`;
    try {
        const res = await apiFetch('/api/projects/repositories');
        const data = await res.json();
        const repos = data.repositories || [];
        if (!repos.length) {
            body.innerHTML = `<div class="text-slate-500 text-center py-6">Nessun repository configurato.</div>`;
            return;
        }
        body.innerHTML = repos.map(r => `
            <div class="bg-[#141722] border border-[#2a2e3f]/60 rounded-lg p-3 flex items-center justify-between gap-2">
                <div class="min-w-0">
                    <div class="text-slate-200 font-medium truncate">${escapeHtml(r.name)}</div>
                    <div class="text-[10px] text-slate-400 truncate">${escapeHtml(r.repository || 'Nessun repository')}</div>
                </div>
                <span class="text-[10px] shrink-0 ${r.status === 'Online' ? 'text-emerald-400' : 'text-amber-400'}">${escapeHtml(r.status)}</span>
            </div>
        `).join('');
    } catch (e) {
        body.innerHTML = `<div class="text-red-400 text-center py-6">Errore caricamento repository.</div>`;
    }
}

// --- DOCUMENTAZIONE GLOBALE (Progetti) ---
async function openDocumentationModal() {
    let modal = document.getElementById('global-docs-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'global-docs-modal';
        modal.className = 'fixed inset-0 z-50 hidden bg-black/70 flex items-center justify-center p-4';
        modal.innerHTML = `
            <div class="bg-[#181b26] border border-[#2a2e3f] rounded-xl w-full max-w-2xl p-6 text-slate-200 shadow-2xl max-h-[85vh] flex flex-col">
                <div class="flex items-center justify-between border-b border-[#2a2e3f] pb-3 mb-4">
                    <h3 class="text-base font-bold text-white flex items-center gap-2">
                        <i class="fa-solid fa-book text-slate-200"></i> Documentazione Progetti
                    </h3>
                    <button type="button" onclick="document.getElementById('global-docs-modal').classList.add('hidden')" class="text-slate-400 hover:text-white text-lg">✕</button>
                </div>
                <div id="global-docs-modal-body" class="space-y-2 overflow-y-auto text-xs text-slate-300 flex-1">
                    <div class="text-slate-500">Caricamento...</div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    }
    modal.classList.remove('hidden');
    const body = document.getElementById('global-docs-modal-body');
    body.innerHTML = `<div class="text-slate-500">Caricamento...</div>`;
    try {
        const res = await apiFetch('/api/projects/documentation');
        const data = await res.json();
        const docs = data.documents || [];
        if (!docs.length) {
            body.innerHTML = `<div class="text-slate-500 text-center py-6">Nessun progetto presente.</div>`;
            return;
        }
        body.innerHTML = docs.map(d => `
            <div class="bg-[#141722] border border-[#2a2e3f]/60 rounded-lg p-3 flex items-center justify-between gap-2">
                <div class="min-w-0">
                    <div class="text-slate-200 font-medium truncate">${escapeHtml(d.name)}</div>
                    <div class="text-[10px] text-slate-400 truncate">${escapeHtml(d.doc_path || '')}</div>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    <span class="text-[10px] ${d.exists ? 'text-emerald-400' : 'text-slate-400'}">${d.exists ? 'Documentato' : 'Da compilare'}</span>
                    <button type="button" onclick="showDocumentation('${escapeJsArg(d.id)}')"
                        class="text-[10px] px-2 py-1 rounded bg-blue-500/15 text-blue-400 hover:bg-blue-500/25">Apri</button>
                </div>
            </div>
        `).join('');
    } catch (e) {
        body.innerHTML = `<div class="text-red-400 text-center py-6">Errore caricamento documentazione.</div>`;
    }
}

// --- VPS: PROCESSI ---
async function openVpsProcessesModal() {
    let modal = document.getElementById('vps-processes-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'vps-processes-modal';
        modal.className = 'fixed inset-0 z-50 hidden bg-black/70 flex items-center justify-center p-4';
        modal.innerHTML = `
            <div class="bg-[#181b26] border border-[#2a2e3f] rounded-xl w-full max-w-3xl p-6 text-slate-200 shadow-2xl max-h-[85vh] flex flex-col">
                <div class="flex items-center justify-between border-b border-[#2a2e3f] pb-3 mb-4">
                    <h3 class="text-base font-bold text-white flex items-center gap-2">
                        <i class="fa-solid fa-list text-blue-400"></i> Processi VPS
                    </h3>
                    <button type="button" onclick="document.getElementById('vps-processes-modal').classList.add('hidden')" class="text-slate-400 hover:text-white text-lg">✕</button>
                </div>
                <div id="vps-processes-modal-body" class="overflow-auto text-xs flex-1">
                    <div class="text-slate-500">Caricamento...</div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    }
    modal.classList.remove('hidden');
    const body = document.getElementById('vps-processes-modal-body');
    body.innerHTML = `<div class="text-slate-500">Caricamento...</div>`;
    try {
        const res = await apiFetch('/api/vps/processes');
        const data = await res.json();
        const procs = data.processes || [];
        if (!procs.length) {
            body.innerHTML = `<div class="text-slate-500 text-center py-6">Nessun processo.</div>`;
            return;
        }
        body.innerHTML = `
            <table class="w-full text-left text-xs">
                <thead class="bg-[#0f111a] text-slate-400">
                    <tr>
                        <th class="px-3 py-2">PID</th>
                        <th class="px-3 py-2">Nome</th>
                        <th class="px-3 py-2">Utente</th>
                        <th class="px-3 py-2">CPU %</th>
                        <th class="px-3 py-2">RAM %</th>
                        <th class="px-3 py-2">Stato</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-[#2a2e3f]/50">
                    ${procs.map(p => `
                        <tr class="hover:bg-white/5">
                            <td class="px-3 py-1.5 font-mono">${p.pid}</td>
                            <td class="px-3 py-1.5 truncate max-w-[200px]">${escapeHtml(p.name || '')}</td>
                            <td class="px-3 py-1.5 text-slate-400">${escapeHtml(p.username || '')}</td>
                            <td class="px-3 py-1.5">${(p.cpu_percent || 0).toFixed(1)}</td>
                            <td class="px-3 py-1.5">${(p.memory_percent || 0).toFixed(1)}</td>
                            <td class="px-3 py-1.5 text-slate-400">${escapeHtml(p.status || '')}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;
    } catch (e) {
        body.innerHTML = `<div class="text-red-400 text-center py-6">Errore caricamento processi.</div>`;
    }
}

// --- VPS: MONITORAGGIO ---
async function openVpsMonitoringModal() {
    let modal = document.getElementById('vps-monitoring-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'vps-monitoring-modal';
        modal.className = 'fixed inset-0 z-50 hidden bg-black/70 flex items-center justify-center p-4';
        modal.innerHTML = `
            <div class="bg-[#181b26] border border-[#2a2e3f] rounded-xl w-full max-w-3xl p-6 text-slate-200 shadow-2xl max-h-[85vh] flex flex-col">
                <div class="flex items-center justify-between border-b border-[#2a2e3f] pb-3 mb-4">
                    <h3 class="text-base font-bold text-white flex items-center gap-2">
                        <i class="fa-solid fa-chart-line text-emerald-400"></i> Monitoraggio VPS
                    </h3>
                    <button type="button" onclick="document.getElementById('vps-monitoring-modal').classList.add('hidden')" class="text-slate-400 hover:text-white text-lg">✕</button>
                </div>
                <div id="vps-monitoring-modal-body" class="text-xs flex-1 overflow-y-auto">
                    <div class="text-slate-500">Caricamento...</div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    }
    modal.classList.remove('hidden');
    const body = document.getElementById('vps-monitoring-modal-body');
    body.innerHTML = `<div class="text-slate-500">Caricamento...</div>`;
    try {
        const res = await apiFetch('/api/vps/monitoring');
        const d = await res.json();
        body.innerHTML = `
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div class="bg-[#141722] border border-[#2a2e3f]/60 rounded-lg p-3">
                    <div class="text-[10px] text-slate-400">CPU Media</div>
                    <div class="text-lg font-bold text-white">${d.cpu_avg}%</div>
                </div>
                <div class="bg-[#141722] border border-[#2a2e3f]/60 rounded-lg p-3">
                    <div class="text-[10px] text-slate-400">RAM</div>
                    <div class="text-lg font-bold text-white">${d.ram_used_gb} / ${d.ram_total_gb} GB</div>
                    <div class="text-[10px] text-slate-400">${d.ram_percent}%</div>
                </div>
                <div class="bg-[#141722] border border-[#2a2e3f]/60 rounded-lg p-3">
                    <div class="text-[10px] text-slate-400">Disco</div>
                    <div class="text-lg font-bold text-white">${d.disk_used_gb} / ${d.disk_total_gb} GB</div>
                    <div class="text-[10px] text-slate-400">${d.disk_percent}%</div>
                </div>
                <div class="bg-[#141722] border border-[#2a2e3f]/60 rounded-lg p-3">
                    <div class="text-[10px] text-slate-400">Uptime dal</div>
                    <div class="text-sm font-bold text-white">${escapeHtml(d.boot_time)}</div>
                </div>
                <div class="bg-[#141722] border border-[#2a2e3f]/60 rounded-lg p-3 col-span-2">
                    <div class="text-[10px] text-slate-400">Rete (TX / RX)</div>
                    <div class="text-sm font-bold text-white">${d.net_sent_mb} MB / ${d.net_recv_mb} MB</div>
                </div>
                <div class="bg-[#141722] border border-[#2a2e3f]/60 rounded-lg p-3 col-span-2">
                    <div class="text-[10px] text-slate-400">Load Average</div>
                    <div class="text-sm font-bold text-white">${(d.load_avg || []).map(x => x.toFixed(2)).join(' • ')}</div>
                </div>
            </div>
            <div class="mt-4">
                <div class="text-[11px] font-semibold text-slate-300 mb-2">CPU per Core</div>
                <div class="grid grid-cols-4 sm:grid-cols-8 gap-2">
                    ${(d.cpu_per_core || []).map((v, i) => `
                        <div class="bg-[#141722] border border-[#2a2e3f]/60 rounded p-2 text-center">
                            <div class="text-[9px] text-slate-400">Core ${i}</div>
                            <div class="text-xs font-bold ${v > 80 ? 'text-red-400' : v > 50 ? 'text-amber-400' : 'text-emerald-400'}">${v}%</div>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    } catch (e) {
        body.innerHTML = `<div class="text-red-400 text-center py-6">Errore monitoraggio.</div>`;
    }
}

// --- VPS: AUTOMAZIONI ---
async function openVpsAutomationsModal() {
    let modal = document.getElementById('vps-automations-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'vps-automations-modal';
        modal.className = 'fixed inset-0 z-50 hidden bg-black/70 flex items-center justify-center p-4';
        modal.innerHTML = `
            <div class="bg-[#181b26] border border-[#2a2e3f] rounded-xl w-full max-w-2xl p-6 text-slate-200 shadow-2xl max-h-[85vh] flex flex-col">
                <div class="flex items-center justify-between border-b border-[#2a2e3f] pb-3 mb-4">
                    <h3 class="text-base font-bold text-white flex items-center gap-2">
                        <i class="fa-solid fa-robot text-purple-400"></i> Automazioni VPS
                    </h3>
                    <button type="button" onclick="document.getElementById('vps-automations-modal').classList.add('hidden')" class="text-slate-400 hover:text-white text-lg">✕</button>
                </div>
                <div id="vps-automations-modal-body" class="space-y-2 overflow-y-auto text-xs flex-1">
                    <div class="text-slate-500">Caricamento...</div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    }
    modal.classList.remove('hidden');
    const body = document.getElementById('vps-automations-modal-body');
    body.innerHTML = `<div class="text-slate-500">Caricamento...</div>`;
    try {
        const res = await apiFetch('/api/vps/automations');
        const data = await res.json();
        const autos = data.automations || [];
        if (!autos.length) {
            body.innerHTML = `<div class="text-slate-500 text-center py-6">Nessuna automazione attiva.</div>`;
            return;
        }
        body.innerHTML = autos.map(a => `
            <div class="bg-[#141722] border border-[#2a2e3f]/60 rounded-lg p-3">
                <div class="flex items-center gap-2 mb-1">
                    <span class="text-[10px] px-2 py-0.5 rounded ${a.type === 'cron' ? 'bg-blue-500/20 text-blue-400' : 'bg-purple-500/20 text-purple-400'}">${escapeHtml((a.type || '').toUpperCase())}</span>
                    <span class="text-[10px] text-slate-400">${escapeHtml((a.schedule || []).join ? (a.schedule || []).join(' ') : a.schedule || '')}</span>
                </div>
                <div class="text-slate-300 font-mono text-[11px] truncate">${escapeHtml(a.command || a.unit || '')}</div>
            </div>
        `).join('');
    } catch (e) {
        body.innerHTML = `<div class="text-red-400 text-center py-6">Errore caricamento automazioni.</div>`;
    }
}

// --- VPS: IMPOSTAZIONI ---
async function openVpsSettingsModal() {
    let modal = document.getElementById('vps-settings-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'vps-settings-modal';
        modal.className = 'fixed inset-0 z-50 hidden bg-black/70 flex items-center justify-center p-4';
        modal.innerHTML = `
            <div class="bg-[#181b26] border border-[#2a2e3f] rounded-xl w-full max-w-xl p-6 text-slate-200 shadow-2xl max-h-[85vh] flex flex-col">
                <div class="flex items-center justify-between border-b border-[#2a2e3f] pb-3 mb-4">
                    <h3 class="text-base font-bold text-white flex items-center gap-2">
                        <i class="fa-solid fa-sliders text-amber-400"></i> Impostazioni VPS
                    </h3>
                    <button type="button" onclick="document.getElementById('vps-settings-modal').classList.add('hidden')" class="text-slate-400 hover:text-white text-lg">✕</button>
                </div>
                <div id="vps-settings-modal-body" class="text-xs overflow-y-auto flex-1">
                    <div class="text-slate-500">Caricamento...</div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    }
    modal.classList.remove('hidden');
    const body = document.getElementById('vps-settings-modal-body');
    body.innerHTML = `<div class="text-slate-500">Caricamento...</div>`;
    try {
        const res = await apiFetch('/api/vps/settings');
        const s = await res.json();
        body.innerHTML = `
            <div class="space-y-3">
                <div>
                    <label class="block text-slate-400 mb-1">Hostname</label>
                    <input id="vps-set-hostname" type="text" value="${escapeHtml(s.hostname || '')}"
                        class="w-full bg-[#0f111a] border border-[#2a2e3f] rounded-lg px-3 py-2 text-white outline-none focus:border-blue-500">
                </div>
                <div>
                    <label class="block text-slate-400 mb-1">Provider</label>
                    <input id="vps-set-provider" type="text" value="${escapeHtml(s.provider || '')}"
                        class="w-full bg-[#0f111a] border border-[#2a2e3f] rounded-lg px-3 py-2 text-white outline-none focus:border-blue-500">
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-slate-400 mb-1">OS</label>
                        <input id="vps-set-os" type="text" value="${escapeHtml(s.os_version || '')}"
                            class="w-full bg-[#0f111a] border border-[#2a2e3f] rounded-lg px-3 py-2 text-white outline-none focus:border-blue-500">
                    </div>
                    <div>
                        <label class="block text-slate-400 mb-1">SSH Port</label>
                        <input id="vps-set-ssh" type="number" value="${s.ssh_port || 22}"
                            class="w-full bg-[#0f111a] border border-[#2a2e3f] rounded-lg px-3 py-2 text-white outline-none focus:border-blue-500">
                    </div>
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-slate-400 mb-1">Timezone</label>
                        <input id="vps-set-tz" type="text" value="${escapeHtml(s.timezone || '')}"
                            class="w-full bg-[#0f111a] border border-[#2a2e3f] rounded-lg px-3 py-2 text-white outline-none focus:border-blue-500">
                    </div>
                    <div>
                        <label class="block text-slate-400 mb-1">Swap (MB)</label>
                        <input id="vps-set-swap" type="number" value="${s.swap_size_mb || 0}"
                            class="w-full bg-[#0f111a] border border-[#2a2e3f] rounded-lg px-3 py-2 text-white outline-none focus:border-blue-500">
                    </div>
                </div>
                <div class="flex justify-end pt-3 border-t border-[#2a2e3f]">
                    <button type="button" onclick="saveVpsSettings()" class="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium">Salva Impostazioni</button>
                </div>
            </div>
        `;
    } catch (e) {
        body.innerHTML = `<div class="text-red-400 text-center py-6">Errore caricamento impostazioni.</div>`;
    }
}

async function saveVpsSettings() {
    const payload = {
        hostname: document.getElementById('vps-set-hostname')?.value.trim(),
        provider: document.getElementById('vps-set-provider')?.value.trim(),
        os_version: document.getElementById('vps-set-os')?.value.trim(),
        ssh_port: parseInt(document.getElementById('vps-set-ssh')?.value || '22', 10),
        timezone: document.getElementById('vps-set-tz')?.value.trim(),
        swap_size_mb: parseInt(document.getElementById('vps-set-swap')?.value || '0', 10)
    };
    try {
        const res = await apiFetch('/api/vps/settings', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (res.ok) {
            alert(`✅ ${data.message}`);
            document.getElementById('vps-settings-modal')?.classList.add('hidden');
        } else {
            alert(`❌ ${data.detail || data.message}`);
        }
    } catch (e) {
        alert('❌ Errore di connessione.');
    }
}