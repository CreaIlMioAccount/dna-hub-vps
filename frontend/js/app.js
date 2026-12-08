// frontend/js/app.js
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
            // Aggiorna i dati ogni 5 secondi
            setInterval(() => this.fetchStats(), 5000);
        },
        async fetchStats() {
            try {
                // Percorso relativo: Nginx lo girerà al backend Python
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

                // Mostra comando
                output.innerHTML += `<div class="mt-2"><span class="text-green-400">root@vps:~#</span> <span class="text-white">${command}</span></div>`;
                input.value = '';
                output.scrollTop = output.scrollHeight;

                // Chiama il backend
                try {
                    // Percorso relativo: Nginx lo girerà al backend Python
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

// Funzione per RIAVVIARE un servizio
async function restartService(serviceName) {
    if (!confirm(`Sei sicuro di voler riavviare il servizio "${serviceName}"?`)) return;
    await executeServiceAction(serviceName, 'restart');
}

// Funzione per FERMARE un servizio
async function stopService(serviceName) {
    if (!confirm(`Sei sicuro di voler fermare il servizio "${serviceName}"?`)) return;
    await executeServiceAction(serviceName, 'stop');
}

// Funzione generica che chiama il backend
async function executeServiceAction(serviceName, action) {
    try {
        const response = await fetch('/api/services', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                service_name: serviceName, 
                action: action 
            })
        });
        
        const data = await response.json();
        
        if (response.ok) {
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

    if (!confirm(messages[action])) return;

    try {
        const response = await fetch('/api/quick-actions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: action })
        });

        const data = await response.json();
        if (response.ok) {
            alert(`✅ ${data.message}`);
        } else {
            alert(`❌ Errore: ${data.detail || data.message}`);
        }
    } catch (error) {
        alert("❌ Errore di connessione al server.");
    }
}

