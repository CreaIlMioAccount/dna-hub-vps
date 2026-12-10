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

async function showProjectsView() {
    document.getElementById('view-dashboard')?.classList.add('hidden');
    document.getElementById('view-vps')?.classList.add('hidden');
    document.getElementById('view-backup')?.classList.add('hidden');
    document.getElementById('view-projects')?.classList.remove('hidden');

    await loadProjects();
    await loadProjectStats();
    await loadRecentActivities();

    document.querySelectorAll('#sidebar-container a').forEach(el => {
        el.classList.remove('bg-blue-600', 'text-white');
        el.classList.add('text-slate-400');
    });
    const navProjects = document.getElementById('nav-projects');
    if (navProjects) {
        navProjects.classList.remove('text-slate-400');
        navProjects.classList.add('bg-blue-600', 'text-white');
    }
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