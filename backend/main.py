from fastapi import FastAPI, HTTPException, Request, Response, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel
import psutil
import subprocess
import os
import shutil

app = FastAPI(title="DNA Hub API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def read_root():
    return {"message": "Benvenuto nel backend di DNA Hub"}

@app.get("/api/stats")
def get_system_stats():
    cpu = psutil.cpu_percent(interval=0.5)
    ram = psutil.virtual_memory()
    disk = psutil.disk_usage('/')
    return {
        "cpu_percent": cpu,
        "ram_used_gb": round(ram.used / (1024**3), 2),
        "ram_total_gb": round(ram.total / (1024**3), 2),
        "ram_percent": ram.percent,
        "disk_used_gb": round(disk.used / (1024**3), 2),
        "disk_total_gb": round(disk.total / (1024**3), 2),
        "disk_percent": disk.percent
    }

class CommandRequest(BaseModel):
    command: str

@app.post("/api/terminal")
def execute_command(req: CommandRequest):
    try:
        result = subprocess.run(req.command, shell=True, capture_output=True, text=True, timeout=10)
        output = result.stdout if result.stdout else result.stderr
        return {"output": output}
    except subprocess.TimeoutExpired:
        return {"output": "Errore: Comando scaduto."}
    except Exception as e:
        return {"output": f"Errore: {str(e)}"}

BASE_DIR = "/var/www"

def safe_path(path: str):
    full_path = os.path.abspath(os.path.join(BASE_DIR, path))
    if not full_path.startswith(BASE_DIR):
        raise HTTPException(status_code=403, detail="Accesso negato.")
    return full_path

@app.get("/api/files")
def list_files(path: str = ""):
    target_path = safe_path(path)
    try:
        items = []
        for entry in os.scandir(target_path):
            stat = entry.stat()
            items.append({
                "name": entry.name,
                "is_dir": entry.is_dir(),
                "size": stat.st_size if not entry.is_dir() else 0,
                "modified": stat.st_mtime
            })
        items.sort(key=lambda x: (not x['is_dir'], x['name'].lower()))
        return {"files": items, "current_path": path}
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Percorso non trovato.")

@app.get("/api/file-content")
def get_file_content(path: str):
    target_path = safe_path(path)
    if not os.path.isfile(target_path):
        raise HTTPException(status_code=400, detail="Non è un file.")
    ext = os.path.splitext(target_path)[1].lower()
    if ext in ['.jpg', '.jpeg', '.png', '.gif', '.zip', '.pdf', '.exe', '.tar', '.gz', '.mp4', '.mp3']:
        raise HTTPException(status_code=400, detail="Questo è un file binario. Non può essere aperto come testo.")
    try:
        with open(target_path, 'r', encoding='utf-8') as f:
            content = f.read()
        return {"content": content}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore di lettura: {str(e)}")

class SaveFileRequest(BaseModel):
    path: str
    content: str

@app.post("/api/save-file")
def save_file_content(req: SaveFileRequest):
    target_path = safe_path(req.path)
    try:
        with open(target_path, 'w', encoding='utf-8') as f:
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
    target_path = safe_path(os.path.join(req.path, req.name))
    try:
        if req.is_dir:
            os.makedirs(target_path, exist_ok=True)
        else:
            with open(target_path, 'w') as f:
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
    try:
        if os.path.isdir(target_path):
            shutil.rmtree(target_path)
        else:
            os.remove(target_path)
        return {"status": "success", "message": "Eliminato."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore: {str(e)}")

@app.post("/api/upload")
async def upload_file(file: UploadFile = File(...), path: str = Form("")):
    try:
        target_dir = safe_path(path)
        file_location = os.path.join(target_dir, file.filename)
        with open(file_location, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        return {"status": "success", "message": f"File '{file.filename}' caricato."}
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
    allowed_services = ["nginx", "pm2-root", "postgresql"]
    if req.service_name not in allowed_services:
        raise HTTPException(status_code=403, detail="Servizio non autorizzato.")
    if req.action not in ["restart", "stop", "start"]:
        raise HTTPException(status_code=400, detail="Azione non valida.")
    try:
        result = subprocess.run(["sudo", "systemctl", req.action, req.service_name], capture_output=True, text=True, timeout=15)
        if result.returncode == 0:
            return {"status": "success", "message": f"Servizio {req.service_name} {req.action} eseguito."}
        else:
            return {"status": "error", "message": result.stderr}
    except Exception as e:
        return {"status": "error", "message": str(e)}

class ActionRequest(BaseModel):
    action: str

@app.post("/api/quick-actions")
def quick_actions(req: ActionRequest):
    commands = {
        "reboot": ["sudo", "reboot"],
        "clear_cache": ["sudo", "apt-get", "clean"],
        "backup": ["sudo", "tar", "-czf", "/root/backup_dna_hub.tar.gz", "/var/www/sala_di_controllo/dna_hub"],
        "update": ["sudo", "apt-get", "update"]
    }
    if req.action not in commands:
        raise HTTPException(status_code=400, detail="Azione non valida.")
    try:
        result = subprocess.run(commands[req.action], capture_output=True, text=True, timeout=60)
        if result.returncode == 0:
            # Se il comando produce output, mostralo, altrimenti messaggio generico
            msg = result.stdout if result.stdout.strip() else f"Azione '{req.action}' completata con successo."
            return {"status": "success", "message": msg}
        else:
            return {"status": "error", "message": result.stderr}
    except subprocess.TimeoutExpired:
        return {"status": "error", "message": "Operazione troppo lunga (Timeout)."}
    except Exception as e:
        return {"status": "error", "message": str(e)}

import json

PROJECTS_FILE = "/var/www/sala_di_controllo/dna_hub/backend/projects.json"

@app.get("/api/projects")
def get_projects():
    try:
        with open(PROJECTS_FILE, 'r', encoding='utf-8') as f:
            data = json.load(f)
        return data
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore lettura progetti: {str(e)}")

@app.get("/api/projects/stats")
def get_projects_stats():
    try:
        with open(PROJECTS_FILE, 'r', encoding='utf-8') as f:
            projects = json.load(f)
        
        total = len(projects)
        online = sum(1 for p in projects if p['status'] == 'Online')
        developing = sum(1 for p in projects if p['status'] == 'In Sviluppo')
        paused = sum(1 for p in projects if p['status'] == 'In Pausa')
        
        return {
            "total": total,
            "online": online,
            "developing": developing,
            "paused": paused,
            "active_services": 6  # Placeholder, in futuro leggeremo i servizi reali
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore: {str(e)}")





import json

PROJECTS_FILE = "/var/www/sala_di_controllo/dna_hub/backend/projects.json"

@app.get("/api/projects")
def get_projects():
    try:
        with open(PROJECTS_FILE, 'r', encoding='utf-8') as f:
            data = json.load(f)
        return data
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore lettura progetti: {str(e)}")

@app.get("/api/projects/stats")
def get_projects_stats():
    try:
        with open(PROJECTS_FILE, 'r', encoding='utf-8') as f:
            projects = json.load(f)
        
        total = len(projects)
        online = sum(1 for p in projects if p['status'] == 'Online')
        developing = sum(1 for p in projects if p['status'] == 'In Sviluppo')
        paused = sum(1 for p in projects if p['status'] == 'In Pausa')
        
        return {
            "total": total,
            "online": online,
            "developing": developing,
            "paused": paused,
            "active_services": 6
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore: {str(e)}")




class NewProjectRequest(BaseModel):
    name: str
    client: str
    domain: str
    path: str
    stack: list[str]
    notes: str
    status: str

@app.post("/api/projects")
def create_project(req: NewProjectRequest):
    try:
        with open(PROJECTS_FILE, 'r', encoding='utf-8') as f:
            projects = json.load(f)
        
        # Genera un ID univoco (es. "nuovo-progetto")
        project_id = req.name.lower().replace(" ", "-")
        
        # Controlla se esiste già
        if any(p['id'] == project_id for p in projects):
            raise HTTPException(status_code=400, detail="Esiste già un progetto con questo nome.")
        
        new_project = {
            "id": project_id,
            "name": req.name,
            "client": req.client,
            "domain": req.domain,
            "status": req.status,
            "stack": req.stack,
            "path": req.path,
            "repository": "",
            "database": "Nessuno",
            "ssl_status": "Attivo",
            "last_deploy": "Mai",
            "last_backup": "Nessuno",
            "modules": { "vps": True, "deploy": False, "database": False, "log": False, "backup": False, "documentation": False },
            "notes": req.notes
        }
        
        projects.append(new_project)
        
        with open(PROJECTS_FILE, 'w', encoding='utf-8') as f:
            json.dump(projects, f, indent=2)
        
        return {"status": "success", "message": f"Progetto '{req.name}' creato con successo!"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore: {str(e)}")


class DeleteProjectRequest(BaseModel):
    project_id: str

@app.post("/api/projects/delete")
def delete_project(req: DeleteProjectRequest):
    try:
        with open(PROJECTS_FILE, 'r', encoding='utf-8') as f:
            projects = json.load(f)
        
        # Cerca e rimuovi il progetto con l'ID specificato
        original_length = len(projects)
        projects = [p for p in projects if p['id'] != req.project_id]
        
        if len(projects) == original_length:
            raise HTTPException(status_code=404, detail="Progetto non trovato.")
        
        with open(PROJECTS_FILE, 'w', encoding='utf-8') as f:
            json.dump(projects, f, indent=2)
        
        return {"status": "success", "message": "Progetto eliminato con successo."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore: {str(e)}")


class DeleteProjectRequest(BaseModel):
    project_id: str

@app.post("/api/projects/delete")
def delete_project(req: DeleteProjectRequest):
    try:
        with open(PROJECTS_FILE, 'r', encoding='utf-8') as f:
            projects = json.load(f)
        
        # Cerca e rimuovi il progetto con l'ID specificato
        original_length = len(projects)
        projects = [p for p in projects if p['id'] != req.project_id]
        
        if len(projects) == original_length:
            raise HTTPException(status_code=404, detail="Progetto non trovato.")
        
        with open(PROJECTS_FILE, 'w', encoding='utf-8') as f:
            json.dump(projects, f, indent=2)
        
        return {"status": "success", "message": "Progetto eliminato con successo."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore: {str(e)}")




class UpdateProjectRequest(BaseModel):
    project_id: str
    name: str
    client: str
    domain: str
    path: str
    stack: list[str]
    notes: str
    status: str

@app.post("/api/projects/update")
def update_project(req: UpdateProjectRequest):
    try:
        with open(PROJECTS_FILE, 'r', encoding='utf-8') as f:
            projects = json.load(f)
        
        # Trova il progetto da aggiornare
        project_found = False
        for p in projects:
            if p['id'] == req.project_id:
                p['name'] = req.name
                p['client'] = req.client
                p['domain'] = req.domain
                p['path'] = req.path
                p['stack'] = req.stack
                p['notes'] = req.notes
                p['status'] = req.status
                project_found = True
                break
        
        if not project_found:
            raise HTTPException(status_code=404, detail="Progetto non trovato.")
        
        with open(PROJECTS_FILE, 'w', encoding='utf-8') as f:
            json.dump(projects, f, indent=2)
        
        return {"status": "success", "message": f"Progetto '{req.name}' aggiornato con successo!"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore: {str(e)}")






class UpdateProjectRequest(BaseModel):
    project_id: str
    name: str
    client: str
    domain: str
    path: str
    stack: list[str]
    notes: str
    status: str

@app.post("/api/projects/update")
def update_project(req: UpdateProjectRequest):
    try:
        with open(PROJECTS_FILE, 'r', encoding='utf-8') as f:
            projects = json.load(f)
        
        # Trova il progetto da aggiornare
        project_found = False
        for p in projects:
            if p['id'] == req.project_id:
                p['name'] = req.name
                p['client'] = req.client
                p['domain'] = req.domain
                p['path'] = req.path
                p['stack'] = req.stack
                p['notes'] = req.notes
                p['status'] = req.status
                project_found = True
                break
        
        if not project_found:
            raise HTTPException(status_code=404, detail="Progetto non trovato.")
        
        with open(PROJECTS_FILE, 'w', encoding='utf-8') as f:
            json.dump(projects, f, indent=2)
        
        return {"status": "success", "message": f"Progetto '{req.name}' aggiornato con successo!"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore: {str(e)}")











































































# --- LOGIN ---
USERNAME = "admin"
PASSWORD = "DnaHub2026#Aruba"

class LoginRequest(BaseModel):
    username: str
    password: str

@app.post("/api/login")
async def login(req: LoginRequest):
    if req.username == USERNAME and req.password == PASSWORD:
        # Restituiamo un token semplice (in produzione, usa JWT!)
        return {"status": "success", "token": "logged_in_secret_token", "message": "Login effettuato."}
    else:
        raise HTTPException(status_code=401, detail="Credenziali non valide.")

@app.get("/api/check-auth")
async def check_auth(request: Request):
    # Controlliamo l'header Authorization (inviato dal frontend)
    auth_header = request.headers.get("Authorization")
    if auth_header == "Bearer logged_in_secret_token":
        return {"authenticated": True}
    return {"authenticated": False}


