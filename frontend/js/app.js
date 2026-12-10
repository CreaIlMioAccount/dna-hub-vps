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

                output.innerHTML += `<div class="mt-2"><span class="text-green-400">root@vps:~#</span> <span class="text-white">${command}</span></div>`;
                input.value = '';
                output.scrollTop = output.scrollHeight;

                try {
                    const response = await fetch('/api/terminal', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ command: command })
                    });
                    const data = await response.json();
                    
                    if (data.output) {
                        output.innerHTML += `<div class="text-slate-400 whitespace-pre-wrap">${data.output}</div>`;
                    }
                } catch (error) {
                    output.innerHTML += `<div class="text-red-400">Errore di connessione con il backend Python.</div>`;
                }
                output.scrollTop = output.scrollHeight;
            }
        });
    }
});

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
            body: JSON.stringify({ service_name: serviceName, action: action })
        });
        const data = await response.json();
        if (response.ok) alert(`✅ ${data.message}`);
        else alert(`❌ Errore: ${data.detail || data.message}`);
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

    if (!confirm(messages[action])) return;

    try {
        const response = await fetch('/api/quick-actions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: action })
        });
        const data = await response.json();
        if (response.ok) alert(`✅ ${data.message}`);
        else alert(`❌ Errore: ${data.detail || data.message}`);
    } catch (error) {
        alert("❌ Errore di connessione al server.");
    }
}

// --- GESTIONE PROGETTI ---
let allProjects = []; // Variabile globale per memorizzare i progetti caricati

async function showProjectsView() {
    document.getElementById('view-dashboard').classList.add('hidden');
    document.getElementById('view-vps').classList.add('hidden');
    document.getElementById('view-backup')?.classList.add('hidden');
    
    document.getElementById('view-projects').classList.remove('hidden');
    
    await loadProjects();
    await loadProjectStats();
    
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
        allProjects = await response.json(); // Salva i progetti nella variabile globale
        
        tbody.innerHTML = "";
        allProjects.forEach(p => {
            const tr = document.createElement('tr');
            tr.className = "hover:bg-white/5 cursor-pointer transition-colors";
            tr.onclick = (e) => {
                if (e.target.closest('.delete-btn')) return;
                showProjectDetail(p);
            };
            
            const statusColor = p.status === 'Online' ? 'green' : p.status === 'In Sviluppo' ? 'orange' : 'slate';
            
            tr.innerHTML = `
                <td class="px-4 py-3">
                    <div class="flex items-center gap-2 text-slate-200 font-medium">
                        <div class="w-6 h-6 rounded bg-blue-500/20 text-blue-400 flex items-center justify-center text-[10px] font-bold">${p.name.substring(0,2).toUpperCase()}</div>
                        ${p.name}
                    </div>
                </td>
                <td class="px-4 py-3 text-slate-400">${p.client}</td>
                <td class="px-4 py-3"><a href="https://${p.domain}" target="_blank" class="text-blue-400 hover:underline flex items-center gap-1">${p.domain} <i class="fa-solid fa-arrow-up-right-from-square text-[8px]"></i></a></td>
                <td class="px-4 py-3"><span class="bg-${statusColor}-500/15 text-${statusColor}-400 text-[10px] px-2 py-0.5 rounded-full">${p.status}</span></td>
                <td class="px-4 py-3 text-slate-400">${p.stack.join(', ')}</td>
                <td class="px-4 py-3 text-slate-400">${p.last_deploy}</td>
                <td class="px-4 py-3 text-right">
                    <button class="delete-btn text-red-400 hover:text-red-300 transition-colors" onclick="deleteProject('${p.id}', '${p.name}')" title="Elimina Progetto">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    } catch (error) {
        tbody.innerHTML = `<tr><td colspan="7" class="px-4 py-8 text-center text-red-400">Errore nel caricamento dei progetti.</td></tr>`;
    }
}

async function loadProjectStats() {
    try {
        const response = await fetch('/api/projects/stats');
        const stats = await response.json();
        
        document.getElementById('stat-total').textContent = stats.total;
        document.getElementById('stat-online').textContent = stats.online;
        document.getElementById('stat-dev').textContent = stats.developing;
        document.getElementById('stat-paused').textContent = stats.paused;
        document.getElementById('stat-services').textContent = stats.active_services;
    } catch (error) {
        console.error("Errore nel caricamento delle statistiche:", error);
    }
}

// Mostra il dettaglio del progetto a destra
function showProjectDetail(project) {
    const detailDiv = document.getElementById('project-detail');
    if (!detailDiv) return;

    const statusColor = project.status === 'Online' ? 'green' : project.status === 'In Sviluppo' ? 'orange' : 'slate';

    let repoHtml = '';
    if (project.repository && project.repository.trim() !== '') {
        const repoUrl = project.repository.startsWith('http') ? project.repository : `https://${project.repository}`;
        repoHtml = `<a href="${repoUrl}" target="_blank" class="text-blue-400 hover:underline truncate max-w-[150px]">${project.repository}</a>`;
    } else {
        repoHtml = `<span class="text-slate-500 italic">Nessun repository</span>`;
    }

    detailDiv.innerHTML = `
        <div class="flex justify-between items-start mb-4">
            <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-lg bg-blue-500/20 text-blue-400 flex items-center justify-center font-bold text-sm">${project.name.substring(0,2).toUpperCase()}</div>
                <div>
                    <h3 class="text-base font-bold text-white leading-tight">${project.name}</h3>
                    <p class="text-[10px] text-slate-400">${project.client}</p>
                </div>
            </div>
            <span class="bg-${statusColor}-500/15 text-${statusColor}-400 text-[10px] px-2 py-1 rounded-full font-medium">${project.status}</span>
        </div>

        <div class="space-y-3 text-xs">
            <div class="flex justify-between border-b border-[#2a2e3f]/50 pb-2">
                <span class="text-slate-400 flex items-center gap-2"><i class="fa-solid fa-user w-4"></i> Cliente</span>
                <span class="text-slate-200">${project.client}</span>
            </div>
            <div class="flex justify-between border-b border-[#2a2e3f]/50 pb-2">
                <span class="text-slate-400 flex items-center gap-2"><i class="fa-solid fa-globe w-4"></i> Dominio</span>
                <a href="https://${project.domain}" target="_blank" class="text-blue-400 hover:underline">${project.domain}</a>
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
                <span class="text-slate-200">${project.database}</span>
            </div>
            <div class="flex justify-between border-b border-[#2a2e3f]/50 pb-2">
                <span class="text-slate-400 flex items-center gap-2"><i class="fa-solid fa-lock w-4"></i> SSL</span>
                <span class="text-green-400">${project.ssl_status}</span>
            </div>
            <div class="flex justify-between border-b border-[#2a2e3f]/50 pb-2">
                <span class="text-slate-400 flex items-center gap-2"><i class="fa-solid fa-calendar w-4"></i> Ultimo Deploy</span>
                <span class="text-slate-200">${project.last_deploy}</span>
            </div>
            <div class="flex justify-between pb-2">
                <span class="text-slate-400 flex items-center gap-2"><i class="fa-solid fa-clock w-4"></i> Ultimo Backup</span>
                <span class="text-slate-200">${project.last_backup}</span>
            </div>
        </div>

        <div class="mt-4 pt-4 border-t border-[#2a2e3f]">
            <h4 class="text-xs font-semibold text-white mb-2 flex items-center gap-2"><i class="fa-solid fa-file-lines text-slate-400"></i> Note Progetto</h4>
            <p class="text-[11px] text-slate-400 italic bg-[#0f111a] p-2 rounded">"${project.notes}"</p>
        </div>
        
        <div class="mt-4 pt-4 border-t border-[#2a2e3f]">
            <button onclick="openEditProjectModal('${project.id}')" class="w-full bg-orange-500/20 hover:bg-orange-500/30 text-orange-400 text-xs py-2 rounded-lg flex items-center justify-center gap-2 transition-colors">
                <i class="fa-solid fa-pen"></i> Modifica Progetto
            </button>
        </div>
    `;
}

// --- CREAZIONE NUOVO PROGETTO ---

function openProjectModal() {
    document.getElementById('new-project-modal').classList.remove('hidden');
    document.getElementById('new-project-form').reset();
}

function closeProjectModal() {
    document.getElementById('new-project-modal').classList.add('hidden');
}

document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('new-project-form');
    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const newProject = {
                name: document.getElementById('new-name').value,
                client: document.getElementById('new-client').value,
                domain: document.getElementById('new-domain').value,
                path: document.getElementById('new-path').value,
                stack: document.getElementById('new-stack').value.split(',').map(s => s.trim()).filter(s => s !== ''),
                status: document.getElementById('new-status').value,
                notes: document.getElementById('new-notes').value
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
                    loadProjects();
                    loadProjectStats();
                } else {
                    alert(`❌ Errore: ${data.detail}`);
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
            alert(`✅ ${data.message}`);
            loadProjects();
            loadProjectStats();
        } else {
            alert(`❌ Errore: ${data.detail}`);
        }
    } catch (error) {
        alert("❌ Errore di connessione al server.");
    }
}

// --- MODIFICA PROGETTO ---

let currentEditingProjectId = null;

function openEditProjectModal(projectId) {
    const project = allProjects.find(p => p.id === projectId);
    if (!project) {
        alert("Progetto non trovato.");
        return;
    }
    
    currentEditingProjectId = project.id;
    
    document.getElementById('edit-project-id').value = project.id;
    document.getElementById('edit-name').value = project.name;
    document.getElementById('edit-client').value = project.client;
    document.getElementById('edit-domain').value = project.domain;
    document.getElementById('edit-path').value = project.path;
    document.getElementById('edit-stack').value = project.stack.join(', ');
    document.getElementById('edit-status').value = project.status;
    document.getElementById('edit-notes').value = project.notes;
    
    document.getElementById('edit-project-modal').classList.remove('hidden');
}

function closeEditProjectModal() {
    document.getElementById('edit-project-modal').classList.add('hidden');
    currentEditingProjectId = null;
}

document.addEventListener('DOMContentLoaded', () => {
    const editForm = document.getElementById('edit-project-form');
    if (editForm) {
        editForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const updatedProject = {
                project_id: document.getElementById('edit-project-id').value,
                name: document.getElementById('edit-name').value,
                client: document.getElementById('edit-client').value,
                domain: document.getElementById('edit-domain').value,
                path: document.getElementById('edit-path').value,
                stack: document.getElementById('edit-stack').value.split(',').map(s => s.trim()).filter(s => s !== ''),
                status: document.getElementById('edit-status').value,
                notes: document.getElementById('edit-notes').value
            };

            try {
                const response = await fetch('/api/projects/update', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(updatedProject)
                });
                
                const data = await response.json();
                
                if (response.ok) {
                    alert(`✅ ${data.message}`);
                    closeEditProjectModal();
                    
                    // Ricarica i progetti dal server
                    await loadProjects();
                    await loadProjectStats();
                    
                    // Riapri il dettaglio del progetto modificato (cerca nella nuova lista)
                    const updatedProjectData = allProjects.find(p => p.id === updatedProject.project_id);
                    if (updatedProjectData) {
                        showProjectDetail(updatedProjectData);
                    }
                } else {
                    alert(`❌ Errore: ${data.detail}`);
                }
            } catch (error) {
                alert("❌ Errore di connessione al server.");
            }
        });
    }
});