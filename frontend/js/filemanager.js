// frontend/js/filemanager.js

const FM_API_BASE = (typeof window !== 'undefined' && window.API_BASE) ? window.API_BASE : '';

let currentPath = "";
let currentFile = null;
let currentFileIsDir = false;
let currentEntries = [];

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
        moreMenu?.classList.add('hidden');
        downloadFile();
    });
    document.getElementById('menu-rename')?.addEventListener('click', () => {
        moreMenu?.classList.add('hidden');
        renameItem();
    });

    // Checkbox "Seleziona Tutto"
    document.getElementById('select-all-checkbox')?.addEventListener('change', selectAllItems);
});

async function loadFiles(path = "") {
    try {
        const cleanPath = String(path || "").replace(/^\/+/, "");
        const response = await fetch(`${FM_API_BASE}/api/files?path=${encodeURIComponent(cleanPath)}`);
        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.detail || "Errore nel caricamento dei file");
        }
        const data = await response.json();
        currentPath = String(data.current_path || "").replace(/^\/+/, "");
        currentEntries = Array.isArray(data.files) ? data.files : [];

        // Reset selezione corrente al cambio cartella
        currentFile = null;
        currentFileIsDir = false;
        resetEditor();

        const selectAllCb = document.getElementById('select-all-checkbox');
        if (selectAllCb) selectAllCb.checked = false;

        renderFileList(currentEntries);
        renderTree(currentPath);
        updatePathDisplay(currentPath);
    } catch (error) {
        console.error(error);
        alert(error.message || "Errore nel caricamento della cartella.");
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
    if (display) {
        display.textContent = path ? `/var/www/${path}` : "/var/www";
    }
}

function getCheckedEntries() {
    const checked = [];
    document.querySelectorAll('#file-list-body tr[data-name]').forEach(tr => {
        const cb = tr.querySelector('.row-checkbox');
        if (cb && cb.checked) {
            checked.push({
                name: tr.dataset.name,
                is_dir: tr.dataset.isDir === 'true',
                relPath: currentPath ? `${currentPath}/${tr.dataset.name}` : tr.dataset.name,
            });
        }
    });
    return checked;
}

function syncSelectAllState() {
    const selectAllCb = document.getElementById('select-all-checkbox');
    const rowCbs = Array.from(document.querySelectorAll('#file-list-body .row-checkbox'));
    if (!selectAllCb) return;
    if (rowCbs.length === 0) {
        selectAllCb.checked = false;
        return;
    }
    selectAllCb.checked = rowCbs.every(cb => cb.checked);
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
            const parts = currentPath.split('/').filter(Boolean);
            parts.pop();
            loadFiles(parts.join('/'));
        };
        tbody.appendChild(trBack);
    }

    files.forEach(file => {
        const tr = document.createElement('tr');
        tr.className = "hover:bg-white/5 cursor-pointer";
        tr.dataset.name = file.name;
        tr.dataset.isDir = String(Boolean(file.is_dir));

        const icon = file.is_dir
            ? '<i class="fa-solid fa-folder text-orange-400"></i>'
            : '<i class="fa-regular fa-file-lines text-slate-400"></i>';
        const size = file.is_dir ? "—" : formatSize(file.size || 0);
        const modified = file.modified ? new Date(file.modified * 1000).toLocaleString() : "—";

        tr.innerHTML = `
            <td class="px-4 py-2"><input type="checkbox" class="accent-blue-500 row-checkbox"></td>
            <td class="px-4 py-2 flex items-center gap-2 text-slate-300">${icon} ${escapeHtml(file.name)}</td>
            <td class="px-4 py-2 text-slate-400">${file.is_dir ? 'Cartella' : 'File'}</td>
            <td class="px-4 py-2 text-slate-400">${size}</td>
            <td class="px-4 py-2 text-slate-400">${escapeHtml(modified)}</td>
        `;

        const checkbox = tr.querySelector('.row-checkbox');
        checkbox?.addEventListener('click', (e) => {
            e.stopPropagation();
            tr.classList.toggle('bg-blue-500/10', checkbox.checked);
            const itemRelPath = currentPath ? `${currentPath}/${file.name}` : file.name;
            if (checkbox.checked) {
                currentFile = itemRelPath;
                currentFileIsDir = Boolean(file.is_dir);
            } else if (currentFile === itemRelPath) {
                const remaining = getCheckedEntries();
                if (remaining.length > 0) {
                    currentFile = remaining[0].relPath;
                    currentFileIsDir = remaining[0].is_dir;
                } else {
                    currentFile = null;
                    currentFileIsDir = false;
                }
            }
            syncSelectAllState();
        });

        tr.onclick = (e) => {
            if (e.target.type === 'checkbox') return;

            document.querySelectorAll('#file-list-body tr[data-name]').forEach(r => {
                r.classList.remove('bg-blue-500/10');
            });
            tr.classList.add('bg-blue-500/10');

            const itemRelPath = currentPath ? `${currentPath}/${file.name}` : file.name;
            currentFile = itemRelPath;
            currentFileIsDir = Boolean(file.is_dir);

            if (file.is_dir) {
                loadFiles(itemRelPath);
            } else {
                openFile(itemRelPath, file.name);
            }
        };

        tbody.appendChild(tr);
    });
}

function renderTree(path) {
    const treeDiv = document.getElementById('file-tree');
    if (!treeDiv) return;

    const segments = path ? path.split('/').filter(Boolean) : [];
    let crumbsHtml = `
        <div class="flex items-center gap-2 px-2 py-1.5 text-slate-400 hover:bg-white/5 rounded cursor-pointer" onclick="loadFiles('')">
            <i class="fa-solid fa-folder text-orange-400"></i> /var/www
        </div>
    `;

    let acc = "";
    segments.forEach((seg, idx) => {
        acc = acc ? `${acc}/${seg}` : seg;
        const targetAcc = acc;
        const isLast = idx === segments.length - 1;
        crumbsHtml += `
            <div class="flex items-center gap-2 px-2 py-1.5 rounded cursor-pointer ${isLast ? 'bg-blue-500/15 text-blue-400' : 'text-slate-400 hover:bg-white/5'}" style="margin-left: ${(idx + 1) * 12}px" onclick="loadFiles('${escapeAttr(targetAcc)}')">
                <i class="fa-solid fa-folder text-orange-400"></i> ${escapeHtml(seg)}
            </div>
        `;
    });

    treeDiv.innerHTML = crumbsHtml;
}

async function openFile(path, filename) {
    try {
        const response = await fetch(`${FM_API_BASE}/api/file-content?path=${encodeURIComponent(path)}`);
        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.detail || "Errore nel caricamento del file.");
        }
        const data = await response.json();
        const filenameEl = document.getElementById('editor-filename');
        const textareaEl = document.getElementById('editor-textarea');
        if (filenameEl) filenameEl.textContent = filename;
        if (textareaEl) textareaEl.value = data.content ?? "";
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
    const content = document.getElementById('editor-textarea')?.value ?? "";
    try {
        const response = await fetch(`${FM_API_BASE}/api/save-file`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: currentFile, content: content })
        });
        const data = await response.json().catch(() => ({}));
        if (response.ok) {
            alert("File salvato con successo!");
            loadFiles(currentPath);
        } else {
            alert("Errore: " + (data.detail || "Impossibile salvare il file."));
        }
    } catch (error) {
        alert("Errore di connessione al server.");
    }
}

async function cancelEdit() {
    if (!currentFile || currentFileIsDir) {
        resetEditor();
        return;
    }
    if (!confirm("Vuoi scartare le modifiche non salvate e ricaricare il file originale?")) return;
    const filename = currentFile.split('/').pop();
    await openFile(currentFile, filename);
}

async function createFolder() {
    const name = prompt("Inserisci il nome della nuova cartella:");
    if (!name || !name.trim()) return;
    try {
        const response = await fetch(`${FM_API_BASE}/api/create-item`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: currentPath, name: name.trim(), is_dir: true })
        });
        const data = await response.json().catch(() => ({}));
        if (response.ok) {
            loadFiles(currentPath);
        } else {
            alert("Errore: " + (data.detail || "Impossibile creare la cartella."));
        }
    } catch (error) {
        alert("Errore di connessione.");
    }
}

async function createFile() {
    const name = prompt("Inserisci il nome del nuovo file (es. note.txt):");
    if (!name || !name.trim()) return;
    try {
        const response = await fetch(`${FM_API_BASE}/api/create-item`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: currentPath, name: name.trim(), is_dir: false })
        });
        const data = await response.json().catch(() => ({}));
        if (response.ok) {
            loadFiles(currentPath);
        } else {
            alert("Errore: " + (data.detail || "Impossibile creare il file."));
        }
    } catch (error) {
        alert("Errore di connessione.");
    }
}

async function deleteItem() {
    const checkedItems = getCheckedEntries();
    const targets = checkedItems.length > 0
        ? checkedItems
        : (currentFile ? [{
            name: currentFile.split('/').pop(),
            is_dir: currentFileIsDir,
            relPath: currentFile,
        }] : []);

    if (targets.length === 0) {
        alert("Seleziona prima un file o una cartella cliccandoci sopra o spuntando la casella.");
        return;
    }

    const label = targets.length === 1
        ? `"${targets[0].name}"`
        : `${targets.length} elementi selezionati`;

    if (!confirm(`Sei sicuro di voler eliminare ${label}?`)) return;

    try {
        for (const item of targets) {
            const response = await fetch(`${FM_API_BASE}/api/delete-item`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ path: currentPath, name: item.name })
            });
            if (!response.ok) {
                const data = await response.json().catch(() => ({}));
                throw new Error(data.detail || `Errore eliminando ${item.name}`);
            }
        }

        alert("Eliminazione completata!");
        currentFile = null;
        currentFileIsDir = false;
        resetEditor();
        loadFiles(currentPath);
    } catch (error) {
        alert(error.message || "Errore di connessione.");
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
    const file = event.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append("file", file);
    formData.append("path", currentPath);
    try {
        const response = await fetch(`${FM_API_BASE}/api/upload`, {
            method: 'POST',
            body: formData
        });
        const data = await response.json().catch(() => ({}));
        if (response.ok) {
            alert("File caricato con successo!");
            loadFiles(currentPath);
        } else {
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
    const relativePath = String(currentFile).replace(/^\/+/, "").replace(/^var\/www\/?/, "");
    window.location.href = `${FM_API_BASE}/api/download?path=${encodeURIComponent(relativePath)}`;
}

async function renameItem() {
    if (!currentFile) {
        alert("Seleziona prima un file o una cartella dalla lista.");
        return;
    }
    const oldName = currentFile.split('/').pop();
    const newName = prompt(`Rinomina "${oldName}" in:`, oldName);
    if (!newName || !newName.trim() || newName.trim() === oldName) return;

    try {
        const response = await fetch(`${FM_API_BASE}/api/rename`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                path: currentPath,
                old_name: oldName,
                new_name: newName.trim()
            })
        });
        const data = await response.json().catch(() => ({}));
        if (response.ok) {
            alert("Rinominato con successo!");
            currentFile = null;
            currentFileIsDir = false;
            resetEditor();
            loadFiles(currentPath);
        } else {
            alert("Errore: " + (data.detail || "Impossibile rinominare l'elemento."));
        }
    } catch (error) {
        alert("Errore di connessione.");
    }
}

function selectAllItems(event) {
    const isChecked = Boolean(event.target.checked);
    const rows = Array.from(document.querySelectorAll('#file-list-body tr[data-name]'));

    rows.forEach(tr => {
        const cb = tr.querySelector('.row-checkbox');
        if (cb) cb.checked = isChecked;
        tr.classList.toggle('bg-blue-500/10', isChecked);
    });

    if (isChecked && rows.length > 0) {
        const first = rows[0];
        currentFile = currentPath ? `${currentPath}/${first.dataset.name}` : first.dataset.name;
        currentFileIsDir = first.dataset.isDir === 'true';
    } else if (!isChecked) {
        currentFile = null;
        currentFileIsDir = false;
    }
}

function formatSize(bytes) {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function escapeHtml(str) {
    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function escapeAttr(str) {
    return String(str ?? "")
        .replace(/\\/g, "\\\\")
        .replace(/'/g, "\\'");
}