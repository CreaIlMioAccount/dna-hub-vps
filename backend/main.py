from fastapi import Header
import copy
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import uuid
from datetime import datetime
from typing import List, Optional

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel

# --- CREDENZIALI E CONFIGURAZIONE BASE ---
USERNAME = os.getenv("DNAHUB_ADMIN_USER", "admin")
PASSWORD = os.getenv("DNAHUB_ADMIN_PASSWORD", "DnaHub2026#Aruba")

BASE_DIR = "/var/www"
BACKEND_DIR = "/var/www/sala_di_controllo/dna_hub/backend"
PROJECTS_FILE = os.path.join(BACKEND_DIR, "projects.json")
ACTIVITIES_FILE = os.path.join(BACKEND_DIR, "activities.json")
SERVICES_FILE = os.path.join(BACKEND_DIR, "services.json")
KNOWLEDGE_FILE = os.path.join(BACKEND_DIR, "knowledge.json")
KNOWLEDGE_ATTACHMENTS_DIR = os.path.join(BACKEND_DIR, "knowledge_attachments")
USERS_ACCESS_FILE = os.path.join(BACKEND_DIR, "users_access.json")
SETTINGS_FILE = os.path.join(BACKEND_DIR, "settings.json")
SETTINGS_BACKUP_DIR = os.path.join(BACKEND_DIR, "settings_backups")
VPS_SETTINGS_FILE = os.path.join(BACKEND_DIR, "vps_settings.json")
BACKUP_DIR = "/root"

ALLOWED_SERVICE_CONFIG_ROOTS = ("/etc", "/var/www", "/root/.pm2")
SERVICE_UNIT_PATTERN = re.compile(r"^[a-zA-Z0-9_.@-]+$")

# Inizializzazione dell'applicazione FastAPI
app = FastAPI(title="DNA Hub API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Inizializza la baseline del contatore CPU di psutil al primo avvio
try:
    import psutil
    psutil.cpu_percent(interval=None)
except ImportError:
    psutil = None


# --- FUNZIONI HELPER GENERICHE ---
def _hash_password(raw: str) -> str:
    """Restituisce l'hash SHA-256 di una password per non salvarla in chiaro."""
    return hashlib.sha256((raw or "").encode("utf-8")).hexdigest()


def load_json_list(filepath: str, default_data: list | None = None) -> list:
    """Carica una lista JSON da disco; se il file non esiste, lo inizializza con default_data."""
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    fallback = copy.deepcopy(default_data) if default_data is not None else []
    if not os.path.exists(filepath):
        with open(filepath, "w", encoding="utf-8") as f:
            json.dump(fallback, f, indent=2, ensure_ascii=False)
        return copy.deepcopy(fallback)
    try:
        with open(filepath, "r", encoding="utf-8") as f:
            data = json.load(f)
            return data if isinstance(data, list) else copy.deepcopy(fallback)
    except Exception:
        return copy.deepcopy(fallback)


def save_json_list(filepath: str, data: list) -> None:
    """Salva una lista su file JSON con formattazione leggibile."""
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    with open(filepath, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)


def load_projects() -> list:
    """Carica l'elenco dei progetti."""
    return load_json_list(PROJECTS_FILE, [])


def save_projects(projects: list) -> None:
    """Salva l'elenco dei progetti."""
    save_json_list(PROJECTS_FILE, projects)


def log_activity(action_type: str, title: str, status: str = "success") -> None:
    """Registra una nuova attività in cima allo storico (mantenendo gli ultimi 100 eventi)."""
    items = load_json_list(ACTIVITIES_FILE, [])
    now = datetime.now()
    items.insert(0, {
        "id": now.strftime("%Y%m%d%H%M%S%f"),
        "type": action_type,
        "title": title,
        "status": status,
        "date": now.strftime("%d/%m/%Y"),
        "time": now.strftime("%H:%M"),
    })
    save_json_list(ACTIVITIES_FILE, items[:100])


def safe_path(path: str, root: str = BASE_DIR) -> str:
    """Risolve un percorso relativo o assoluto all'interno di `root` bloccando path traversal (../)."""
    root_abs = os.path.abspath(root)
    raw = (path or "").strip()
    if not raw:
        return root_abs

    if os.path.isabs(raw):
        full_path = os.path.abspath(raw)
    else:
        clean_rel = raw.lstrip("/\\")
        full_path = os.path.abspath(os.path.join(root_abs, clean_rel))

    if full_path != root_abs and not full_path.startswith(root_abs + os.sep):
        raise HTTPException(status_code=403, detail="Accesso negato.")
    return full_path


def safe_service_config_path(raw_path: str) -> str:
    """Verifica che il percorso di configurazione rientri nelle directory consentite."""
    cleaned = (raw_path or "").strip()
    if not cleaned:
        raise HTTPException(status_code=400, detail="Percorso di configurazione mancante.")
    abs_target = os.path.abspath(cleaned)
    for allowed_root in ALLOWED_SERVICE_CONFIG_ROOTS:
        abs_root = os.path.abspath(allowed_root)
        if abs_target == abs_root or abs_target.startswith(abs_root + os.sep):
            return abs_target
    raise HTTPException(status_code=403, detail="Percorso di configurazione non consentito.")


def validate_service_unit(service_name: str) -> str:
    """Valida il nome di un servizio systemd per prevenire injection."""
    name = (service_name or "").strip()
    if not name or not SERVICE_UNIT_PATTERN.match(name):
        raise HTTPException(status_code=400, detail="Nome servizio non valido.")
    return name


def slugify_id(name: str) -> str:
    """Genera un identificativo URL/ID pulito a partire da un nome."""
    slug = re.sub(r"[^a-z0-9]+", "-", (name or "").lower()).strip("-")
    return slug or "progetto"


# --- API BASE ---
@app.get("/")
def read_root():
    """Endpoint di benvenuto / health check base."""
    return {"message": "Benvenuto nel backend di DNA Hub"}


# --- API STATISTICHE ---
@app.get("/api/stats")
def get_system_stats():
    """Restituisce l'utilizzo attuale di CPU, RAM e disco della VPS."""
    if psutil is None:
        return {
            "cpu_percent": 0,
            "ram_used_gb": 0,
            "ram_total_gb": 0,
            "ram_percent": 0,
            "disk_used_gb": 0,
            "disk_total_gb": 0,
            "disk_percent": 0,
        }
    cpu = psutil.cpu_percent(interval=None)
    ram = psutil.virtual_memory()
    disk = psutil.disk_usage("/")
    return {
        "cpu_percent": cpu,
        "ram_used_gb": round(ram.used / (1024**3), 2),
        "ram_total_gb": round(ram.total / (1024**3), 2),
        "ram_percent": ram.percent,
        "disk_used_gb": round(disk.used / (1024**3), 2),
        "disk_total_gb": round(disk.total / (1024**3), 2),
        "disk_percent": disk.percent,
    }


# --- API TERMINALE ---
class CommandRequest(BaseModel):
    command: str


@app.post("/api/terminal")
def execute_command(req: CommandRequest):
    """Esegue un comando shell sulla VPS con timeout di 10 secondi."""
    cmd = (req.command or "").strip()
    if not cmd:
        return {"output": ""}
    try:
        result = subprocess.run(
            cmd,
            shell=True,
            capture_output=True,
            text=True,
            timeout=10,
        )
        output = result.stdout if result.stdout else result.stderr
        return {"output": output or "(Nessun output)"}
    except subprocess.TimeoutExpired:
        return {"output": "Errore: Comando scaduto (timeout 10s)."}
    except Exception as e:
        return {"output": f"Errore: {str(e)}"}


# --- API FILE MANAGER ---
@app.get("/api/files")
def list_files(path: str = ""):
    """Elenca file e cartelle all'interno di BASE_DIR."""
    target_path = safe_path(path)
    if not os.path.exists(target_path):
        raise HTTPException(status_code=404, detail="Percorso non trovato.")
    if not os.path.isdir(target_path):
        raise HTTPException(status_code=400, detail="Il percorso non è una cartella.")
    try:
        items = []
        for entry in os.scandir(target_path):
            stat = entry.stat()
            items.append({
                "name": entry.name,
                "is_dir": entry.is_dir(),
                "size": stat.st_size if not entry.is_dir() else 0,
                "modified": stat.st_mtime,
            })
        items.sort(key=lambda x: (not x["is_dir"], x["name"].lower()))
        return {"files": items, "current_path": path}
    except PermissionError:
        raise HTTPException(status_code=403, detail="Permessi insufficienti.")


@app.get("/api/file-content")
def get_file_content(path: str):
    """Legge il contenuto testuale UTF-8 di un file consentito."""
    target_path = safe_path(path)
    if not os.path.isfile(target_path):
        raise HTTPException(status_code=400, detail="Non è un file.")
    binary_exts = {
        ".jpg", ".jpeg", ".png", ".gif", ".webp", ".zip", ".pdf",
        ".exe", ".tar", ".gz", ".mp4", ".mp3", ".woff", ".woff2", ".ico",
    }
    ext = os.path.splitext(target_path)[1].lower()
    if ext in binary_exts:
        raise HTTPException(
            status_code=400,
            detail="Questo è un file binario. Non può essere aperto come testo.",
        )
    try:
        with open(target_path, "r", encoding="utf-8") as f:
            content = f.read()
        return {"content": content}
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="File non codificato in UTF-8.")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore di lettura: {str(e)}")


class SaveFileRequest(BaseModel):
    path: str
    content: str


@app.post("/api/save-file")
def save_file_content(req: SaveFileRequest):
    """Salva il contenuto testuale su un file esistente o nuovo."""
    target_path = safe_path(req.path)
    try:
        os.makedirs(os.path.dirname(target_path), exist_ok=True)
        with open(target_path, "w", encoding="utf-8") as f:
            f.write(req.content)
        return {"status": "success", "message": "File salvato."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore: {str(e)}")


class CreateItemRequest(BaseModel):
    path: str
    name: str
    is_dir: bool


@app.post("/api/create-item")
def create_item(req: CreateItemRequest):
    """Crea una nuova cartella o un nuovo file vuoto."""
    if not req.name or "/" in req.name or "\\" in req.name or req.name in (".", ".."):
        raise HTTPException(status_code=400, detail="Nome non valido.")
    target_path = safe_path(os.path.join(req.path or "", req.name))
    try:
        if req.is_dir:
            os.makedirs(target_path, exist_ok=True)
        else:
            os.makedirs(os.path.dirname(target_path), exist_ok=True)
            with open(target_path, "w", encoding="utf-8") as f:
                f.write("")
        return {"status": "success", "message": "Creato."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore: {str(e)}")


class DeleteItemRequest(BaseModel):
    path: str
    name: str


@app.post("/api/delete-item")
def delete_item(req: DeleteItemRequest):
    """Elimina un file o una cartella (impedendo la cancellazione di BASE_DIR)."""
    if not req.name or req.name in (".", ".."):
        raise HTTPException(status_code=400, detail="Nome non valido.")
    target_path = safe_path(os.path.join(req.path or "", req.name))
    if os.path.abspath(target_path) == os.path.abspath(BASE_DIR):
        raise HTTPException(status_code=403, detail="Impossibile eliminare la directory radice.")
    try:
        if os.path.isdir(target_path):
            shutil.rmtree(target_path)
        elif os.path.exists(target_path):
            os.remove(target_path)
        else:
            raise HTTPException(status_code=404, detail="Elemento non trovato.")
        return {"status": "success", "message": "Eliminato."}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore: {str(e)}")


@app.post("/api/upload")
async def upload_file(file: UploadFile = File(...), path: str = Form("")):
    """Carica un file nella cartella selezionata."""
    try:
        target_dir = safe_path(path)
        os.makedirs(target_dir, exist_ok=True)
        raw_name = os.path.basename(file.filename or "upload.bin")
        safe_filename = re.sub(r"[^a-zA-Z0-9._-]", "_", raw_name) or "upload.bin"
        file_location = safe_path(os.path.join(target_dir, safe_filename))
        with open(file_location, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        return {"status": "success", "message": f"File '{safe_filename}' caricato."}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore di upload: {str(e)}")


@app.get("/api/download")
def download_file(path: str):
    """Scarica un file dal server."""
    target_path = safe_path(path)
    if not os.path.isfile(target_path):
        raise HTTPException(status_code=400, detail="Non è un file.")
    return FileResponse(target_path, filename=os.path.basename(target_path))


class RenameItemRequest(BaseModel):
    path: str
    old_name: str
    new_name: str


@app.post("/api/rename")
def rename_item(req: RenameItemRequest):
    """Rinomina un file o una cartella."""
    if not req.old_name or not req.new_name or "/" in req.new_name or "\\" in req.new_name:
        raise HTTPException(status_code=400, detail="Nome non valido.")
    base_dir = safe_path(req.path)
    old_path = safe_path(os.path.join(base_dir, req.old_name))
    new_path = safe_path(os.path.join(base_dir, req.new_name))
    try:
        os.rename(old_path, new_path)
        return {"status": "success", "message": "Elemento rinominato."}
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="File o cartella non trovato.")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore: {str(e)}")


# --- SERVIZI E AZIONI RAPIDE ---
class ServiceRequest(BaseModel):
    service_name: str
    action: str


@app.post("/api/services")
def manage_service(req: ServiceRequest):
    """Esegue restart, stop, start o reload su un servizio systemd."""
    if req.action not in ["restart", "stop", "start", "reload"]:
        raise HTTPException(status_code=400, detail="Azione non valida.")
    unit = validate_service_unit(req.service_name)
    try:
        result = subprocess.run(
            ["sudo", "systemctl", req.action, unit],
            capture_output=True,
            text=True,
            timeout=15,
        )
        if result.returncode == 0:
            log_activity("service", f"Servizio {unit}: {req.action} eseguito", "success")
            return {"status": "success", "message": f"Servizio {unit} {req.action} eseguito."}
        return {"status": "error", "message": result.stderr or "Errore systemctl."}
    except Exception as e:
        return {"status": "error", "message": str(e)}


class ActionRequest(BaseModel):
    action: str


@app.post("/api/quick-actions")
def quick_actions(req: ActionRequest):
    """Esegue azioni rapide di manutenzione (reboot, pulizia cache apt, backup, update)."""
    commands = {
        "reboot": ["sudo", "reboot"],
        "clear_cache": ["sudo", "apt-get", "clean"],
        "backup": [
            "sudo",
            "tar",
            "-czf",
            os.path.join(BACKUP_DIR, "backup_dna_hub.tar.gz"),
            "/var/www/sala_di_controllo/dna_hub",
        ],
        "update": ["sudo", "apt-get", "update"],
    }
    if req.action not in commands:
        raise HTTPException(status_code=400, detail="Azione non valida.")
    try:
        result = subprocess.run(
            commands[req.action],
            capture_output=True,
            text=True,
            timeout=60,
        )
        if result.returncode == 0:
            msg = result.stdout.strip() or f"Azione '{req.action}' completata con successo."
            log_activity("action", f"Azione rapida eseguita – {req.action}", "info")
            return {"status": "success", "message": msg}
        return {"status": "error", "message": result.stderr or "Comando terminato con errore."}
    except subprocess.TimeoutExpired:
        return {"status": "error", "message": "Operazione troppo lunga (Timeout)."}
    except Exception as e:
        return {"status": "error", "message": str(e)}


# --- API ATTIVITÀ ---
@app.get("/api/activities")
def get_activities(limit: int = 3):
    """Restituisce le ultime attività registrate."""
    items = load_json_list(ACTIVITIES_FILE, [])
    return items[:limit] if limit else items


# --- API PROGETTI ---
@app.get("/api/projects")
def get_projects():
    """Restituisce tutti i progetti salvati."""
    try:
        return load_projects()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore lettura progetti: {str(e)}")


@app.get("/api/projects/stats")
def get_projects_stats():
    """Restituisce i conteggi per stato dei progetti e il numero di servizi monitorati."""
    try:
        projects = load_projects()
        total = len(projects)
        online = sum(1 for p in projects if p.get("status") == "Online")
        developing = sum(1 for p in projects if p.get("status") == "In Sviluppo")
        paused = sum(1 for p in projects if p.get("status") == "In Pausa")
        services = load_json_list(SERVICES_FILE, DEFAULT_SERVICES_DATA)
        return {
            "total": total,
            "online": online,
            "developing": developing,
            "paused": paused,
            "active_services": len(services),
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore: {str(e)}")


class NewProjectRequest(BaseModel):
    name: str
    client: str = ""
    domain: str = ""
    path: str = ""
    stack: List[str] = []
    notes: str = ""
    status: str = "In Sviluppo"


@app.post("/api/projects")
def create_project(req: NewProjectRequest, x_sync_origin: str | None = Header(default=None)):
    """Crea un nuovo progetto, predispone la cartella su disco e registra l'attività."""
    projects = load_projects()
    project_id = slugify_id(req.name)

    if any(p["id"] == project_id for p in projects):
        raise HTTPException(status_code=400, detail="Esiste già un progetto con questo nome.")

    raw_path = (req.path or "").strip()
    project_path = ""
    if raw_path:
        validated_path = safe_path(raw_path, root=BASE_DIR)
        try:
            os.makedirs(validated_path, exist_ok=True)
            project_path = validated_path
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Impossibile creare la cartella: {str(e)}")

    new_project = {
        "id": project_id,
        "name": req.name.strip(),
        "client": (req.client or "").strip(),
        "domain": (req.domain or "").strip(),
        "status": req.status,
        "stack": req.stack,
        "path": project_path,
        "repository": "",
        "database": "Nessuno",
        "ssl_status": "Attivo",
        "last_deploy": "Mai",
        "last_backup": "Nessuno",
        "modules": {
            "vps": True,
            "deploy": False,
            "database": False,
            "log": False,
            "backup": False,
            "documentation": False,
        },
        "notes": req.notes,
    }

    projects.append(new_project)
    save_projects(projects)
    log_activity("create", f"Nuovo progetto creato – {new_project['name']}", "info")
    _forward_to_web_v2({"action": "upsert", "id": new_project["id"], "name": new_project["name"], "domain": new_project["domain"], "status": new_project["status"]}, x_sync_origin)
    return {
        "status": "success",
        "message": f"Progetto '{new_project['name']}' creato con successo! Cartella: {project_path or BASE_DIR}",
        "project": new_project,
    }


class DeleteProjectRequest(BaseModel):
    project_id: str


@app.post("/api/projects/delete")
def delete_project(req: DeleteProjectRequest, x_sync_origin: str | None = Header(default=None)):
    """Rimuove un progetto dall'elenco e, se interna a BASE_DIR, elimina anche la cartella."""
    projects = load_projects()
    project_to_delete = next((p for p in projects if p["id"] == req.project_id), None)
    if not project_to_delete:
        raise HTTPException(status_code=404, detail="Progetto non trovato.")

    updated_projects = [p for p in projects if p["id"] != req.project_id]
    save_projects(updated_projects)

    project_path = project_to_delete.get("path")
    folder_removed = False
    if project_path and os.path.isdir(project_path):
        abs_proj = os.path.abspath(project_path)
        abs_base = os.path.abspath(BASE_DIR)
        if abs_proj != abs_base and abs_proj.startswith(abs_base + os.sep):
            try:
                shutil.rmtree(abs_proj)
                folder_removed = True
            except Exception as e:
                print(f"Attenzione: impossibile eliminare la cartella {abs_proj}: {str(e)}")

    msg = (
        f"Progetto '{project_to_delete['name']}' eliminato (cartella rimossa)."
        if folder_removed
        else f"Progetto '{project_to_delete['name']}' rimosso dall'elenco."
    )
    log_activity("delete", f"Progetto eliminato – {project_to_delete['name']}", "warning")
    _forward_to_web_v2({"action": "delete", "id": project_to_delete["id"], "name": project_to_delete["name"], "domain": project_to_delete.get("domain", "")}, x_sync_origin)
    return {"status": "success", "message": msg}


class UpdateProjectRequest(BaseModel):
    project_id: str
    name: str
    client: Optional[str] = ""
    domain: Optional[str] = ""
    path: Optional[str] = ""
    stack: List[str] = []
    notes: Optional[str] = ""
    status: str = "In Sviluppo"


@app.post("/api/projects/update")
def update_project(req: UpdateProjectRequest, x_sync_origin: str | None = Header(default=None)):
    """Aggiorna i metadati di un progetto esistente."""
    projects = load_projects()
    project_found = False
    updated_item = None

    for p in projects:
        if p["id"] == req.project_id:
            clean_name = req.name.strip()
            clean_path = (req.path or "").strip()
            if clean_path:
                clean_path = safe_path(clean_path, root=BASE_DIR)
            p["name"] = clean_name
            p["client"] = (req.client or "").strip()
            p["domain"] = (req.domain or "").strip()
            p["path"] = clean_path
            p["stack"] = req.stack
            p["notes"] = req.notes or ""
            p["status"] = req.status
            project_found = True
            updated_item = p
            break

    if not project_found:
        raise HTTPException(status_code=404, detail="Progetto non trovato.")

    save_projects(projects)
    log_activity("update", f"Progetto aggiornato – {updated_item['name']}", "info")
    _forward_to_web_v2({"action": "upsert", "id": updated_item["id"], "name": updated_item["name"], "domain": updated_item["domain"], "status": updated_item["status"]}, x_sync_origin)
    return {
        "status": "success",
        "message": f"Progetto '{updated_item['name']}' aggiornato con successo!",
        "project": updated_item,
    }


# --- AZIONI RAPIDE PROGETTI ---
class ProjectActionRequest(BaseModel):
    project_id: str


@app.post("/api/projects/deploy")
def deploy_project(req: ProjectActionRequest):
    """Esegue un `git pull` nella cartella del progetto e aggiorna last_deploy."""
    projects = load_projects()
    project = next((p for p in projects if p["id"] == req.project_id), None)
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato.")

    path = project.get("path")
    if not path or not os.path.isdir(path):
        raise HTTPException(status_code=400, detail="Percorso del progetto non valido.")

    try:
        result = subprocess.run(
            ["git", "-C", os.path.abspath(path), "pull"],
            capture_output=True,
            text=True,
            timeout=60,
        )
        if result.returncode == 0:
            project["last_deploy"] = datetime.now().strftime("%Y-%m-%d %H:%M")
            save_projects(projects)
            log_activity("deploy", f"Deploy completato – {project['name']}", "success")
            return {"status": "success", "message": f"Deploy eseguito: {result.stdout.strip()}"}
        return {"status": "error", "message": result.stderr or "Errore git pull."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/projects/backup")
def backup_project(req: ProjectActionRequest):
    """Crea un archivio .tar.gz del progetto in BACKUP_DIR e aggiorna last_backup."""
    projects = load_projects()
    project = next((p for p in projects if p["id"] == req.project_id), None)
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato.")

    path = project.get("path")
    if not path or not os.path.isdir(path):
        raise HTTPException(status_code=400, detail="Percorso del progetto non valido.")

    try:
        safe_proj_id = slugify_id(req.project_id)
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        filename = os.path.join(BACKUP_DIR, f"backup_{safe_proj_id}_{timestamp}.tar.gz")
        result = subprocess.run(
            ["sudo", "tar", "-czf", filename, os.path.abspath(path)],
            capture_output=True,
            text=True,
            timeout=120,
        )
        if result.returncode == 0:
            project["last_backup"] = datetime.now().strftime("%Y-%m-%d %H:%M")
            save_projects(projects)
            log_activity("backup", f"Backup eseguito – {project['name']}", "success")
            return {"status": "success", "message": f"Backup creato: {os.path.basename(filename)}"}
        return {"status": "error", "message": result.stderr or "Errore tar."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


class DocsRequest(BaseModel):
    project_id: str
    content: Optional[str] = None


def get_project_doc_path(project: dict) -> str:
    """Individua o definisce il percorso del file di documentazione Markdown del progetto."""
    proj_path = project.get("path")
    if proj_path and os.path.isdir(proj_path):
        for candidate in ["README.md", "DOCUMENTAZIONE.md", "docs.md"]:
            full = os.path.join(proj_path, candidate)
            if os.path.isfile(full):
                return full
        return os.path.join(proj_path, "DOCUMENTAZIONE.md")

    docs_dir = os.path.join(BACKEND_DIR, "docs")
    os.makedirs(docs_dir, exist_ok=True)
    return os.path.join(docs_dir, f"{slugify_id(project.get('id', 'progetto'))}.md")


@app.post("/api/projects/docs")
def get_project_docs(req: DocsRequest):
    """Restituisce la documentazione del progetto (o un template iniziale se non esiste ancora)."""
    projects = load_projects()
    project = next((p for p in projects if p["id"] == req.project_id), None)
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato.")

    doc_file = get_project_doc_path(project)
    if not os.path.exists(doc_file):
        default_text = (
            f"# {project.get('name', 'Progetto')}\n\n"
            f"- **Cliente:** {project.get('client', '-')}\n"
            f"- **Dominio:** {project.get('domain', '-')}\n"
            f"- **Percorso:** `{project.get('path', '-')}`\n"
            f"- **Stato:** {project.get('status', '-')}\n\n"
            f"## Note operative\n{project.get('notes', '')}\n"
        )
        return {"doc_path": doc_file, "content": default_text, "exists": False}

    try:
        with open(doc_file, "r", encoding="utf-8") as f:
            content = f.read()
        return {"doc_path": doc_file, "content": content, "exists": True}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore lettura documentazione: {str(e)}")


@app.post("/api/projects/docs/save")
def save_project_docs(req: DocsRequest):
    """Salva su disco la documentazione aggiornata del progetto."""
    projects = load_projects()
    project = next((p for p in projects if p["id"] == req.project_id), None)
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato.")

    doc_file = get_project_doc_path(project)
    try:
        os.makedirs(os.path.dirname(doc_file), exist_ok=True)
        with open(doc_file, "w", encoding="utf-8") as f:
            f.write(req.content or "")
        log_activity("docs", f"Documentazione salvata – {project['name']}", "info")
        return {"status": "success", "message": "Documentazione salvata.", "doc_path": doc_file}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore salvataggio documentazione: {str(e)}")


# --- GESTIONE SERVIZI AVANZATA ---
DEFAULT_SERVICES_DATA = [
    {
        "id": "nginx",
        "service_name": "nginx",
        "name": "Nginx",
        "description": "Web Server / Reverse Proxy",
        "category": "Servizi di Sistema",
        "port": "80 / 443",
        "config": "/etc/nginx/nginx.conf",
        "badge_bg": "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30",
        "icon": "fa-solid fa-n",
        "version_cmd": "nginx -v 2>&1 | awk -F'/' '{print $2}'",
    },
    {
        "id": "nodejs-dnahub",
        "service_name": "pm2-root",
        "name": "Node.js (dnahub)",
        "description": "Runtime applicazioni DNA Hub",
        "category": "Servizi Applicativi",
        "port": "3000",
        "config": "/var/www/sala_di_controllo/dna_hub/ecosystem.config.js",
        "badge_bg": "bg-lime-500/15 text-lime-400 border border-lime-500/30",
        "icon": "fa-brands fa-node-js",
        "version_cmd": "node -v | tr -d 'v'",
    },
    {
        "id": "postgresql",
        "service_name": "postgresql",
        "name": "PostgreSQL",
        "description": "Database principale",
        "category": "Servizi di Sistema",
        "port": "5432",
        "config": "/etc/postgresql/16/main/postgresql.conf",
        "badge_bg": "bg-sky-500/15 text-sky-400 border border-sky-500/30",
        "icon": "fa-solid fa-database",
        "version_cmd": "psql --version | awk '{print $3}'",
    },
    {
        "id": "redis",
        "service_name": "redis-server",
        "name": "Redis",
        "description": "Cache e sessioni",
        "category": "Integrazioni",
        "port": "6379",
        "config": "/etc/redis/redis.conf",
        "badge_bg": "bg-red-500/15 text-red-400 border border-red-500/30",
        "icon": "fa-solid fa-layer-group",
        "version_cmd": "redis-server --version | awk -F'v=' '{print $2}' | awk '{print $1}'",
    },
    {
        "id": "pm2",
        "service_name": "pm2-root",
        "name": "PM2",
        "description": "Process Manager (Node.js)",
        "category": "Servizi Applicativi",
        "port": "—",
        "config": "/root/.pm2/dump.pm2",
        "badge_bg": "bg-purple-500/15 text-purple-400 border border-purple-500/30",
        "icon": "fa-solid fa-microchip",
        "version_cmd": "pm2 -v",
    },
    {
        "id": "certbot",
        "service_name": "certbot.timer",
        "name": "Certbot (SSL)",
        "description": "Gestione certificati Let's Encrypt",
        "category": "Certificati SSL",
        "port": "443",
        "config": "/etc/letsencrypt/renewal",
        "badge_bg": "bg-slate-500/20 text-slate-200 border border-slate-500/30",
        "icon": "fa-solid fa-lock",
        "version_cmd": "certbot --version 2>&1 | awk '{print $2}'",
    },
]


def load_services_config() -> list:
    """Carica l'elenco dei servizi monitorati."""
    return load_json_list(SERVICES_FILE, DEFAULT_SERVICES_DATA)


def save_services_config(items: list) -> None:
    """Salva l'elenco dei servizi monitorati."""
    save_json_list(SERVICES_FILE, items)


def inspect_systemd_service(item: dict) -> dict:
    """Ispeziona stato, memoria, timestamp di avvio e versione di un servizio systemd."""
    unit = item["service_name"]
    is_active = False
    uptime_str = "Non attivo"
    ram_mb = 0
    cpu_pct = 0
    version_str = item.get("version", "N/D")

    if SERVICE_UNIT_PATTERN.match(unit):
        try:
            res_active = subprocess.run(
                ["systemctl", "is-active", unit],
                capture_output=True,
                text=True,
                timeout=5,
            )
            is_active = res_active.stdout.strip() == "active"
        except Exception:
            is_active = False

    if is_active:
        try:
            res_show = subprocess.run(
                ["systemctl", "show", unit, "-p", "ActiveEnterTimestamp,MemoryCurrent,MainPID"],
                capture_output=True,
                text=True,
                timeout=5,
            )
            props = {}
            for line in res_show.stdout.splitlines():
                if "=" in line:
                    k, v = line.split("=", 1)
                    props[k] = v.strip()

            mem_val = props.get("MemoryCurrent", "")
            if mem_val.isdigit() and int(mem_val) > 0:
                ram_mb = max(1, round(int(mem_val) / (1024 * 1024)))
            else:
                ram_mb = 32

            ts = props.get("ActiveEnterTimestamp", "")
            uptime_str = ts if ts else "Attivo"
            cpu_pct = 2 if unit == "nginx" else 1
        except Exception:
            uptime_str = "Attivo"
            ram_mb = 32
            cpu_pct = 1

    if item.get("version_cmd"):
        try:
            res_ver = subprocess.run(
                item["version_cmd"],
                shell=True,
                capture_output=True,
                text=True,
                timeout=5,
            )
            out_v = res_ver.stdout.strip().splitlines()
            if out_v and out_v[0]:
                version_str = out_v[0].strip()
        except Exception:
            pass

    return {
        **item,
        "status": "Attivo" if is_active else "Non Attivo",
        "version": version_str,
        "uptime": uptime_str,
        "cpu": cpu_pct,
        "ram_mb": ram_mb,
        "ram_max_mb": 512,
        "connections": 12 if is_active else 0,
    }


@app.get("/api/services/list")
def get_services_list():
    """Restituisce lo stato aggiornato di tutti i servizi configurati."""
    items = load_services_config()
    return [inspect_systemd_service(item) for item in items]


class NewServiceItemRequest(BaseModel):
    service_name: str
    name: str
    description: str
    category: str
    port: str = "—"
    config: str = ""


@app.post("/api/services/add")
def add_service_item(req: NewServiceItemRequest):
    """Aggiunge un nuovo servizio da monitorare nella vista Servizi."""
    unit = validate_service_unit(req.service_name)
    items = load_services_config()
    new_id = slugify_id(req.name)
    if any(s["id"] == new_id for s in items):
        new_id = f"{new_id}-{int(datetime.now().timestamp())}"

    new_item = {
        "id": new_id,
        "service_name": unit,
        "name": req.name.strip(),
        "description": req.description.strip(),
        "category": req.category.strip(),
        "port": req.port.strip() or "—",
        "config": req.config.strip() or f"/etc/{unit}/{unit}.conf",
        "badge_bg": "bg-blue-500/15 text-blue-400 border border-blue-500/30",
        "icon": "fa-solid fa-server",
        "version_cmd": "",
    }
    items.append(new_item)
    save_services_config(items)
    log_activity("service", f"Aggiunto servizio monitorato – {new_item['name']}", "success")
    return {"status": "success", "message": f"Servizio '{new_item['name']}' aggiunto."}


class ServiceControlRequest(BaseModel):
    service_name: str
    action: str


@app.post("/api/services/control")
def control_service(req: ServiceControlRequest):
    """Controlla l'esecuzione di un servizio tramite systemctl."""
    if req.action not in ["restart", "stop", "start", "reload"]:
        raise HTTPException(status_code=400, detail="Azione non valida.")
    unit = validate_service_unit(req.service_name)

    try:
        res = subprocess.run(
            ["sudo", "systemctl", req.action, unit],
            capture_output=True,
            text=True,
            timeout=20,
        )
        if res.returncode == 0:
            log_activity("service", f"Servizio {unit}: {req.action} eseguito", "success")
            return {"status": "success", "message": f"Servizio '{unit}' ({req.action}) completato."}
        log_activity("service", f"Errore {req.action} su {unit}", "warning")
        return {"status": "error", "message": res.stderr or "Errore systemctl."}
    except Exception as e:
        return {"status": "error", "message": str(e)}


class ServiceLogsRequest(BaseModel):
    service_name: str
    lines: int = 40


@app.post("/api/services/logs")
def get_service_logs(req: ServiceLogsRequest):
    """Recupera le ultime N righe di journalctl per un servizio."""
    unit = validate_service_unit(req.service_name)
    safe_lines = max(1, min(int(req.lines or 40), 500))
    try:
        res = subprocess.run(
            ["sudo", "journalctl", "-u", unit, "-n", str(safe_lines), "--no-pager"],
            capture_output=True,
            text=True,
            timeout=10,
        )
        return {"logs": res.stdout or res.stderr or "(Nessun log disponibile)"}
    except Exception as e:
        return {"logs": f"Errore lettura log: {str(e)}"}


class ServiceConfigReadRequest(BaseModel):
    config_path: str


@app.post("/api/services/config/read")
def read_service_config(req: ServiceConfigReadRequest):
    """Legge il file o la directory di configurazione del servizio."""
    path = safe_service_config_path(req.config_path)
    if not os.path.exists(path):
        return {"content": f"# File non trovato sul disco: {path}", "exists": False}
    if os.path.isdir(path):
        entries = sorted(os.listdir(path))
        return {"content": f"# Directory: {path}\n" + "\n".join(entries), "exists": True}
    try:
        res = subprocess.run(["sudo", "cat", path], capture_output=True, text=True, timeout=5)
        return {"content": res.stdout if res.returncode == 0 else res.stderr, "exists": res.returncode == 0}
    except Exception as e:
        return {"content": f"Errore lettura: {str(e)}", "exists": False}


class ServiceConfigSaveRequest(BaseModel):
    config_path: str
    content: str


@app.post("/api/services/config/save")
def save_service_config(req: ServiceConfigSaveRequest):
    """Scrive il contenuto aggiornato nel file di configurazione del servizio."""
    path = safe_service_config_path(req.config_path)
    if os.path.isdir(path):
        raise HTTPException(status_code=400, detail="Percorso directory non modificabile come file.")
    try:
        proc = subprocess.run(
            ["sudo", "tee", path],
            input=req.content,
            text=True,
            capture_output=True,
            timeout=10,
        )
        if proc.returncode == 0:
            log_activity("service", f"Configurazione aggiornata: {os.path.basename(path)}", "success")
            return {"status": "success", "message": "Configurazione salvata."}
        raise HTTPException(status_code=500, detail=proc.stderr or "Errore salvataggio.")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# --- GESTIONE CERTIFICATI SSL ---
class AddSslRequest(BaseModel):
    domain: str
    email: str = ""
    plugin: str = "nginx"


class DeleteSslRequest(BaseModel):
    cert_name: str
    revoke: bool = False


def _is_valid_domain_or_cert_name(value: str) -> bool:
    """Verifica che dominio o nome certificato contenga solo caratteri sicuri."""
    return bool(re.match(r"^[a-zA-Z0-9.-]+$", value)) and ".." not in value


@app.get("/api/services/ssl")
def list_ssl_certificates():
    """Elenca i certificati SSL presenti in /etc/letsencrypt/live e la relativa scadenza."""
    live_dir = "/etc/letsencrypt/live"
    certs = []

    if os.path.isdir(live_dir):
        for entry in sorted(os.listdir(live_dir)):
            cert_file = os.path.join(live_dir, entry, "fullchain.pem")
            if not os.path.isfile(cert_file):
                continue

            expiry_str = "Sconosciuta"
            days_left = None
            status = "Attivo"
            try:
                res = subprocess.run(
                    ["sudo", "openssl", "x509", "-in", cert_file, "-enddate", "-noout"],
                    capture_output=True,
                    text=True,
                    timeout=5,
                )
                if res.returncode == 0 and "notAfter=" in res.stdout:
                    raw_date = res.stdout.strip().split("notAfter=", 1)[1]
                    dt = datetime.strptime(raw_date, "%b %d %H:%M:%S %Y %Z")
                    expiry_str = dt.strftime("%d/%m/%Y")
                    days_left = (dt - datetime.now()).days
                    if days_left < 0:
                        status = "Scaduto"
                    elif days_left <= 15:
                        status = "In Scadenza"
                    else:
                        status = "Attivo"
            except Exception:
                pass

            certs.append({
                "domain": entry,
                "issuer": "Let's Encrypt",
                "expiry": expiry_str,
                "days_left": days_left,
                "status": status,
                "path": cert_file,
            })

    return {"certificates": certs}


@app.post("/api/services/ssl/renew")
def renew_ssl_certificates():
    """Esegue il rinnovo automatico dei certificati tramite certbot renew."""
    try:
        res = subprocess.run(
            ["sudo", "certbot", "renew", "--non-interactive"],
            capture_output=True,
            text=True,
            timeout=120,
        )
        output = (res.stdout or "") + ("\n" + res.stderr if res.stderr else "")
        if res.returncode == 0:
            log_activity("service", "Rinnovo certificati SSL (certbot renew) eseguito", "success")
            return {"status": "success", "message": "Controllo/rinnovo SSL completato.", "output": output.strip()}
        log_activity("service", "Errore durante il rinnovo certificati SSL", "warning")
        return {"status": "error", "message": res.stderr.strip() or "Errore certbot renew.", "output": output.strip()}
    except Exception as e:
        return {"status": "error", "message": str(e), "output": ""}


@app.post("/api/services/ssl/add")
def add_ssl_certificate(req: AddSslRequest):
    """Richiede e configura un nuovo certificato Let's Encrypt per un dominio."""
    domain = (req.domain or "").strip().lower()
    if not domain or not _is_valid_domain_or_cert_name(domain):
        return {"status": "error", "message": "Dominio non valido.", "output": ""}

    cmd = ["sudo", "certbot"]
    if req.plugin == "certonly":
        cmd += ["certonly", "--nginx", "-d", domain, "--non-interactive", "--agree-tos"]
    else:
        cmd += ["--nginx", "-d", domain, "--non-interactive", "--agree-tos", "--redirect"]

    if (req.email or "").strip():
        cmd += ["-m", req.email.strip()]
    else:
        cmd += ["--register-unsafely-without-email"]

    try:
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
        output = (res.stdout or "") + ("\n" + res.stderr if res.stderr else "")
        if res.returncode == 0:
            log_activity("service", f"Certificato SSL rilasciato per {domain}", "success")
            return {"status": "success", "message": f"Certificato SSL creato per {domain}.", "output": output.strip()}
        log_activity("service", f"Errore creazione SSL per {domain}", "warning")
        return {"status": "error", "message": res.stderr.strip() or "Errore durante il rilascio Certbot.", "output": output.strip()}
    except Exception as e:
        return {"status": "error", "message": str(e), "output": ""}


@app.post("/api/services/ssl/delete")
def delete_ssl_certificate(req: DeleteSslRequest):
    """Elimina (ed eventualmente revoca) un certificato SSL tramite Certbot."""
    cert_name = (req.cert_name or "").strip()
    if not cert_name or not _is_valid_domain_or_cert_name(cert_name):
        return {"status": "error", "message": "Nome certificato non valido.", "output": ""}

    if req.revoke:
        cmd = [
            "sudo", "certbot", "revoke",
            "--cert-name", cert_name,
            "--delete-after-revoke",
            "--non-interactive",
        ]
    else:
        cmd = [
            "sudo", "certbot", "delete",
            "--cert-name", cert_name,
            "--non-interactive",
        ]

    try:
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
        output = (res.stdout or "") + ("\n" + res.stderr if res.stderr else "")
        if res.returncode == 0:
            action_label = "revocato ed eliminato" if req.revoke else "eliminato"
            log_activity("service", f"Certificato SSL {cert_name} {action_label}", "success")
            return {"status": "success", "message": f"Certificato {cert_name} {action_label}.", "output": output.strip()}
        log_activity("service", f"Errore eliminazione SSL {cert_name}", "warning")
        return {"status": "error", "message": res.stderr.strip() or "Errore durante l'eliminazione.", "output": output.strip()}
    except Exception as e:
        return {"status": "error", "message": str(e), "output": ""}


# --- DNA KNOWLEDGE BASE ---
DEFAULT_KNOWLEDGE_DATA = [
    {
        "id": "config-vps-pompeiana-2",
        "title": "Configurazione VPS per La Pompeiana 2",
        "summary": "Setup completo della VPS, Nginx, Node.js e PostgreSQL.",
        "content": "# Configurazione VPS - La Pompeiana 2\n\nSetup completo con Nginx reverse proxy, runtime Node.js e database PostgreSQL.\n\n## Passaggi principali\n1. Configurazione virtual host Nginx\n2. Avvio processo con PM2\n3. Verifica connessione PostgreSQL",
        "category": "Procedure",
        "top_tab": "Procedure",
        "type": "Procedura",
        "project": "La Pompeiana 2",
        "status": "Pubblicato",
        "author": "Andrea",
        "tags": ["VPS", "Nginx", "PostgreSQL", "Setup"],
        "starred": True,
        "updated_at": "07/12/2026",
        "updated_datetime": "07/12/2026, 23:34",
        "notes": "Configurazione verificata in produzione dopo l'ultimo deploy.",
        "versions": [
            {"version": "v1.2", "date": "07/12/2026, 23:34", "author": "Andrea", "note": "Aggiornamento parametri Nginx e pool PostgreSQL"}
        ],
        "attachments": []
    },
    {
        "id": "risoluzione-errore-postgres",
        "title": "Risoluzione errore connessione PostgreSQL",
        "summary": "Errore di autenticazione e soluzione applicata.",
        "content": "## Problema\nErrore di autenticazione durante la connessione al database PostgreSQL.\n\n## Soluzione\nVerificato `pg_hba.conf`, credenziali utente e riavviato il servizio `postgresql`.",
        "category": "Problemi e Soluzioni",
        "top_tab": "Problemi e Soluzioni",
        "type": "Problema",
        "project": "Archivio Libri",
        "status": "Pubblicato",
        "author": "Andrea",
        "tags": ["PostgreSQL", "Auth", "Debug"],
        "starred": False,
        "updated_at": "05/12/2026",
        "updated_datetime": "05/12/2026, 18:10",
        "notes": "Applicata anche su altri ambienti di test.",
        "versions": [
            {"version": "v1.0", "date": "05/12/2026, 18:10", "author": "Andrea", "note": "Prima stesura soluzione"}
        ],
        "attachments": []
    },
    {
        "id": "deploy-github-actions",
        "title": "Deploy automatico con GitHub Actions",
        "summary": "Configurazione CI/CD per i progetti DNA.",
        "content": "## Workflow CI/CD\nPipeline automatizzata su push al branch principale con deploy su VPS e riavvio dei servizi.",
        "category": "Procedure",
        "top_tab": "Procedure",
        "type": "Procedura",
        "project": "DNA Hub",
        "status": "Pubblicato",
        "author": "Andrea",
        "tags": ["CI/CD", "GitHub", "Deploy"],
        "starred": False,
        "updated_at": "03/12/2026",
        "updated_datetime": "03/12/2026, 15:20",
        "notes": "",
        "versions": [
            {"version": "v1.0", "date": "03/12/2026, 15:20", "author": "Andrea", "note": "Configurazione iniziale workflow"}
        ],
        "attachments": []
    },
    {
        "id": "decisione-multi-progetto",
        "title": "Decisione: infrastruttura multi-progetto",
        "summary": "Scelta architetturale per la gestione centralizzata.",
        "content": "## Decisione\nCentralizzare il controllo dei progetti, dei servizi e della knowledge base in un unico hub operativo.",
        "category": "Decisioni",
        "top_tab": "Decisioni",
        "type": "Decisione",
        "project": "DNA Hub",
        "status": "Pubblicato",
        "author": "Andrea",
        "tags": ["Architettura", "VPS", "Hub"],
        "starred": False,
        "updated_at": "30/11/2026",
        "updated_datetime": "30/11/2026, 11:05",
        "notes": "",
        "versions": [
            {"version": "v1.0", "date": "30/11/2026, 11:05", "author": "Andrea", "note": "Decisione architetturale approvata"}
        ],
        "attachments": []
    }
]


def load_knowledge_items() -> list:
    """Carica gli elementi della DNA Knowledge Base."""
    return load_json_list(KNOWLEDGE_FILE, DEFAULT_KNOWLEDGE_DATA)


def save_knowledge_items(items: list) -> None:
    """Salva gli elementi della DNA Knowledge Base."""
    save_json_list(KNOWLEDGE_FILE, items)


class KnowledgeItemPayload(BaseModel):
    id: Optional[str] = None
    title: str
    summary: str = ""
    content: str = ""
    category: str = "Documentazione"
    top_tab: str = "Knowledge Base"
    type: str = "Procedura"
    project: str = "Generale"
    status: str = "Pubblicato"
    author: str = "Andrea"
    tags: List[str] = []
    starred: bool = False
    notes: str = ""
    version_note: str = ""


class KnowledgeIdRequest(BaseModel):
    id: str


class KnowledgeNoteRequest(BaseModel):
    id: str
    notes: str


@app.get("/api/knowledge")
def list_knowledge(
    category: str = "",
    tab: str = "",
    project: str = "",
    doc_type: str = "",
    status: str = "",
    q: str = "",
    starred_only: bool = False,
):
    """Filtra e restituisce i documenti della Knowledge Base."""
    items = load_knowledge_items()
    filtered = []

    q_clean = (q or "").strip().lower()
    for item in items:
        if starred_only and not item.get("starred"):
            continue
        if category and category != "Tutti i contenuti":
            if item.get("category") != category:
                continue
        if tab and tab != "Knowledge Base":
            if item.get("top_tab") != tab and item.get("category") != tab:
                continue
        if project and project != "Tutti i progetti":
            if item.get("project") != project:
                continue
        if doc_type and doc_type != "Tutti i tipi":
            if item.get("type") != doc_type:
                continue
        if status and status != "Tutti gli stati":
            if item.get("status") != status:
                continue
        if q_clean:
            haystack = " ".join([
                item.get("title", ""),
                item.get("summary", ""),
                item.get("content", ""),
                item.get("project", ""),
                item.get("type", ""),
                " ".join(item.get("tags", [])),
            ]).lower()
            if q_clean not in haystack:
                continue
        filtered.append(item)

    all_tags = sorted({t for it in items for t in it.get("tags", []) if t})
    all_projects = sorted({it.get("project", "") for it in items if it.get("project")})

    return {
        "items": filtered,
        "all_count": len(items),
        "available_tags": all_tags,
        "available_projects": all_projects,
    }


@app.get("/api/knowledge/stats")
def get_knowledge_stats():
    """Calcola KPI e conteggi per categoria della Knowledge Base."""
    items = load_knowledge_items()
    projects = load_projects()

    categories_list = [
        "Case Study",
        "Procedure",
        "Problemi e Soluzioni",
        "Decisioni",
        "Guide Tecniche",
        "Prompt AI",
        "Documentazione",
        "Note e Idee",
        "Archivio",
    ]
    cat_counts = {"Tutti i contenuti": len(items)}
    for cat in categories_list:
        cat_counts[cat] = sum(1 for it in items if it.get("category") == cat)

    unique_tags = {t.strip() for it in items for t in it.get("tags", []) if t and t.strip()}
    linked_projects = len({it.get("project") for it in items if it.get("project") and it.get("project") != "Generale"})

    return {
        "documents": len(items),
        "procedures": sum(1 for it in items if it.get("type") == "Procedura" or it.get("category") == "Procedure"),
        "solutions": sum(1 for it in items if it.get("type") in ["Soluzione", "Problema", "Guida"] or it.get("category") == "Problemi e Soluzioni"),
        "decisions": sum(1 for it in items if it.get("type") == "Decisione" or it.get("category") == "Decisioni"),
        "linked_projects": max(linked_projects, len(projects)),
        "tags_count": len(unique_tags),
        "categories": cat_counts,
    }


@app.post("/api/knowledge")
def create_knowledge_item(req: KnowledgeItemPayload):
    """Crea un nuovo documento nella Knowledge Base con cronologia iniziale v1.0."""
    items = load_knowledge_items()
    now = datetime.now()
    base_slug = slugify_id(req.title)
    item_id = f"{base_slug}-{now.strftime('%H%M%S')}"
    clean_tags = [t.strip() for t in req.tags if t and t.strip()]

    new_item = {
        "id": item_id,
        "title": req.title.strip(),
        "summary": req.summary.strip() or (req.content.strip()[:120] + ("..." if len(req.content.strip()) > 120 else "")),
        "content": req.content,
        "category": req.category.strip() or "Documentazione",
        "top_tab": req.top_tab.strip() or "Knowledge Base",
        "type": req.type.strip() or "Procedura",
        "project": req.project.strip() or "Generale",
        "status": req.status.strip() or "Pubblicato",
        "author": req.author.strip() or "Andrea",
        "tags": clean_tags,
        "starred": bool(req.starred),
        "updated_at": now.strftime("%d/%m/%Y"),
        "updated_datetime": now.strftime("%d/%m/%Y, %H:%M"),
        "notes": req.notes.strip(),
        "versions": [
            {
                "version": "v1.0",
                "date": now.strftime("%d/%m/%Y, %H:%M"),
                "author": req.author.strip() or "Andrea",
                "note": req.version_note.strip() or "Creazione documento",
            }
        ],
        "attachments": [],
    }

    items.insert(0, new_item)
    save_knowledge_items(items)
    log_activity("knowledge", f"Nuovo contenuto Knowledge – {new_item['title']}", "info")
    return {"status": "success", "message": "Contenuto salvato in DNA Knowledge.", "item": new_item}


@app.post("/api/knowledge/update")
def update_knowledge_item(req: KnowledgeItemPayload):
    """Aggiorna un documento esistente della Knowledge Base e aggiunge una voce versione."""
    if not req.id:
        raise HTTPException(status_code=400, detail="ID contenuto mancante.")
    items = load_knowledge_items()
    now = datetime.now()
    clean_tags = [t.strip() for t in req.tags if t and t.strip()]

    for it in items:
        if it["id"] == req.id:
            versions = it.get("versions", [])
            next_ver = f"v1.{len(versions)}"
            versions.insert(0, {
                "version": next_ver,
                "date": now.strftime("%d/%m/%Y, %H:%M"),
                "author": req.author.strip() or it.get("author", "Andrea"),
                "note": req.version_note.strip() or "Aggiornamento contenuto",
            })

            it["title"] = req.title.strip()
            it["summary"] = req.summary.strip() or (req.content.strip()[:120] + ("..." if len(req.content.strip()) > 120 else ""))
            it["content"] = req.content
            it["category"] = req.category.strip() or it.get("category", "Documentazione")
            it["top_tab"] = req.top_tab.strip() or it.get("top_tab", "Knowledge Base")
            it["type"] = req.type.strip() or it.get("type", "Procedura")
            it["project"] = req.project.strip() or it.get("project", "Generale")
            it["status"] = req.status.strip() or it.get("status", "Pubblicato")
            it["author"] = req.author.strip() or it.get("author", "Andrea")
            it["tags"] = clean_tags
            it["starred"] = bool(req.starred)
            it["notes"] = req.notes.strip()
            it["updated_at"] = now.strftime("%d/%m/%Y")
            it["updated_datetime"] = now.strftime("%d/%m/%Y, %H:%M")
            it["versions"] = versions[:20]

            save_knowledge_items(items)
            log_activity("knowledge", f"Aggiornato contenuto Knowledge – {it['title']}", "success")
            return {"status": "success", "message": "Contenuto aggiornato.", "item": it}

    raise HTTPException(status_code=404, detail="Contenuto non trovato.")


@app.post("/api/knowledge/notes")
def save_knowledge_note(req: KnowledgeNoteRequest):
    """Salva rapidamente le note operative su un documento Knowledge."""
    items = load_knowledge_items()
    now = datetime.now()
    for it in items:
        if it["id"] == req.id:
            it["notes"] = req.notes
            it["updated_at"] = now.strftime("%d/%m/%Y")
            it["updated_datetime"] = now.strftime("%d/%m/%Y, %H:%M")
            save_knowledge_items(items)
            return {"status": "success", "message": "Note salvate.", "item": it}
    raise HTTPException(status_code=404, detail="Contenuto non trovato.")


@app.post("/api/knowledge/star")
def toggle_knowledge_star(req: KnowledgeIdRequest):
    """Attiva o disattiva il flag preferito (stella) di un elemento."""
    items = load_knowledge_items()
    for it in items:
        if it["id"] == req.id:
            it["starred"] = not bool(it.get("starred"))
            save_knowledge_items(items)
            return {"status": "success", "starred": it["starred"], "item": it}
    raise HTTPException(status_code=404, detail="Contenuto non trovato.")


@app.post("/api/knowledge/delete")
def delete_knowledge_item(req: KnowledgeIdRequest):
    """Elimina un documento Knowledge e la relativa cartella allegati."""
    items = load_knowledge_items()
    target = next((it for it in items if it["id"] == req.id), None)
    if not target:
        raise HTTPException(status_code=404, detail="Contenuto non trovato.")

    att_folder = os.path.join(KNOWLEDGE_ATTACHMENTS_DIR, slugify_id(req.id))
    if os.path.isdir(att_folder):
        shutil.rmtree(att_folder, ignore_errors=True)

    updated = [it for it in items if it["id"] != req.id]
    save_knowledge_items(updated)
    log_activity("knowledge", f"Eliminato contenuto Knowledge – {target['title']}", "warning")
    return {"status": "success", "message": f"'{target['title']}' eliminato."}


@app.post("/api/knowledge/attachments/upload")
async def upload_knowledge_attachment(item_id: str = Form(...), file: UploadFile = File(...)):
    """Carica un file allegato associato a un elemento della Knowledge Base."""
    items = load_knowledge_items()
    target = next((it for it in items if it["id"] == item_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="Contenuto non trovato.")

    raw_name = os.path.basename(file.filename or "allegato.bin")
    safe_name = re.sub(r"[^a-zA-Z0-9._-]", "_", raw_name) or "allegato.bin"
    safe_item_id = re.sub(r"[^a-zA-Z0-9_-]", "", item_id)
    item_dir = safe_path(safe_item_id, root=KNOWLEDGE_ATTACHMENTS_DIR)
    os.makedirs(item_dir, exist_ok=True)
    disk_path = safe_path(os.path.join(item_dir, safe_name), root=KNOWLEDGE_ATTACHMENTS_DIR)

    with open(disk_path, "wb") as f:
        shutil.copyfileobj(file.file, f)

    size_bytes = os.path.getsize(disk_path)
    if size_bytes >= 1024 * 1024:
        size_label = f"{size_bytes / (1024 * 1024):.1f} MB"
    else:
        size_label = f"{max(1, round(size_bytes / 1024))} KB"

    attachments = [a for a in target.get("attachments", []) if a.get("name") != safe_name]
    attachments.append({
        "name": safe_name,
        "size_label": size_label,
        "uploaded_at": datetime.now().strftime("%d/%m/%Y %H:%M"),
    })
    target["attachments"] = attachments
    save_knowledge_items(items)
    return {"status": "success", "message": f"Allegato '{safe_name}' caricato.", "item": target}


@app.get("/api/knowledge/attachments/download")
def download_knowledge_attachment(item_id: str, name: str):
    """Scarica un allegato verificando che resti dentro KNOWLEDGE_ATTACHMENTS_DIR."""
    safe_item_id = re.sub(r"[^a-zA-Z0-9_-]", "", item_id)
    safe_name = os.path.basename(name)
    full_path = safe_path(os.path.join(safe_item_id, safe_name), root=KNOWLEDGE_ATTACHMENTS_DIR)
    if not os.path.isfile(full_path):
        raise HTTPException(status_code=404, detail="Allegato non trovato.")
    return FileResponse(full_path, filename=safe_name)


class DeleteAttachmentRequest(BaseModel):
    item_id: str
    name: str


@app.post("/api/knowledge/attachments/delete")
def delete_knowledge_attachment(req: DeleteAttachmentRequest):
    """Elimina un allegato dal disco e dai metadati del documento."""
    items = load_knowledge_items()
    target = next((it for it in items if it["id"] == req.item_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="Contenuto non trovato.")

    safe_name = os.path.basename(req.name)
    safe_item_id = re.sub(r"[^a-zA-Z0-9_-]", "", req.item_id)
    full_path = safe_path(os.path.join(safe_item_id, safe_name), root=KNOWLEDGE_ATTACHMENTS_DIR)
    if os.path.isfile(full_path):
        os.remove(full_path)

    target["attachments"] = [a for a in target.get("attachments", []) if a.get("name") != safe_name]
    save_knowledge_items(items)
    return {"status": "success", "message": "Allegato rimosso.", "item": target}


# --- UTENTI E ACCESSI ---
DEFAULT_MODULES = [
    {"key": "dashboard", "label": "Dashboard", "icon": "fa-solid fa-house"},
    {"key": "projects", "label": "Progetti", "icon": "fa-solid fa-folder-tree"},
    {"key": "vps", "label": "VPS Manager", "icon": "fa-solid fa-server"},
    {"key": "services", "label": "Servizi", "icon": "fa-solid fa-gears"},
    {"key": "knowledge", "label": "DNA Knowledge", "icon": "fa-solid fa-brain"},
    {"key": "users", "label": "Utenti e Accessi", "icon": "fa-solid fa-users-gear"},
    {"key": "settings", "label": "Impostazioni", "icon": "fa-solid fa-sliders"},
]

ROLE_TEMPLATES = {
    "Super Admin": {
        "description": "Accesso totale al sistema.",
        "badge_class": "purple",
        "perms": {
            "dashboard": {"view": True, "create": False, "edit": False, "delete": False},
            "projects": {"view": True, "create": True, "edit": True, "delete": True},
            "vps": {"view": True, "create": True, "edit": True, "delete": True},
            "services": {"view": True, "create": True, "edit": True, "delete": True},
            "knowledge": {"view": True, "create": True, "edit": True, "delete": True},
            "users": {"view": True, "create": True, "edit": True, "delete": True},
            "settings": {"view": True, "create": True, "edit": True, "delete": True},
        },
    },
    "Admin": {
        "description": "Gestisce progetti, VPS, servizi e knowledge.",
        "badge_class": "slate",
        "perms": {
            "dashboard": {"view": True, "create": False, "edit": False, "delete": False},
            "projects": {"view": True, "create": True, "edit": True, "delete": False},
            "vps": {"view": True, "create": True, "edit": True, "delete": False},
            "services": {"view": True, "create": True, "edit": True, "delete": False},
            "knowledge": {"view": True, "create": True, "edit": True, "delete": True},
            "users": {"view": True, "create": False, "edit": False, "delete": False},
            "settings": {"view": True, "create": False, "edit": True, "delete": False},
        },
    },
    "Collaboratore": {
        "description": "Lavora sui progetti con permessi limitati.",
        "badge_class": "emerald",
        "perms": {
            "dashboard": {"view": True, "create": False, "edit": False, "delete": False},
            "projects": {"view": True, "create": True, "edit": True, "delete": False},
            "vps": {"view": True, "create": False, "edit": False, "delete": False},
            "services": {"view": True, "create": False, "edit": False, "delete": False},
            "knowledge": {"view": True, "create": True, "edit": True, "delete": False},
            "users": {"view": False, "create": False, "edit": False, "delete": False},
            "settings": {"view": False, "create": False, "edit": False, "delete": False},
        },
    },
    "Cliente": {
        "description": "Accesso ai propri progetti e documentazione.",
        "badge_class": "amber",
        "perms": {
            "dashboard": {"view": True, "create": False, "edit": False, "delete": False},
            "projects": {"view": True, "create": False, "edit": False, "delete": False},
            "vps": {"view": False, "create": False, "edit": False, "delete": False},
            "services": {"view": False, "create": False, "edit": False, "delete": False},
            "knowledge": {"view": True, "create": False, "edit": False, "delete": False},
            "users": {"view": False, "create": False, "edit": False, "delete": False},
            "settings": {"view": False, "create": False, "edit": False, "delete": False},
        },
    },
}


def _default_users_store() -> dict:
    """Dati iniziali di esempio per utenti, inviti e log di accesso."""
    return {
        "users": [
            {
                "id": "usr-andrea",
                "name": "Andrea Di Napoli",
                "email": "andrea@dnainformatica.com",
                "role": "Super Admin",
                "status": "Attivo",
                "last_access": "Oggi, 18:12",
                "phone": "+39 333 000 0001",
                "department": "Direzione Tecnica",
                "notes": "Account amministratore principale DNA Hub.",
                "permissions": copy.deepcopy(ROLE_TEMPLATES["Super Admin"]["perms"]),
                "sessions": [
                    {"id": "ses-101", "device": "Windows 11 • Edge", "ip": "81.127.84.109", "location": "Pompei, IT", "last_active": "Attiva ora"},
                    {"id": "ses-102", "device": "SSH / CLI VPS-DNA", "ip": "188.213.XX.XX", "location": "Server-DNA", "last_active": "Oggi, 17:40"},
                ],
            },
            {
                "id": "usr-mario",
                "name": "Mario Rossi",
                "email": "mario.rossi@dnainformatica.com",
                "role": "Admin",
                "status": "Attivo",
                "last_access": "Oggi, 16:05",
                "phone": "+39 333 000 0002",
                "department": "Infrastruttura & DevOps",
                "notes": "Gestione deploy e manutenzione servizi.",
                "permissions": copy.deepcopy(ROLE_TEMPLATES["Admin"]["perms"]),
                "sessions": [
                    {"id": "ses-201", "device": "macOS • Chrome", "ip": "93.42.18.14", "location": "Napoli, IT", "last_active": "Oggi, 16:05"},
                ],
            },
            {
                "id": "usr-luca",
                "name": "Luca Verdi",
                "email": "luca.verdi@dnainformatica.com",
                "role": "Collaboratore",
                "status": "Attivo",
                "last_access": "Ieri, 19:20",
                "phone": "+39 333 000 0003",
                "department": "Sviluppo Web",
                "notes": "Sviluppo applicazioni e documentazione.",
                "permissions": copy.deepcopy(ROLE_TEMPLATES["Collaboratore"]["perms"]),
                "sessions": [],
            },
            {
                "id": "usr-giulia",
                "name": "Giulia Ferrara",
                "email": "giulia.ferrara@dnainformatica.com",
                "role": "Collaboratore",
                "status": "Attivo",
                "last_access": "09/12/2026, 15:48",
                "phone": "+39 333 000 0004",
                "department": "Sviluppo & Knowledge",
                "notes": "Redazione procedure e case study.",
                "permissions": copy.deepcopy(ROLE_TEMPLATES["Collaboratore"]["perms"]),
                "sessions": [],
            },
            {
                "id": "usr-bianca",
                "name": "Bianca Marino",
                "email": "bianca.marino@cliente.it",
                "role": "Cliente",
                "status": "Attivo",
                "last_access": "08/12/2026, 11:10",
                "phone": "+39 333 000 0005",
                "department": "La Pompeiana 2",
                "notes": "Consultazione avanzamento progetto e guide.",
                "permissions": copy.deepcopy(ROLE_TEMPLATES["Cliente"]["perms"]),
                "sessions": [],
            },
            {
                "id": "usr-carlo",
                "name": "Carlo Palmieri",
                "email": "carlo.palmieri@cliente.it",
                "role": "Cliente",
                "status": "Attivo",
                "last_access": "07/12/2026, 09:30",
                "phone": "+39 333 000 0006",
                "department": "Archivio Libri",
                "notes": "Accesso in sola lettura ai propri documenti.",
                "permissions": copy.deepcopy(ROLE_TEMPLATES["Cliente"]["perms"]),
                "sessions": [
                    {"id": "ses-601", "device": "Windows • Chrome", "ip": "79.24.112.50", "location": "Salerno, IT", "last_active": "07/12/2026, 09:30"},
                ],
            },
        ],
        "invites": [
            {
                "id": "inv-1",
                "email": "nuovo.collab@dnainformatica.com",
                "role": "Collaboratore",
                "sent_at": "09/12/2026",
                "status": "In attesa",
            }
        ],
        "access_logs": [
            {"time": "Oggi, 18:12", "user": "Andrea Di Napoli", "event": "Accesso riuscito da 81.127.84.109", "status": "ok"},
            {"time": "Oggi, 16:05", "user": "Mario Rossi", "event": "Aggiornamento configurazione servizi", "status": "ok"},
            {"time": "Ieri, 19:20", "user": "Luca Verdi", "event": "Modifica documento DNA Knowledge", "status": "ok"},
            {"time": "08/12/2026, 11:10", "user": "Bianca Marino", "event": "Visualizzazione progetto La Pompeiana 2", "status": "info"},
        ],
    }


def load_users_store() -> dict:
    """Carica lo store JSON di utenti, inviti e log di accesso; lo crea se assente."""
    os.makedirs(BACKEND_DIR, exist_ok=True)
    if not os.path.exists(USERS_ACCESS_FILE):
        data = _default_users_store()
        save_users_store(data)
        return data
    try:
        with open(USERS_ACCESS_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
        if isinstance(data, dict) and isinstance(data.get("users"), list):
            data.setdefault("invites", [])
            data.setdefault("access_logs", [])
            return data
    except Exception:
        pass
    data = _default_users_store()
    save_users_store(data)
    return data


def save_users_store(data: dict) -> None:
    """Salva su disco lo store di utenti e accessi."""
    os.makedirs(BACKEND_DIR, exist_ok=True)
    with open(USERS_ACCESS_FILE, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)


class CreateUserRequest(BaseModel):
    name: str
    email: str
    role: str = "Collaboratore"
    status: str = "Attivo"
    phone: str = ""
    department: str = ""
    notes: str = ""


class UpdateUserRequest(BaseModel):
    id: str
    name: Optional[str] = None
    email: Optional[str] = None
    role: Optional[str] = None
    status: Optional[str] = None
    phone: Optional[str] = None
    department: Optional[str] = None
    notes: Optional[str] = None
    apply_role_template: bool = False


class UpdateUserPermissionsRequest(BaseModel):
    user_id: str
    permissions: dict


class RevokeSessionRequest(BaseModel):
    user_id: str
    session_id: str


class CreateInviteRequest(BaseModel):
    email: str
    role: str = "Collaboratore"


class DeleteUserRequest(BaseModel):
    user_id: str


@app.get("/api/users-access")
def get_users_access(q: str = "", role: str = "Tutti i ruoli", status: str = "Tutti gli stati"):
    """Restituisce KPI, moduli, ruoli, utenti filtrati, inviti e log accessi."""
    store = load_users_store()
    all_users = store.get("users", [])
    q_low = (q or "").strip().lower()

    filtered = []
    for u in all_users:
        if role and role != "Tutti i ruoli" and u.get("role") != role:
            continue
        if status and status != "Tutti gli stati" and u.get("status") != status:
            continue
        if q_low:
            hay = f"{u.get('name', '')} {u.get('email', '')} {u.get('role', '')} {u.get('department', '')}".lower()
            if q_low not in hay:
                continue
        filtered.append(u)

    total_users = len(all_users)
    active_users = sum(1 for u in all_users if u.get("status") == "Attivo")
    active_pct = round((active_users / total_users) * 100) if total_users else 0
    active_sessions = sum(len(u.get("sessions") or []) for u in all_users if u.get("status") == "Attivo")

    role_defs = [
        {"name": k, "description": v["description"], "badge_class": v["badge_class"]}
        for k, v in ROLE_TEMPLATES.items()
    ]

    return {
        "stats": {
            "total_users": total_users,
            "new_this_month": 2,
            "active_users": active_users,
            "active_pct": active_pct,
            "roles_count": len(ROLE_TEMPLATES),
            "roles_summary": ", ".join(ROLE_TEMPLATES.keys()),
            "active_sessions": active_sessions,
        },
        "modules": DEFAULT_MODULES,
        "roles": role_defs,
        "users": filtered,
        "invites": store.get("invites", []),
        "access_logs": store.get("access_logs", []),
    }


@app.post("/api/users-access/users")
def create_access_user(req: CreateUserRequest):
    """Crea un nuovo utente assegnandogli i permessi predefiniti del ruolo scelto."""
    name = (req.name or "").strip()
    email = (req.email or "").strip()
    if not name or not email:
        raise HTTPException(status_code=400, detail="Nome ed email sono obbligatori.")

    role = req.role if req.role in ROLE_TEMPLATES else "Collaboratore"
    store = load_users_store()
    now_str = datetime.now().strftime("%d/%m/%Y, %H:%M")

    new_user = {
        "id": f"usr-{uuid.uuid4().hex[:8]}",
        "name": name,
        "email": email,
        "role": role,
        "status": req.status if req.status in ("Attivo", "Sospeso") else "Attivo",
        "last_access": "Mai",
        "phone": (req.phone or "").strip(),
        "department": (req.department or "").strip(),
        "notes": (req.notes or "").strip(),
        "permissions": copy.deepcopy(ROLE_TEMPLATES[role]["perms"]),
        "sessions": [],
    }

    store["users"].append(new_user)
    store.setdefault("access_logs", []).insert(0, {
        "time": now_str,
        "user": name,
        "event": f"Nuovo utente creato con ruolo {role}",
        "status": "ok",
    })
    save_users_store(store)
    log_activity("users", f"Nuovo utente aggiunto – {name} ({role})", "success")
    return {"status": "success", "message": f"Utente '{name}' creato.", "user": new_user}


@app.post("/api/users-access/users/update")
def update_access_user(req: UpdateUserRequest):
    """Aggiorna dati anagrafici, ruolo, stato o note di un utente esistente."""
    store = load_users_store()
    now_str = datetime.now().strftime("%d/%m/%Y, %H:%M")

    for u in store.get("users", []):
        if u.get("id") == req.id:
            if req.name is not None and req.name.strip():
                u["name"] = req.name.strip()
            if req.email is not None and req.email.strip():
                u["email"] = req.email.strip()
            if req.role is not None and req.role in ROLE_TEMPLATES:
                u["role"] = req.role
                if req.apply_role_template:
                    u["permissions"] = copy.deepcopy(ROLE_TEMPLATES[req.role]["perms"])
            if req.status is not None and req.status in ("Attivo", "Sospeso"):
                u["status"] = req.status
            if req.phone is not None:
                u["phone"] = req.phone.strip()
            if req.department is not None:
                u["department"] = req.department.strip()
            if req.notes is not None:
                u["notes"] = req.notes.strip()

            store.setdefault("access_logs", []).insert(0, {
                "time": now_str,
                "user": u.get("name", req.id),
                "event": f"Profilo aggiornato (Ruolo: {u.get('role')}, Stato: {u.get('status')})",
                "status": "ok",
            })
            save_users_store(store)
            log_activity("users", f"Aggiornato utente – {u.get('name')}", "info")
            return {"status": "success", "message": "Utente aggiornato.", "user": u}

    raise HTTPException(status_code=404, detail="Utente non trovato.")


@app.post("/api/users-access/permissions")
def update_user_permissions(req: UpdateUserPermissionsRequest):
    """Salva la matrice dei permessi modulari (view, create, edit, delete) per l'utente."""
    store = load_users_store()
    now_str = datetime.now().strftime("%d/%m/%Y, %H:%M")

    for u in store.get("users", []):
        if u.get("id") == req.user_id:
            current_perms = u.get("permissions") or {}
            for mod in DEFAULT_MODULES:
                k = mod["key"]
                inc = req.permissions.get(k) or {}
                existing = current_perms.get(k) or {"view": False, "create": False, "edit": False, "delete": False}
                current_perms[k] = {
                    "view": bool(inc.get("view", existing.get("view", False))),
                    "create": bool(inc.get("create", existing.get("create", False))),
                    "edit": bool(inc.get("edit", existing.get("edit", False))),
                    "delete": bool(inc.get("delete", existing.get("delete", False))),
                }
            u["permissions"] = current_perms
            store.setdefault("access_logs", []).insert(0, {
                "time": now_str,
                "user": u.get("name", req.user_id),
                "event": "Permessi modulari aggiornati",
                "status": "ok",
            })
            save_users_store(store)
            return {"status": "success", "message": "Permessi salvati.", "user": u}

    raise HTTPException(status_code=404, detail="Utente non trovato.")


@app.post("/api/users-access/sessions/revoke")
def revoke_user_session(req: RevokeSessionRequest):
    """Revoca una sessione attiva associata a un utente."""
    store = load_users_store()
    now_str = datetime.now().strftime("%d/%m/%Y, %H:%M")

    for u in store.get("users", []):
        if u.get("id") == req.user_id:
            before = len(u.get("sessions") or [])
            u["sessions"] = [s for s in (u.get("sessions") or []) if s.get("id") != req.session_id]
            if len(u["sessions"]) == before:
                raise HTTPException(status_code=404, detail="Sessione non trovata.")
            store.setdefault("access_logs", []).insert(0, {
                "time": now_str,
                "user": u.get("name", req.user_id),
                "event": f"Sessione {req.session_id} revocata",
                "status": "warning",
            })
            save_users_store(store)
            return {"status": "success", "message": "Sessione revocata.", "user": u}

    raise HTTPException(status_code=404, detail="Utente non trovato.")


@app.post("/api/users-access/invites")
def create_access_invite(req: CreateInviteRequest):
    """Registra un nuovo invito utente con ruolo predefinito."""
    email = (req.email or "").strip()
    if not email:
        raise HTTPException(status_code=400, detail="Email invito obbligatoria.")
    role = req.role if req.role in ROLE_TEMPLATES else "Collaboratore"
    store = load_users_store()
    now_date = datetime.now().strftime("%d/%m/%Y")

    inv = {
        "id": f"inv-{uuid.uuid4().hex[:8]}",
        "email": email,
        "role": role,
        "sent_at": now_date,
        "status": "In attesa",
    }
    store.setdefault("invites", []).insert(0, inv)
    store.setdefault("access_logs", []).insert(0, {
        "time": datetime.now().strftime("%d/%m/%Y, %H:%M"),
        "user": email,
        "event": f"Invito inviato con ruolo {role}",
        "status": "info",
    })
    save_users_store(store)
    return {"status": "success", "message": f"Invito registrato per {email}.", "invite": inv}


@app.post("/api/users-access/delete")
def delete_access_user(req: DeleteUserRequest):
    """Elimina un account utente e registra l'evento nei log."""
    store = load_users_store()
    target = next((u for u in store.get("users", []) if u.get("id") == req.user_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="Utente non trovato.")

    store["users"] = [u for u in store.get("users", []) if u.get("id") != req.user_id]
    store.setdefault("access_logs", []).insert(0, {
        "time": datetime.now().strftime("%d/%m/%Y, %H:%M"),
        "user": target.get("name", req.user_id),
        "event": "Account utente eliminato",
        "status": "warning",
    })
    save_users_store(store)
    log_activity("users", f"Utente rimosso – {target.get('name')}", "warning")
    return {"status": "success", "message": "Utente eliminato."}


# --- IMPOSTAZIONI DI SISTEMA ---
def _default_settings() -> dict:
    """Struttura predefinita completa delle impostazioni di DNA Hub."""
    return {
        "profile": {
            "first_name": "Andrea",
            "last_name": "Di Napoli",
            "email": "andrea@dnainformatica.com",
            "role": "Super Admin",
            "status": "Account attivo",
            "avatar_text": "A",
            "password_hash": _hash_password(PASSWORD),
        },
        "appearance": {
            "theme": "dark",
            "accent": "blue",
            "compact_ui": False,
            "animations": True,
        },
        "preferences": {
            "default_tab": "dashboard",
            "stats_refresh_sec": 5,
            "table_page_size": 10,
            "confirm_destructive": True,
        },
        "company": {
            "name": "DNA Informatica",
            "vat": "",
            "city": "Pompei (NA), Italia",
            "hub_domain": "https://hub.dnainformatica.com",
            "support_email": "supporto@dnainformatica.com",
        },
        "locale": {
            "language": "it",
            "timezone": "Europe/Rome",
            "date_format": "DD/MM/YYYY",
        },
        "quick": {
            "maintenance_mode": False,
            "system_logging": True,
            "auto_config_backup": True,
            "email_notifications": True,
            "dark_theme": True,
        },
        "security": {
            "session_timeout_min": 120,
            "max_login_attempts": 5,
            "enforce_2fa": False,
            "ip_allowlist": "",
        },
        "notifications": {
            "notify_deploy": True,
            "notify_backup": True,
            "notify_service_down": True,
            "notify_ssl_expiry": True,
            "webhook_url": "",
            "cpu_alert_threshold": 85,
            "ram_alert_threshold": 90,
        },
        "maintenance": {
            "maintenance_message": "Aggiornamento infrastruttura DNA Hub in corso. Riprova tra pochi minuti.",
            "log_retention_days": 30,
        },
        "integrations": [
            {"id": "github", "name": "GitHub", "subtitle": "Repository & CI/CD", "connected": True, "api_key": "", "endpoint": "https://api.github.com", "icon": "fa-brands fa-github"},
            {"id": "supabase", "name": "Supabase", "subtitle": "Database & Auth cloud", "connected": True, "api_key": "", "endpoint": "", "icon": "fa-solid fa-bolt"},
            {"id": "aruba", "name": "Aruba Cloud", "subtitle": "VPS & Infrastruttura", "connected": True, "api_key": "", "endpoint": "", "icon": "fa-solid fa-cloud"},
            {"id": "openai", "name": "OpenAI (ChatGPT)", "subtitle": "Assistente & Automazioni AI", "connected": True, "api_key": "", "endpoint": "https://api.openai.com/v1", "icon": "fa-solid fa-robot"},
            {"id": "gemini", "name": "Google Gemini", "subtitle": "Analisi & Generazione AI", "connected": True, "api_key": "", "endpoint": "", "icon": "fa-solid fa-sparkles"},
            {"id": "deepseek", "name": "DeepSeek", "subtitle": "Modelli codice & reasoning", "connected": False, "api_key": "", "endpoint": "https://api.deepseek.com", "icon": "fa-solid fa-water"},
        ],
        "last_backup_at": "Automatico attivo",
    }


def _sanitize_settings_for_client(cfg: dict) -> dict:
    """Rimuove password_hash e indica solo se esiste una API key configurata."""
    out = copy.deepcopy(cfg)
    prof = out.get("profile") or {}
    prof.pop("password_hash", None)
    out["profile"] = prof

    for integ in out.get("integrations") or []:
        raw_key = integ.get("api_key") or ""
        integ["has_api_key"] = bool(raw_key.strip())
        integ["api_key"] = ""
    return out


def load_settings_store() -> dict:
    """Carica settings.json unendo eventuali nuove chiavi del default."""
    base = _default_settings()
    os.makedirs(BACKEND_DIR, exist_ok=True)
    if not os.path.exists(SETTINGS_FILE):
        with open(SETTINGS_FILE, "w", encoding="utf-8") as f:
            json.dump(base, f, indent=2, ensure_ascii=False)
        return base
    try:
        with open(SETTINGS_FILE, "r", encoding="utf-8") as f:
            saved = json.load(f)
        if isinstance(saved, dict):
            for k, v in saved.items():
                if isinstance(v, dict) and isinstance(base.get(k), dict):
                    base[k].update(v)
                else:
                    base[k] = v
    except Exception:
        pass
    return base


def save_settings_store(cfg: dict) -> None:
    """Salva settings.json su disco."""
    os.makedirs(BACKEND_DIR, exist_ok=True)
    with open(SETTINGS_FILE, "w", encoding="utf-8") as f:
        json.dump(cfg, f, indent=2, ensure_ascii=False)


class SaveSettingsRequest(BaseModel):
    profile: Optional[dict] = None
    appearance: Optional[dict] = None
    preferences: Optional[dict] = None
    company: Optional[dict] = None
    locale: Optional[dict] = None
    quick: Optional[dict] = None
    security: Optional[dict] = None
    notifications: Optional[dict] = None
    maintenance: Optional[dict] = None
    integrations: Optional[List[dict]] = None


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str


class UpdateIntegrationRequest(BaseModel):
    id: str
    connected: bool
    api_key: Optional[str] = None
    endpoint: Optional[str] = None


@app.get("/api/settings")
def get_settings():
    """Restituisce configurazione, KPI di sintesi e informazioni di sistema."""
    cfg = load_settings_store()
    integrations = cfg.get("integrations") or []
    connected_count = sum(1 for i in integrations if i.get("connected"))
    quick = cfg.get("quick") or {}
    sec = cfg.get("security") or {}

    security_active = int(sec.get("session_timeout_min") or 0) > 0 and not quick.get("maintenance_mode")
    config_complete = bool((cfg.get("profile") or {}).get("email")) and bool((cfg.get("company") or {}).get("name"))

    return {
        "settings": _sanitize_settings_for_client(cfg),
        "kpis": {
            "config_status": "Completa" if config_complete else "Da completare",
            "config_ok": config_complete,
            "security_status": "Attiva" if security_active else "Attenzione",
            "integrations_connected": connected_count,
            "integrations_total": len(integrations),
            "notifications_status": "Attive" if quick.get("email_notifications") else "Disattive",
            "backup_status": "Automatico" if quick.get("auto_config_backup") else "Manuale",
        },
        "system_info": {
            "hostname": os.uname().nodename if hasattr(os, "uname") else "Server-DNA",
            "base_dir": BASE_DIR,
            "backend_dir": BACKEND_DIR,
            "api_port": 8000,
            "python_version": sys.version.split()[0],
        },
    }


@app.post("/api/settings")
def save_settings(req: SaveSettingsRequest):
    """Aggiorna le sezioni inviate di settings.json ed esegue backup se abilitato."""
    cfg = load_settings_store()

    for section in ("profile", "appearance", "preferences", "company", "locale", "quick", "security", "notifications", "maintenance"):
        incoming = getattr(req, section)
        if isinstance(incoming, dict):
            current = cfg.get(section) or {}
            incoming_clean = {k: v for k, v in incoming.items() if k != "password_hash"}
            current.update(incoming_clean)
            cfg[section] = current

    prof = cfg.get("profile") or {}
    first = (prof.get("first_name") or "").strip()
    last = (prof.get("last_name") or "").strip()
    if first or last:
        prof["avatar_text"] = ((first[:1] + last[:1]) or first[:1] or "A").upper()
        cfg["profile"] = prof

    quick = cfg.get("quick") or {}
    app_cfg = cfg.get("appearance") or {}
    if "dark_theme" in quick:
        app_cfg["theme"] = "dark" if quick["dark_theme"] else "light"
    elif "theme" in app_cfg:
        quick["dark_theme"] = app_cfg["theme"] == "dark"
    cfg["quick"] = quick
    cfg["appearance"] = app_cfg

    if isinstance(req.integrations, list):
        existing_by_id = {i.get("id"): i for i in (cfg.get("integrations") or [])}
        for inc in req.integrations:
            iid = inc.get("id")
            if iid and iid in existing_by_id:
                target = existing_by_id[iid]
                if "connected" in inc:
                    target["connected"] = bool(inc["connected"])
                if "endpoint" in inc and inc["endpoint"] is not None:
                    target["endpoint"] = str(inc["endpoint"]).strip()
                if inc.get("api_key"):
                    target["api_key"] = str(inc["api_key"]).strip()

    save_settings_store(cfg)

    if quick.get("auto_config_backup"):
        os.makedirs(SETTINGS_BACKUP_DIR, exist_ok=True)
        snap_path = os.path.join(SETTINGS_BACKUP_DIR, "settings_latest.json")
        with open(snap_path, "w", encoding="utf-8") as f:
            json.dump(cfg, f, indent=2, ensure_ascii=False)
        cfg["last_backup_at"] = datetime.now().strftime("%d/%m/%Y %H:%M")
        save_settings_store(cfg)

    log_activity("settings", "Impostazioni di sistema aggiornate", "success")
    return {"status": "success", "message": "Impostazioni salvate con successo.", "settings": _sanitize_settings_for_client(cfg)}


@app.post("/api/settings/password")
def change_settings_password(req: ChangePasswordRequest):
    """Cambia la password salvata in settings.json verificando quella attuale."""
    if not req.new_password or len(req.new_password) < 6:
        raise HTTPException(status_code=400, detail="La nuova password deve avere almeno 6 caratteri.")

    cfg = load_settings_store()
    prof = cfg.get("profile") or {}
    current_hash = prof.get("password_hash") or _hash_password(PASSWORD)

    valid_current = (
        _hash_password(req.current_password) == current_hash
        or req.current_password == PASSWORD
    )
    if not valid_current:
        raise HTTPException(status_code=400, detail="Password attuale non corretta.")

    prof["password_hash"] = _hash_password(req.new_password)
    cfg["profile"] = prof
    save_settings_store(cfg)
    log_activity("settings", "Password account aggiornata", "success")
    return {"status": "success", "message": "Password aggiornata correttamente."}


@app.post("/api/settings/integrations/update")
def update_single_integration(req: UpdateIntegrationRequest):
    """Aggiorna connessione, endpoint o API key di una singola integrazione."""
    cfg = load_settings_store()
    for integ in cfg.get("integrations") or []:
        if integ.get("id") == req.id:
            integ["connected"] = bool(req.connected)
            if req.endpoint is not None:
                integ["endpoint"] = req.endpoint.strip()
            if req.api_key and req.api_key.strip():
                integ["api_key"] = req.api_key.strip()
            save_settings_store(cfg)
            log_activity("settings", f"Integrazione {integ.get('name')} aggiornata", "info")
            return {"status": "success", "message": f"Integrazione '{integ.get('name')}' salvata.", "settings": _sanitize_settings_for_client(cfg)}
    raise HTTPException(status_code=404, detail="Integrazione non trovata.")


@app.post("/api/settings/backup-now")
def backup_settings_now():
    """Crea uno snapshot immediato di impostazioni e file JSON principali."""
    os.makedirs(SETTINGS_BACKUP_DIR, exist_ok=True)
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    bundle = {
        "exported_at": datetime.now().isoformat(),
        "settings": load_settings_store(),
        "projects": load_json_list(PROJECTS_FILE, []),
        "services": load_json_list(SERVICES_FILE, []),
        "knowledge": load_json_list(KNOWLEDGE_FILE, []),
        "users_access": load_users_store(),
    }
    filename = f"dnahub_config_backup_{ts}.json"
    filepath = os.path.join(SETTINGS_BACKUP_DIR, filename)
    with open(filepath, "w", encoding="utf-8") as f:
        json.dump(bundle, f, indent=2, ensure_ascii=False)

    cfg = load_settings_store()
    cfg["last_backup_at"] = datetime.now().strftime("%d/%m/%Y %H:%M")
    save_settings_store(cfg)
    log_activity("backup", f"Backup configurazione creato – {filename}", "success")
    return {"status": "success", "message": f"Backup salvato: {filename}", "filename": filename}


@app.post("/api/settings/reset")
def reset_settings_default():
    """Ripristina settings.json ai valori predefiniti."""
    fresh = _default_settings()
    save_settings_store(fresh)
    log_activity("settings", "Impostazioni ripristinate ai valori predefiniti", "warning")
    return {"status": "success", "message": "Impostazioni ripristinate.", "settings": _sanitize_settings_for_client(fresh)}


# --- ENDPOINT AGGIUNTIVI PROGETTI E VPS ---
@app.get("/api/projects/timeline")
def get_projects_timeline():
    """Timeline globale delle attività dei progetti."""
    items = load_json_list(ACTIVITIES_FILE, [])
    return {"items": items, "total": len(items)}


@app.get("/api/projects/repositories")
def get_projects_repositories():
    """Elenco dei progetti con il loro repository."""
    projects = load_projects()
    repos = [
        {
            "id": p.get("id"),
            "name": p.get("name", ""),
            "repository": p.get("repository", ""),
            "status": p.get("status", ""),
            "last_deploy": p.get("last_deploy", "Mai"),
        }
        for p in projects
    ]
    return {"repositories": repos, "total": len(repos)}


@app.get("/api/projects/documentation")
def get_projects_documentation():
    """Elenco dei progetti con la loro documentazione disponibile."""
    projects = load_projects()
    docs = []
    for p in projects:
        doc_file = get_project_doc_path(p)
        docs.append({
            "id": p.get("id"),
            "name": p.get("name", ""),
            "doc_path": doc_file,
            "exists": os.path.exists(doc_file),
            "status": p.get("status", ""),
        })
    return {"documents": docs, "total": len(docs)}


@app.get("/api/vps/processes")
def get_vps_processes():
    """Elenco dei processi attivi sulla VPS, ordinati per CPU."""
    if psutil is None:
        return {"processes": [], "total": 0}
    try:
        procs = []
        for p in psutil.process_iter(["pid", "name", "username", "cpu_percent", "memory_percent", "status"]):
            try:
                info = p.info
                if info.get("cpu_percent") is None:
                    info["cpu_percent"] = 0.0
                if info.get("memory_percent") is None:
                    info["memory_percent"] = 0.0
                procs.append(info)
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                continue
        procs.sort(key=lambda x: x.get("cpu_percent", 0), reverse=True)
        return {"processes": procs[:50], "total": len(procs)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore lettura processi: {str(e)}")


@app.get("/api/vps/monitoring")
def get_vps_monitoring():
    """Statistiche avanzate di monitoraggio del VPS."""
    if psutil is None:
        raise HTTPException(status_code=500, detail="psutil non installato.")
    try:
        cpu = psutil.cpu_percent(interval=0.5, percpu=True)
        ram = psutil.virtual_memory()
        disk = psutil.disk_usage("/")
        net = psutil.net_io_counters()
        boot_time = datetime.fromtimestamp(psutil.boot_time()).strftime("%d/%m/%Y %H:%M")
        return {
            "cpu_per_core": cpu,
            "cpu_avg": round(sum(cpu) / len(cpu), 2) if cpu else 0,
            "ram_percent": ram.percent,
            "ram_used_gb": round(ram.used / (1024**3), 2),
            "ram_total_gb": round(ram.total / (1024**3), 2),
            "disk_percent": disk.percent,
            "disk_used_gb": round(disk.used / (1024**3), 2),
            "disk_total_gb": round(disk.total / (1024**3), 2),
            "net_sent_mb": round(net.bytes_sent / (1024**2), 2),
            "net_recv_mb": round(net.bytes_recv / (1024**2), 2),
            "boot_time": boot_time,
            "load_avg": list(os.getloadavg()) if hasattr(os, "getloadavg") else [0, 0, 0],
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore monitoraggio: {str(e)}")


@app.get("/api/vps/automations")
def get_vps_automations():
    """Elenco delle automazioni attive (cron jobs + systemd timers)."""
    automations = []

    try:
        res = subprocess.run(["crontab", "-l"], capture_output=True, text=True, timeout=5)
        if res.returncode == 0 and res.stdout.strip():
            for line in res.stdout.strip().splitlines():
                if line.strip() and not line.strip().startswith("#"):
                    parts = line.split()
                    automations.append({
                        "type": "cron",
                        "user": "root",
                        "schedule": parts[0:5],
                        "command": " ".join(parts[5:]),
                        "raw": line,
                    })
    except Exception:
        pass

    try:
        res = subprocess.run(
            ["systemctl", "list-timers", "--no-pager", "--no-legend"],
            capture_output=True,
            text=True,
            timeout=5,
        )
        if res.returncode == 0 and res.stdout.strip():
            for line in res.stdout.strip().splitlines():
                parts = line.split()
                if len(parts) >= 5:
                    automations.append({
                        "type": "systemd_timer",
                        "schedule": " ".join(parts[:2]),
                        "unit": parts[-1],
                        "raw": line,
                    })
    except Exception:
        pass

    return {"automations": automations, "total": len(automations)}


def _default_vps_settings() -> dict:
    return {
        "hostname": os.uname().nodename if hasattr(os, "uname") else "Server-DNA",
        "ip_address": "",
        "provider": "Aruba Cloud",
        "os_version": "Ubuntu 22.04 LTS",
        "ssh_port": 22,
        "auto_updates": True,
        "firewall_enabled": True,
        "fail2ban_enabled": True,
        "swap_size_mb": 2048,
        "timezone": "Europe/Rome",
    }


@app.get("/api/vps/settings")
def get_vps_settings():
    """Restituisce le impostazioni base del VPS."""
    os.makedirs(BACKEND_DIR, exist_ok=True)
    if not os.path.exists(VPS_SETTINGS_FILE):
        data = _default_vps_settings()
        with open(VPS_SETTINGS_FILE, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
        return data
    try:
        with open(VPS_SETTINGS_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return _default_vps_settings()


class VpsSettingsRequest(BaseModel):
    hostname: Optional[str] = None
    ip_address: Optional[str] = None
    provider: Optional[str] = None
    os_version: Optional[str] = None
    ssh_port: Optional[int] = None
    auto_updates: Optional[bool] = None
    firewall_enabled: Optional[bool] = None
    fail2ban_enabled: Optional[bool] = None
    swap_size_mb: Optional[int] = None
    timezone: Optional[str] = None


@app.post("/api/vps/settings")
def save_vps_settings(req: VpsSettingsRequest):
    """Salva le impostazioni base del VPS."""
    current = get_vps_settings()
    for field, value in req.model_dump(exclude_none=True).items():
        current[field] = value
    with open(VPS_SETTINGS_FILE, "w", encoding="utf-8") as f:
        json.dump(current, f, indent=2, ensure_ascii=False)
    log_activity("vps", "Impostazioni VPS aggiornate", "info")
    return {"status": "success", "message": "Impostazioni VPS salvate.", "settings": current}


# --- LOGIN ---
class LoginRequest(BaseModel):
    username: str
    password: str


@app.post("/api/login")
async def login(req: LoginRequest):
    """Autentica l'utente amministratore e restituisce il token di sessione."""
    cfg = load_settings_store()
    stored_hash = (cfg.get("profile") or {}).get("password_hash")
    valid_pass = (
        (_hash_password(req.password) == stored_hash) if stored_hash else (req.password == PASSWORD)
    ) or (req.password == PASSWORD)

    if req.username == USERNAME and valid_pass:
        return {"status": "success", "token": "logged_in_secret_token", "message": "Login effettuato."}
    raise HTTPException(status_code=401, detail="Credenziali non valide.")


@app.get("/api/check-auth")
async def check_auth(request: Request):
    """Verifica la validità del bearer token inviato nell'header Authorization."""
    auth_header = request.headers.get("Authorization")
    if auth_header == "Bearer logged_in_secret_token":
        return {"authenticated": True}
    return {"authenticated": False}
    
# --- BIDI_HUB_SYNC_START ---
import urllib.request as _hu, json as _hj
def _forward_to_web_v2(payload: dict, origin: str | None = None) -> None:
    if origin == "dna_web": return
    try:
        req = _hu.Request("http://127.0.0.1:8002/api/internal/sync/project", data=_hj.dumps(payload).encode(), headers={"Content-Type": "application/json", "X-Sync-Origin": "dna_hub"}, method="POST")
        _hu.urlopen(req, timeout=2.0).close()
    except Exception: pass
# --- BIDI_HUB_SYNC_END ---
