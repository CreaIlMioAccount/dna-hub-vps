from fastapi import FastAPI, HTTPException, Request, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel
import psutil
import subprocess
import os
import shutil
import json
import re
from datetime import datetime

app = FastAPI(title="DNA Hub API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- CONFIGURAZIONE ---
BASE_DIR = "/var/www"
BACKEND_DIR = "/var/www/sala_di_controllo/dna_hub/backend"
PROJECTS_FILE = os.path.join(BACKEND_DIR, "projects.json")
ACTIVITIES_FILE = os.path.join(BACKEND_DIR, "activities.json")
SERVICES_FILE = os.path.join(BACKEND_DIR, "services.json")
BACKUP_DIR = "/root"

# Inizializza il contatore CPU di psutil al primo avvio
psutil.cpu_percent(interval=None)


def load_json_list(filepath: str, default_data: list | None = None) -> list:
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    fallback = json.loads(json.dumps(default_data)) if default_data is not None else []
    if not os.path.exists(filepath):
        with open(filepath, "w", encoding="utf-8") as f:
            json.dump(fallback, f, indent=2, ensure_ascii=False)
        return json.loads(json.dumps(fallback))
    try:
        with open(filepath, "r", encoding="utf-8") as f:
            data = json.load(f)
            return data if isinstance(data, list) else json.loads(json.dumps(fallback))
    except Exception:
        return json.loads(json.dumps(fallback))


def save_json_list(filepath: str, data: list) -> None:
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    with open(filepath, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)


def load_projects() -> list:
    return load_json_list(PROJECTS_FILE, [])


def save_projects(projects: list) -> None:
    save_json_list(PROJECTS_FILE, projects)


def log_activity(action_type: str, title: str, status: str = "success") -> None:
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
    clean_rel = path.lstrip("/\\") if path else ""
    full_path = os.path.abspath(os.path.join(root, clean_rel))
    root_abs = os.path.abspath(root)
    if full_path != root_abs and not full_path.startswith(root_abs + os.sep):
        raise HTTPException(status_code=403, detail="Accesso negato.")
    return full_path


def slugify_id(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return slug or "progetto"


# --- API BASE ---
@app.get("/")
def read_root():
    return {"message": "Benvenuto nel backend di DNA Hub"}


# --- API STATISTICHE ---
@app.get("/api/stats")
def get_system_stats():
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
    if not req.command.strip():
        return {"output": ""}
    try:
        result = subprocess.run(
            req.command,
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
    target_path = safe_path(req.path)
    try:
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
    if not req.name or "/" in req.name or "\\" in req.name:
        raise HTTPException(status_code=400, detail="Nome non valido.")
    target_path = safe_path(os.path.join(req.path, req.name))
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
    target_path = safe_path(os.path.join(req.path, req.name))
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
    try:
        target_dir = safe_path(path)
        os.makedirs(target_dir, exist_ok=True)
        safe_filename = os.path.basename(file.filename or "upload.bin")
        file_location = os.path.join(target_dir, safe_filename)
        with open(file_location, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        return {"status": "success", "message": f"File '{safe_filename}' caricato."}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore di upload: {str(e)}")


@app.get("/api/download")
def download_file(path: str):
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
    old_path = safe_path(os.path.join(req.path, req.old_name))
    new_path = safe_path(os.path.join(req.path, req.new_name))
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
    if req.action not in ["restart", "stop", "start", "reload"]:
        raise HTTPException(status_code=400, detail="Azione non valida.")
    if not re.match(r"^[a-zA-Z0-9_.-]+$", req.service_name):
        raise HTTPException(status_code=400, detail="Nome servizio non valido.")
    try:
        result = subprocess.run(
            ["sudo", "systemctl", req.action, req.service_name],
            capture_output=True,
            text=True,
            timeout=15,
        )
        if result.returncode == 0:
            log_activity("service", f"Servizio {req.service_name}: {req.action} eseguito", "success")
            return {"status": "success", "message": f"Servizio {req.service_name} {req.action} eseguito."}
        return {"status": "error", "message": result.stderr or "Errore systemctl."}
    except Exception as e:
        return {"status": "error", "message": str(e)}


class ActionRequest(BaseModel):
    action: str


@app.post("/api/quick-actions")
def quick_actions(req: ActionRequest):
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
    items = load_json_list(ACTIVITIES_FILE, [])
    return items[:limit] if limit else items


# --- API PROGETTI ---
@app.get("/api/projects")
def get_projects():
    try:
        return load_projects()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore lettura progetti: {str(e)}")


@app.get("/api/projects/stats")
def get_projects_stats():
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
    client: str
    domain: str
    path: str
    stack: list[str]
    notes: str = ""
    status: str = "In Sviluppo"


@app.post("/api/projects")
def create_project(req: NewProjectRequest):
    projects = load_projects()
    project_id = slugify_id(req.name)

    if any(p["id"] == project_id for p in projects):
        raise HTTPException(status_code=400, detail="Esiste già un progetto con questo nome.")

    project_path = req.path.strip()
    if project_path:
        validated_path = (
            safe_path(project_path, root=BASE_DIR)
            if project_path.startswith(BASE_DIR)
            else os.path.abspath(project_path)
        )
        try:
            os.makedirs(validated_path, exist_ok=True)
            project_path = validated_path
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Impossibile creare la cartella: {str(e)}")

    new_project = {
        "id": project_id,
        "name": req.name,
        "client": req.client,
        "domain": req.domain,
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
    log_activity("create", f"Nuovo progetto creato – {req.name}", "info")
    return {
        "status": "success",
        "message": f"Progetto '{req.name}' creato con successo! Cartella: {project_path}",
    }


class DeleteProjectRequest(BaseModel):
    project_id: str


@app.post("/api/projects/delete")
def delete_project(req: DeleteProjectRequest):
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
    return {"status": "success", "message": msg}


class UpdateProjectRequest(BaseModel):
    project_id: str
    name: str
    client: str
    domain: str
    path: str
    stack: list[str]
    notes: str = ""
    status: str


@app.post("/api/projects/update")
def update_project(req: UpdateProjectRequest):
    projects = load_projects()
    project_found = False
    for p in projects:
        if p["id"] == req.project_id:
            p["name"] = req.name
            p["client"] = req.client
            p["domain"] = req.domain
            p["path"] = req.path
            p["stack"] = req.stack
            p["notes"] = req.notes
            p["status"] = req.status
            project_found = True
            break

    if not project_found:
        raise HTTPException(status_code=404, detail="Progetto non trovato.")

    save_projects(projects)
    log_activity("update", f"Progetto aggiornato – {req.name}", "info")
    return {"status": "success", "message": f"Progetto '{req.name}' aggiornato con successo!"}


# --- AZIONI RAPIDE PROGETTI ---
class ProjectActionRequest(BaseModel):
    project_id: str


@app.post("/api/projects/deploy")
def deploy_project(req: ProjectActionRequest):
    projects = load_projects()
    project = next((p for p in projects if p["id"] == req.project_id), None)
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato.")

    path = project.get("path")
    if not path or not os.path.isdir(path):
        raise HTTPException(status_code=400, detail="Percorso del progetto non valido.")

    try:
        result = subprocess.run(
            ["git", "-C", path, "pull"],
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
    projects = load_projects()
    project = next((p for p in projects if p["id"] == req.project_id), None)
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato.")

    path = project.get("path")
    if not path or not os.path.isdir(path):
        raise HTTPException(status_code=400, detail="Percorso del progetto non valido.")

    try:
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        filename = os.path.join(BACKUP_DIR, f"backup_{req.project_id}_{timestamp}.tar.gz")
        result = subprocess.run(
            ["sudo", "tar", "-czf", filename, path],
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
    content: str | None = None


def get_project_doc_path(project: dict) -> str:
    proj_path = project.get("path")
    if proj_path and os.path.isdir(proj_path):
        for candidate in ["README.md", "DOCUMENTAZIONE.md", "docs.md"]:
            full = os.path.join(proj_path, candidate)
            if os.path.isfile(full):
                return full
        return os.path.join(proj_path, "DOCUMENTAZIONE.md")

    docs_dir = os.path.join(BACKEND_DIR, "docs")
    os.makedirs(docs_dir, exist_ok=True)
    return os.path.join(docs_dir, f"{project['id']}.md")


@app.post("/api/projects/docs")
def get_project_docs(req: DocsRequest):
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


# --- LOGIN ---
USERNAME = "admin"
PASSWORD = "DnaHub2026#Aruba"


class LoginRequest(BaseModel):
    username: str
    password: str


@app.post("/api/login")
async def login(req: LoginRequest):
    if req.username == USERNAME and req.password == PASSWORD:
        return {"status": "success", "token": "logged_in_secret_token", "message": "Login effettuato."}
    raise HTTPException(status_code=401, detail="Credenziali non valide.")


@app.get("/api/check-auth")
async def check_auth(request: Request):
    auth_header = request.headers.get("Authorization")
    if auth_header == "Bearer logged_in_secret_token":
        return {"authenticated": True}
    return {"authenticated": False}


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
    return load_json_list(SERVICES_FILE, DEFAULT_SERVICES_DATA)


def save_services_config(items: list) -> None:
    save_json_list(SERVICES_FILE, items)


def inspect_systemd_service(item: dict) -> dict:
    unit = item["service_name"]
    is_active = False
    uptime_str = "Non attivo"
    ram_mb = 0
    cpu_pct = 0
    version_str = item.get("version", "N/D")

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
    items = load_services_config()
    new_id = slugify_id(req.name)
    if any(s["id"] == new_id for s in items):
        new_id = f"{new_id}-{int(datetime.now().timestamp())}"

    new_item = {
        "id": new_id,
        "service_name": req.service_name.strip(),
        "name": req.name.strip(),
        "description": req.description.strip(),
        "category": req.category.strip(),
        "port": req.port.strip() or "—",
        "config": req.config.strip() or f"/etc/{req.service_name.strip()}/{req.service_name.strip()}.conf",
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
    action: str  # restart, stop, start, reload


@app.post("/api/services/control")
def control_service(req: ServiceControlRequest):
    if req.action not in ["restart", "stop", "start", "reload"]:
        raise HTTPException(status_code=400, detail="Azione non valida.")
    if not re.match(r"^[a-zA-Z0-9_.-]+$", req.service_name):
        raise HTTPException(status_code=400, detail="Nome servizio non valido.")

    try:
        res = subprocess.run(
            ["sudo", "systemctl", req.action, req.service_name],
            capture_output=True,
            text=True,
            timeout=20,
        )
        if res.returncode == 0:
            log_activity("service", f"Servizio {req.service_name}: {req.action} eseguito", "success")
            return {"status": "success", "message": f"Servizio '{req.service_name}' ({req.action}) completato."}
        log_activity("service", f"Errore {req.action} su {req.service_name}", "warning")
        return {"status": "error", "message": res.stderr or "Errore systemctl."}
    except Exception as e:
        return {"status": "error", "message": str(e)}


class ServiceLogsRequest(BaseModel):
    service_name: str
    lines: int = 40


@app.post("/api/services/logs")
def get_service_logs(req: ServiceLogsRequest):
    if not re.match(r"^[a-zA-Z0-9_.-]+$", req.service_name):
        raise HTTPException(status_code=400, detail="Nome servizio non valido.")
    try:
        res = subprocess.run(
            ["sudo", "journalctl", "-u", req.service_name, "-n", str(req.lines), "--no-pager"],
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
    path = req.config_path.strip()
    if not path or not os.path.exists(path):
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
    path = req.config_path.strip()
    if not path or os.path.isdir(path):
        raise HTTPException(status_code=400, detail="Percorso file non valido.")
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
    plugin: str = "nginx"  # "nginx" oppure "certonly"


class DeleteSslRequest(BaseModel):
    cert_name: str
    revoke: bool = False


def _is_valid_domain_or_cert_name(value: str) -> bool:
    return bool(re.match(r"^[a-zA-Z0-9.-]+$", value)) and ".." not in value


@app.get("/api/services/ssl")
def list_ssl_certificates():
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
    domain = req.domain.strip().lower()
    if not domain or not _is_valid_domain_or_cert_name(domain):
        return {"status": "error", "message": "Dominio non valido.", "output": ""}

    cmd = ["sudo", "certbot"]
    if req.plugin == "certonly":
        cmd += ["certonly", "--nginx", "-d", domain, "--non-interactive", "--agree-tos"]
    else:
        cmd += ["--nginx", "-d", domain, "--non-interactive", "--agree-tos", "--redirect"]

    if req.email.strip():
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
    cert_name = req.cert_name.strip()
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
KNOWLEDGE_FILE = os.path.join(BACKEND_DIR, "knowledge.json")
KNOWLEDGE_ATTACHMENTS_DIR = os.path.join(BACKEND_DIR, "knowledge_attachments")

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
    return load_json_list(KNOWLEDGE_FILE, DEFAULT_KNOWLEDGE_DATA)


def save_knowledge_items(items: list) -> None:
    save_json_list(KNOWLEDGE_FILE, items)


class KnowledgeItemPayload(BaseModel):
    id: str | None = None
    title: str
    summary: str = ""
    content: str = ""
    category: str = "Documentazione"
    top_tab: str = "Knowledge Base"
    type: str = "Procedura"
    project: str = "Generale"
    status: str = "Pubblicato"
    author: str = "Andrea"
    tags: list[str] = []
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
    items = load_knowledge_items()
    filtered = []

    q_clean = q.strip().lower()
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
    items = load_knowledge_items()
    for it in items:
        if it["id"] == req.id:
            it["starred"] = not bool(it.get("starred"))
            save_knowledge_items(items)
            return {"status": "success", "starred": it["starred"], "item": it}
    raise HTTPException(status_code=404, detail="Contenuto non trovato.")


@app.post("/api/knowledge/delete")
def delete_knowledge_item(req: KnowledgeIdRequest):
    items = load_knowledge_items()
    target = next((it for it in items if it["id"] == req.id), None)
    if not target:
        raise HTTPException(status_code=404, detail="Contenuto non trovato.")

    att_folder = os.path.join(KNOWLEDGE_ATTACHMENTS_DIR, req.id)
    if os.path.isdir(att_folder):
        shutil.rmtree(att_folder, ignore_errors=True)

    updated = [it for it in items if it["id"] != req.id]
    save_knowledge_items(updated)
    log_activity("knowledge", f"Eliminato contenuto Knowledge – {target['title']}", "warning")
    return {"status": "success", "message": f"'{target['title']}' eliminato."}


@app.post("/api/knowledge/attachments/upload")
async def upload_knowledge_attachment(item_id: str = Form(...), file: UploadFile = File(...)):
    items = load_knowledge_items()
    target = next((it for it in items if it["id"] == item_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="Contenuto non trovato.")

    safe_name = os.path.basename(file.filename or "allegato.bin")
    item_dir = os.path.join(KNOWLEDGE_ATTACHMENTS_DIR, item_id)
    os.makedirs(item_dir, exist_ok=True)
    disk_path = os.path.join(item_dir, safe_name)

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
    safe_item_id = re.sub(r"[^a-zA-Z0-9_-]", "", item_id)
    safe_name = os.path.basename(name)
    full_path = os.path.abspath(os.path.join(KNOWLEDGE_ATTACHMENTS_DIR, safe_item_id, safe_name))
    root_abs = os.path.abspath(KNOWLEDGE_ATTACHMENTS_DIR)
    if not full_path.startswith(root_abs + os.sep) or not os.path.isfile(full_path):
        raise HTTPException(status_code=404, detail="Allegato non trovato.")
    return FileResponse(full_path, filename=safe_name)


class DeleteAttachmentRequest(BaseModel):
    item_id: str
    name: str


@app.post("/api/knowledge/attachments/delete")
def delete_knowledge_attachment(req: DeleteAttachmentRequest):
    items = load_knowledge_items()
    target = next((it for it in items if it["id"] == req.item_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="Contenuto non trovato.")

    safe_name = os.path.basename(req.name)
    safe_item_id = re.sub(r"[^a-zA-Z0-9_-]", "", req.item_id)
    full_path = os.path.abspath(os.path.join(KNOWLEDGE_ATTACHMENTS_DIR, safe_item_id, safe_name))
    root_abs = os.path.abspath(KNOWLEDGE_ATTACHMENTS_DIR)
    if full_path.startswith(root_abs + os.sep) and os.path.isfile(full_path):
        os.remove(full_path)

    target["attachments"] = [a for a in target.get("attachments", []) if a.get("name") != safe_name]
    save_knowledge_items(items)
    return {"status": "success", "message": "Allegato rimosso.", "item": target}