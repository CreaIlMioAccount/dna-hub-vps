// frontend/js/filemanager.js

let currentPath = "";
let currentFile = null;
let currentFileIsDir = false;

document.addEventListener('DOMContentLoaded', () => {
    loadFiles("");
    
    document.getElementById('save-file-btn')?.addEventListener('click', saveFile);
    document.getElementById('btn-new-folder')?.addEventListener('click', createFolder);
    document.getElementById('btn-new-file')?.addEventListener('click', createFile);
    document.getElementById('btn-delete')?.addEventListener('click', deleteItem);
    document.getElementById('btn-edit')?.addEventListener('click', editFile);
    document.getElementById('btn-cancel-edit')?.addEventListener('click', cancelEdit);

    document.getElementById('btn-upload')?.addEventListener('click', () => {
        document.getElementById('file-upload-input')?.click();
    });
    document.getElementById('file-upload-input')?.addEventListener('change', uploadFile);

    // Gestione Menu 3 Puntini
    const btnMore = document.getElementById('btn-more');
    const moreMenu = document.getElementById('more-menu');
    
    if (btnMore && moreMenu) {
        btnMore.addEventListener('click', (e) => {
            e.stopPropagation();
            moreMenu.classList.toggle('hidden');
        });
        
        document.addEventListener('click', (e) => {
            if (!btnMore.contains(e.target) && !moreMenu.contains(e.target)) {
                moreMenu.classList.add('hidden');
            }
        });
    }

    document.getElementById('menu-download')?.addEventListener('click', () => {
        moreMenu.classList.add('hidden');
        downloadFile();
    });
    document.getElementById('menu-rename')?.addEventListener('click', () => {
        moreMenu.classList.add('hidden');
        renameItem();
    });

    // NUOVO: Listener per la checkbox "Seleziona Tutto"
    document.getElementById('select-all-checkbox')?.addEventListener('change', selectAllItems);
});

async function loadFiles(path) {
    try {
        const response = await fetch(`/api/files?path=${encodeURIComponent(path)}`);
        if (!response.ok) throw new Error("Errore nel caricamento dei file");
        const data = await response.json();
        currentPath = data.current_path;
        
        // Reset dello stato quando si cambia cartella
        currentFile = null;
        currentFileIsDir = false;
        resetEditor();

        // Deseleziona la checkbox "Seleziona Tutto" quando cambi cartella
        const selectAllCb = document.getElementById('select-all-checkbox');
        if (selectAllCb) selectAllCb.checked = false;

        renderFileList(data.files);
        renderTree(path);
        updatePathDisplay(path);
    } catch (error) {
        console.error(error);
        alert("Errore nel caricamento della cartella.");
    }
}

function resetEditor() {
    const filenameEl = document.getElementById('editor-filename');
    const textareaEl = document.getElementById('editor-textarea');
    if (filenameEl) filenameEl.textContent = "Nessun file";
    if (textareaEl) textareaEl.value = "";
}

function updatePathDisplay(path) {
    const display = document.getElementById('current-path-text');
    if (display) display.textContent = path === "" ? "/var/www" : `/var/www/${path}`;
}

function renderFileList(files) {
    const tbody = document.getElementById('file-list-body');
    if (!tbody) return;
    tbody.innerHTML = "";

    if (currentPath !== "") {
        const trBack = document.createElement('tr');
        trBack.className = "hover:bg-white/5 cursor-pointer";
        trBack.innerHTML = `
            <td class="px-4 py-2"></td>
            <td class="px-4 py-2 flex items-center gap-2 text-slate-300" colspan="4">
                <i class="fa-solid fa-arrow-left text-slate-400"></i> ..
            </td>`;
        trBack.onclick = () => {
            const parentPath = currentPath.split('/').slice(0, -1).join('/');
            loadFiles(parentPath);
        };
        tbody.appendChild(trBack);
    }

    files.forEach(file => {
        const tr = document.createElement('tr');
        tr.className = "hover:bg-white/5 cursor-pointer";
        let icon = file.is_dir ? '<i class="fa-solid fa-folder text-orange-400"></i>' : '<i class="fa-regular fa-file-lines text-slate-400"></i>';
        let size = file.is_dir ? "—" : formatSize(file.size);
        
        tr.innerHTML = `
            <td class="px-4 py-2"><input type="checkbox" class="accent-blue-500 row-checkbox"></td>
            <td class="px-4 py-2 flex items-center gap-2 text-slate-300">${icon} ${file.name}</td>
            <td class="px-4 py-2 text-slate-400">${file.is_dir ? 'Cartella' : 'File'}</td>
            <td class="px-4 py-2 text-slate-400">${size}</td>
            <td class="px-4 py-2 text-slate-400">${new Date(file.modified * 1000).toLocaleString()}</td>
        `;

        tr.onclick = (e) => {
            // Se clicchi sulla checkbox, seleziona la riga e fermati
            if (e.target.type === 'checkbox') {
                e.stopPropagation();
            }
            
            // Evidenzia la riga selezionata
            document.querySelectorAll('#file-list-body tr').forEach(r => r.classList.remove('bg-blue-500/10'));
            tr.classList.add('bg-blue-500/10');

            // Salva il percorso e il tipo (file o cartella)
            currentFile = currentPath ? `${currentPath}/${file.name}` : file.name;
            currentFileIsDir = file.is_dir;

            // Se è una cartella, la apre solo se NON hai cliccato sulla checkbox
            if (file.is_dir) {
                if (e.target.type !== 'checkbox') {
                    loadFiles(currentFile);
                }
            } else {
                // Se è un file, lo apre nell'editor
                openFile(currentFile, file.name);
            }
        };
        tbody.appendChild(tr);
    });
}

function renderTree(path) {
    const treeDiv = document.getElementById('file-tree');
    if (!treeDiv) return;
    treeDiv.innerHTML = `
        <div class="flex items-center gap-2 px-2 py-1.5 text-slate-400 hover:bg-white/5 rounded cursor-pointer" onclick="loadFiles('')">
            <i class="fa-solid fa-chevron-down text-[10px]"></i> <i class="fa-solid fa-folder text-orange-400"></i> var
        </div>
        <div class="flex items-center gap-2 px-2 py-1.5 bg-blue-500/15 text-blue-400 rounded cursor-pointer ml-4" onclick="loadFiles('')">
            <i class="fa-solid fa-chevron-down text-[10px]"></i> <i class="fa-solid fa-folder text-orange-400"></i> www
        </div>
        <div class="ml-8 text-slate-500 italic text-[11px] px-2 py-1">
            ${path === "" ? "Radice" : path}
        </div>
    `;
}

async function openFile(path, filename) {
    try {
        const response = await fetch(`/api/file-content?path=${encodeURIComponent(path)}`);
        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.detail || "Errore nel caricamento del file.");
        }
        const data = await response.json();
        document.getElementById('editor-filename').textContent = filename;
        document.getElementById('editor-textarea').value = data.content;
        currentFile = path;
        currentFileIsDir = false;
    } catch (error) {
        alert(error.message);
        resetEditor();
    }
}

async function saveFile() {
    if (!currentFile || currentFileIsDir) { 
        alert("Seleziona un file (non una cartella) per salvarlo."); 
        return; 
    }
    const content = document.getElementById('editor-textarea').value;
    try {
        const response = await fetch('/api/save-file', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: currentFile, content: content })
        });
        const data = await response.json();
        if (response.ok) alert("File salvato con successo!");
        else alert("Errore: " + data.detail);
    } catch (error) { alert("Errore di connessione al server."); }
}

async function cancelEdit() {
    if (!currentFile || currentFileIsDir) {
        resetEditor();
        return;
    }
    if (!confirm("Vuoi scartare le modifiche non salvate e ricaricare il file originale?")) return;
    const filename = currentFile.split('/').pop();
    await openFile(currentFile, filename);
    alert("Modifiche scartate. Il file è stato ripristinato.");
}

async function createFolder() {
    const name = prompt("Inserisci il nome della nuova cartella:");
    if (!name) return;
    try {
        const response = await fetch('/api/create-item', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: currentPath, name: name, is_dir: true })
        });
        if (response.ok) loadFiles(currentPath);
        else { const data = await response.json(); alert("Errore: " + data.detail); }
    } catch (error) { alert("Errore di connessione."); }
}

async function createFile() {
    const name = prompt("Inserisci il nome del nuovo file (es. note.txt):");
    if (!name) return;
    try {
        const response = await fetch('/api/create-item', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: currentPath, name: name, is_dir: false })
        });
        if (response.ok) loadFiles(currentPath);
        else { const data = await response.json(); alert("Errore: " + data.detail); }
    } catch (error) { alert("Errore di connessione."); }
}

async function deleteItem() {
    if (!currentFile) {
        alert("Seleziona prima un file o una cartella cliccandoci sopra nella lista.");
        return;
    }
    const name = currentFile.split('/').pop();
    if (!confirm(`Sei sicuro di voler eliminare "${name}"?`)) return;
    
    try {
        const response = await fetch('/api/delete-item', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: currentPath, name: name })
        });
        if (response.ok) {
            alert("Elemento eliminato con successo!");
            currentFile = null;
            currentFileIsDir = false;
            loadFiles(currentPath);
        } else { 
            const data = await response.json(); 
            alert("Errore: " + data.detail); 
        }
    } catch (error) { 
        alert("Errore di connessione."); 
    }
}

function editFile() {
    if (currentFile && !currentFileIsDir) {
        const filename = currentFile.split('/').pop();
        openFile(currentFile, filename);
    } else if (currentFileIsDir) {
        alert("Non puoi modificare una cartella. Seleziona un file.");
    } else {
        alert("Seleziona prima un file dalla lista cliccandoci sopra.");
    }
}

async function uploadFile(event) {
    const file = event.target.files[0];
    if (!file) return;
    const formData = new FormData();
    formData.append("file", file);
    formData.append("path", currentPath);
    try {
        const response = await fetch('/api/upload', {
            method: 'POST',
            body: formData
        });
        if (response.ok) {
            alert("File caricato con successo!");
            loadFiles(currentPath);
        } else {
            const data = await response.json();
            alert("Errore durante l'upload: " + (data.detail || "Errore sconosciuto"));
        }
    } catch (error) {
        alert("Errore di connessione durante l'upload.");
    } finally {
        event.target.value = '';
    }
}

function downloadFile() {
    if (!currentFile) {
        alert("Seleziona prima un file dalla lista.");
        return;
    }
    if (currentFileIsDir) {
        alert("Non puoi scaricare una cartella. Seleziona un file.");
        return;
    }
    const relativePath = currentFile.replace(/^\/var\/www\//, '');
    window.location.href = `/api/download?path=${encodeURIComponent(relativePath)}`;
}

async function renameItem() {
    if (!currentFile) {
        alert("Seleziona prima un file o una cartella dalla lista.");
        return;
    }
    const oldName = currentFile.split('/').pop();
    const newName = prompt(`Rinomina "${oldName}" in:`, oldName);
    if (!newName || newName === oldName) return;

    try {
        const response = await fetch('/api/rename', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                path: currentPath, 
                old_name: oldName, 
                new_name: newName 
            })
        });
        if (response.ok) {
            alert("Rinominato con successo!");
            currentFile = null;
            currentFileIsDir = false;
            loadFiles(currentPath);
        } else {
            const data = await response.json();
            alert("Errore: " + data.detail);
        }
    } catch (error) {
        alert("Errore di connessione.");
    }
}

// NUOVA FUNZIONE: Seleziona/Deseleziona tutti
function selectAllItems(event) {
    const isChecked = event.target.checked;
    const rowCheckboxes = document.querySelectorAll('#file-list-body .row-checkbox');
    
    rowCheckboxes.forEach(cb => {
        cb.checked = isChecked;
        const tr = cb.closest('tr');
        if (isChecked) {
            tr.classList.add('bg-blue-500/10');
        } else {
            tr.classList.remove('bg-blue-500/10');
        }
    });
}

function formatSize(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}