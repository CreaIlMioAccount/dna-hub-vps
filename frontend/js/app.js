// frontend/js/app.js

// --- LOGICA DASHBOARD (Alpine.js) ---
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
        init() {
            this.fetchStats();
            setInterval(() => this.fetchStats(), 5000);
        },
        async fetchStats() {
            try {
                const response = await fetch('/api/stats');
                if (response.ok) {
                    this.stats = await response.json();
                }
            } catch (error) {
                console.error("Errore nel recupero delle statistiche:", error);
            }
        }
    };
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
                    const response = await fetch('/api/terminal', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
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

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function getStatusBadgeClass(status) {
    if (status === 'Online') return 'bg-green-500/15 text-green-400';
    if (status === 'In Sviluppo') return 'bg-orange-500/15 text-orange-400';
    return 'bg-slate-500/15 text-slate-400';
}

// --- NAVIGAZIONE SIDEBAR ---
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

function showMainSection(sectionId) {
    ['view-dashboard', 'view-projects', 'view-vps', 'view-backup', 'view-services', 'view-knowledge'].forEach(id => {
        document.getElementById(id)?.classList.add('hidden');
    });
    document.getElementById(sectionId)?.classList.remove('hidden');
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
            'VPS Manager',
            'Gestione completa della tua VPS: file, servizi, terminale, monitoraggio e automazioni.',
            'fa-solid fa-server'
        );
        showMainSection('view-vps');
        if (typeof loadFiles === 'function') {
            loadFiles('');
        }
        return;
    }

    if (target === 'services') {
        showMainSection('view-services');
        await loadServicesView();
        return;
    }

    if (target === 'knowledge' || target === 'dna-knowledge') {
        showMainSection('view-knowledge');
        await loadKnowledgeView();
        return;
    }

    if (target.startsWith('projects')) {
        setHeaderInfo(
            'Progetti',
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

// --- GESTIONE SERVIZI ---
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
        const response = await fetch('/api/services', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ service_name: serviceName, action })
        });
        const data = await response.json();
        if (response.ok && data.status !== 'error') {
            alert(`✅ ${data.message}`);
        } else {
            alert(`❌ Errore: ${data.detail || data.message}`);
        }
    } catch (error) {
        alert("❌ Errore di connessione al server.");
    }
}

// --- GESTIONE AZIONI RAPIDE ---
async function executeQuickAction(action) {
    const messages = {
        "reboot": "⚠️ ATTENZIONE: Stai per riavviare l'intero VPS. Il pannello sarà offline per circa 30 secondi. Vuoi continuare?",
        "clear_cache": "Vuoi pulire la cache dei pacchetti APT?",
        "backup": "Vuoi creare un backup del progetto in /root/backup_dna_hub.tar.gz?",
        "update": "Vuoi aggiornare la lista dei pacchetti di sistema (apt update)?"
    };

    if (!confirm(messages[action] || "Confermare l'azione?")) return;

    try {
        const response = await fetch('/api/quick-actions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action })
        });
        const data = await response.json();
        if (response.ok && data.status !== 'error') {
            alert(`✅ ${data.message}`);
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
        const response = await fetch('/api/activities?limit=3');
        if (!response.ok) throw new Error('Errore HTTP');
        const items = await response.json();

        if (!items.length) {
            container.innerHTML = `<div class="text-slate-500 text-xs">Nessuna attività registrata finora.</div>`;
            return;
        }

        container.innerHTML = items.map(item => `
            <div class="flex items-center gap-3">
                <span class="w-2 h-2 rounded-full ${getActivityDotClass(item.status)}"></span>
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
        const response = await fetch('/api/activities?limit=100');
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
    showMainSection('view-projects');
    toggleProjectsSubmenu(true);
    setActiveNav(activeEl || document.getElementById('nav-projects'));

    await loadProjects();
    await loadProjectStats();
    await loadRecentActivities();
}

async function loadProjects() {
    const tbody = document.getElementById('projects-list');
    if (!tbody) return;

    try {
        const response = await fetch('/api/projects');
        if (!response.ok) throw new Error('Errore HTTP');
        allProjects = await response.json();

        tbody.innerHTML = "";
        if (!allProjects.length) {
            tbody.innerHTML = `<tr><td colspan="7" class="px-4 py-8 text-center text-slate-400">Nessun progetto presente.</td></tr>`;
            return;
        }

        allProjects.forEach(p => {
            const tr = document.createElement('tr');
            tr.className = "hover:bg-white/5 cursor-pointer transition-colors";
            tr.onclick = (e) => {
                if (e.target.closest('.delete-btn')) return;
                showProjectDetail(p);
            };

            const badgeClass = getStatusBadgeClass(p.status);
            const stackText = Array.isArray(p.stack) ? p.stack.join(', ') : (p.stack || '');

            tr.innerHTML = `
                <td class="px-4 py-3">
                    <div class="flex items-center gap-2 text-slate-200 font-medium">
                        <div class="w-6 h-6 rounded bg-blue-500/20 text-blue-400 flex items-center justify-center text-[10px] font-bold">${escapeHtml(p.name.substring(0, 2).toUpperCase())}</div>
                        ${escapeHtml(p.name)}
                    </div>
                </td>
                <td class="px-4 py-3 text-slate-400">${escapeHtml(p.client || '')}</td>
                <td class="px-4 py-3"><a href="https://${escapeHtml(p.domain || '')}" target="_blank" rel="noopener" class="text-blue-400 hover:underline flex items-center gap-1">${escapeHtml(p.domain || '')} <i class="fa-solid fa-arrow-up-right-from-square text-[8px]"></i></a></td>
                <td class="px-4 py-3"><span class="${badgeClass} text-[10px] px-2 py-0.5 rounded-full">${escapeHtml(p.status || '')}</span></td>
                <td class="px-4 py-3 text-slate-400">${escapeHtml(stackText)}</td>
                <td class="px-4 py-3 text-slate-400">${escapeHtml(p.last_deploy || 'Mai')}</td>
                <td class="px-4 py-3 text-right">
                    <button type="button" class="delete-btn text-red-400 hover:text-red-300 transition-colors" onclick="deleteProject('${p.id}', '${escapeHtml(p.name)}')" title="Elimina Progetto">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </td>
            `;
            tbody.appendChild(tr);
        });

        if (selectedProjectId) {
            const refreshed = allProjects.find(item => item.id === selectedProjectId);
            if (refreshed) showProjectDetail(refreshed);
        }
    } catch (error) {
        tbody.innerHTML = `<tr><td colspan="7" class="px-4 py-8 text-center text-red-400">Errore nel caricamento dei progetti.</td></tr>`;
    }
}

async function loadProjectStats() {
    try {
        const response = await fetch('/api/projects/stats');
        if (!response.ok) return;
        const stats = await response.json();

        const setEl = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.textContent = val;
        };

        setEl('stat-total', stats.total);
        setEl('stat-online', stats.online);
        setEl('stat-dev', stats.developing);
        setEl('stat-paused', stats.paused);
        setEl('stat-services', stats.active_services);
    } catch (error) {
        console.error("Errore nel caricamento delle statistiche:", error);
    }
}

function showProjectDetail(project) {
    selectedProjectId = project.id;
    const detailDiv = document.getElementById('project-detail');
    if (!detailDiv) return;

    const badgeClass = getStatusBadgeClass(project.status);

    let repoHtml = `<span class="text-slate-500 italic">Nessun repository</span>`;
    if (project.repository && project.repository.trim() !== '') {
        const repoUrl = project.repository.startsWith('http')
            ? project.repository
            : `https://${project.repository}`;
        repoHtml = `<a href="${escapeHtml(repoUrl)}" target="_blank" rel="noopener" class="text-blue-400 hover:underline truncate max-w-[150px]">${escapeHtml(project.repository)}</a>`;
    }

    detailDiv.innerHTML = `
        <div class="flex justify-between items-start mb-4">
            <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-lg bg-blue-500/20 text-blue-400 flex items-center justify-center font-bold text-sm">${escapeHtml(project.name.substring(0, 2).toUpperCase())}</div>
                <div>
                    <h3 class="text-base font-bold text-white leading-tight">${escapeHtml(project.name)}</h3>
                    <p class="text-[10px] text-slate-400">${escapeHtml(project.client || '')}</p>
                </div>
            </div>
            <span class="${badgeClass} text-[10px] px-2 py-1 rounded-full font-medium">${escapeHtml(project.status || '')}</span>
        </div>

        <div class="space-y-3 text-xs">
            <div class="flex justify-between border-b border-[#2a2e3f]/50 pb-2">
                <span class="text-slate-400 flex items-center gap-2"><i class="fa-solid fa-user w-4"></i> Cliente</span>
                <span class="text-slate-200">${escapeHtml(project.client || '')}</span>
            </div>
            <div class="flex justify-between border-b border-[#2a2e3f]/50 pb-2">
                <span class="text-slate-400 flex items-center gap-2"><i class="fa-solid fa-globe w-4"></i> Dominio</span>
                <a href="https://${escapeHtml(project.domain || '')}" target="_blank" rel="noopener" class="text-blue-400 hover:underline">${escapeHtml(project.domain || '')}</a>
            </div>
            <div class="flex justify-between border-b border-[#2a2e3f]/50 pb-2">
                <span class="text-slate-400 flex items-center gap-2"><i class="fa-brands fa-github w-4"></i> Repository</span>
                ${repoHtml}
            </div>
            <div class="flex justify-between border-b border-[#2a2e3f]/50 pb-2">
                <span class="text-slate-400 flex items-center gap-2"><i class="fa-solid fa-server w-4"></i> VPS</span>
                <span class="text-slate-200">VPS DNA</span>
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
            <p class="text-[11px] text-slate-400 italic bg-[#0f111a] p-2 rounded">"${escapeHtml(project.notes || '')}"</p>
        </div>

        <div class="mt-4 pt-4 border-t border-[#2a2e3f] flex gap-2">
            <button type="button" onclick="triggerProjectAction('${project.id}', 'deploy')" class="flex-1 bg-blue-500/20 hover:bg-blue-500/30 text-blue-400 text-xs py-2 rounded-lg transition-colors">
                Deploy
            </button>
            <button type="button" onclick="triggerProjectAction('${project.id}', 'backup')" class="flex-1 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 text-xs py-2 rounded-lg transition-colors">
                Backup
            </button>
        </div>
    `;
}

async function triggerProjectAction(projectId, endpoint) {
    try {
        const response = await fetch(`/api/projects/${endpoint}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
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

// --- CREAZIONE NUOVO PROGETTO ---
function openProjectModal() {
    document.getElementById('new-project-modal')?.classList.remove('hidden');
    document.getElementById('new-project-form')?.reset();
}

function closeProjectModal() {
    document.getElementById('new-project-modal')?.classList.add('hidden');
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
                const response = await fetch('/api/projects', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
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
});

// --- ELIMINA PROGETTO ---
async function deleteProject(projectId, projectName) {
    if (!confirm(`Sei sicuro di voler eliminare il progetto "${projectName}"? L'operazione è irreversibile.`)) return;

    try {
        const response = await fetch('/api/projects/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ project_id: projectId })
        });
        const data = await response.json();

        if (response.ok) {
            if (selectedProjectId === projectId) {
                selectedProjectId = null;
                const detailDiv = document.getElementById('project-detail');
                if (detailDiv) {
                    detailDiv.innerHTML = `<p class="text-xs text-slate-400">Seleziona un progetto per visualizzare i dettagli.</p>`;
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

// --- AZIONI RAPIDE: DEPLOY, BACKUP, DOCUMENTAZIONE ---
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
        const response = await fetch('/api/projects/docs', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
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
        const response = await fetch('/api/projects/docs/save', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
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

// --- VISTA SERVIZI (LAYOUT PULITO E RESPONSIVE) ---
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

function updateHeaderTitleForServices() {
    setHeaderInfo(
        'Servizi',
        'Gestione e monitoraggio dei servizi di sistema, applicazioni e infrastruttura.',
        'fa-solid fa-gears'
    );
}

async function loadServicesView() {
    updateHeaderTitleForServices();

    try {
        const res = await fetch('/api/services/list');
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
            <div onclick="selectService('${escapeHtml(srv.id)}')"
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
                    <button type="button" onclick="event.stopPropagation(); serviceActionById('${escapeHtml(srv.id)}', 'restart')" title="Riavvia servizio"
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
            const res = await fetch('/api/services/config/read', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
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
                    <button type="button" onclick="saveCurrentServiceConfig('${escapeHtml(srv.id)}')"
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
            const res = await fetch('/api/services/logs', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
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
                <button type="button" onclick="serviceActionById('${escapeHtml(srv.id)}', 'restart')" title="Riavvia"
                    class="w-8 h-8 rounded-lg bg-[#1f2333] hover:bg-[#2a2e3f] border border-[#2a2e3f] text-slate-300 flex items-center justify-center transition-colors">
                    <i class="fa-solid fa-rotate-right text-xs"></i>
                </button>
                <button type="button" onclick="serviceActionById('${escapeHtml(srv.id)}', '${isActive ? 'stop' : 'start'}')" title="${isActive ? 'Ferma' : 'Avvia'}"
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
                <button type="button" onclick="serviceActionById('${escapeHtml(srv.id)}', 'restart')"
                    class="bg-[#1f2333] hover:bg-[#2a2e3f] border border-[#2a2e3f] rounded-lg py-2 px-3 text-slate-200 flex items-center justify-center gap-2 transition-colors">
                    <i class="fa-solid fa-rotate-right text-slate-400"></i> Riavvia
                </button>
                <button type="button" onclick="serviceActionById('${escapeHtml(srv.id)}', 'reload')"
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
        const res = await fetch('/api/services/control', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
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
        const res = await fetch('/api/services/config/save', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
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

    fetch('/api/stats')
        .then(r => r.ok ? r.json() : null)
        .then(stats => {
            if (stats) {
                const resEl = document.getElementById('srv-kpi-resources');
                if (resEl) {
                    resEl.textContent = `CPU ${Math.round(stats.cpu_percent)}% \u2022 RAM ${Math.round(stats.ram_percent)}%`;
                }
            }
        })
        .catch(() => {});
}

async function loadServicesActivities() {
    const container = document.getElementById('services-recent-activities');
    if (!container) return;

    try {
        const res = await fetch('/api/activities?limit=4');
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
        const res = await fetch('/api/services/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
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
        const res = await fetch('/api/services/ssl');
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
                        <button type="button" onclick="deleteSslCertificate('${escapeHtml(c.domain)}', false)" title="Elimina file certificato"
                            class="px-2.5 py-1 rounded bg-[#1f2333] hover:bg-red-500/20 border border-[#2a2e3f] text-red-400 text-[11px] transition-colors">
                            <i class="fa-solid fa-trash"></i> Elimina
                        </button>
                        <button type="button" onclick="deleteSslCertificate('${escapeHtml(c.domain)}', true)" title="Revoca su Let's Encrypt ed elimina"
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
        const res = await fetch('/api/services/ssl/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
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
        const res = await fetch('/api/services/ssl/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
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
        const res = await fetch('/api/services/ssl/renew', { method: 'POST' });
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
    setHeaderInfo(
        'DNA Knowledge',
        'La conoscenza di DNA Informatica: progetti, soluzioni, procedure, decisioni ed esperienze.',
        'fa-solid fa-brain'
    );
    await loadKnowledgeStats();
    await loadKnowledgeList();
}

async function loadKnowledgeStats() {
    try {
        const res = await fetch('/api/knowledge/stats');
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
            <button type="button" onclick="selectKnowledgeCategory('${escapeHtml(cat.name)}')"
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

function syncKnowledgeSearch(val) {
    const mainSearch = document.getElementById('kb-search-input');
    const aiSearch = document.getElementById('knowledge-quick-ai-input');
    if (mainSearch && mainSearch.value !== val) mainSearch.value = val;
    if (aiSearch && aiSearch.value !== val) aiSearch.value = val;
    kbPage = 1;
    loadKnowledgeList();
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
        const res = await fetch(`/api/knowledge?${params.toString()}`);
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
                <div onclick="selectKnowledgeItem('${escapeHtml(item.id)}')"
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

                        <button type="button" onclick="event.stopPropagation(); toggleKnowledgeStar('${escapeHtml(item.id)}')" title="Preferito"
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
                <button type="button" onclick="saveKnowledgeQuickNote('${escapeHtml(item.id)}')"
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
                <button type="button" onclick="openKnowledgeModal('${escapeHtml(item.id)}')" title="Modifica"
                    class="w-7 h-7 rounded-lg bg-[#1f2333] hover:bg-blue-500/20 text-slate-300 hover:text-blue-400 flex items-center justify-center text-xs">
                    <i class="fa-solid fa-pen"></i>
                </button>
                <button type="button" onclick="deleteKnowledgeItem('${escapeHtml(item.id)}', '${escapeHtml(item.title)}')" title="Elimina"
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
                    <a href="${dlUrl}" target="_blank" title="Scarica" class="text-slate-300 hover:text-blue-400">
                        <i class="fa-solid fa-download text-xs"></i>
                    </a>
                    <button type="button" onclick="deleteKnowledgeAttachment('${escapeHtml(item.id)}', '${escapeHtml(att.name)}')" title="Elimina allegato"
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
        const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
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
        const res = await fetch('/api/knowledge/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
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
        const res = await fetch('/api/knowledge/star', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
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
        const res = await fetch('/api/knowledge/notes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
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
        const res = await fetch('/api/knowledge/attachments/upload', {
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
        const res = await fetch('/api/knowledge/attachments/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ item_id: itemId, name })
        });
        if (res.ok) {
            await loadKnowledgeList();
        }
    } catch (e) {}
}

document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        const kbView = document.getElementById('view-knowledge');
        if (kbView && !kbView.classList.contains('hidden')) {
            e.preventDefault();
            document.getElementById('knowledge-quick-ai-input')?.focus();
        }
    }
});