import json
import socket
import ssl
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from urllib.request import Request, urlopen

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_FILE = BASE_DIR / "backend" / "data" / "domains.json"
FRONTEND_DIR = BASE_DIR / "frontend"

app = FastAPI(title="DNA Web API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class DomainCreate(BaseModel):
    name: str
    domain: str
    provider: str = "Aruba"
    hosting: str = "VPS Aruba"
    vps: str = "VPS 01 - Aruba"
    repo: str = "dna-web"
    expires_at: str = "2027-12-31"
    status: str = "Online"
    ssl_valid: bool = True
    dns_status: str = "Configurato"


def load_store() -> dict:
    if not DATA_FILE.exists():
        return {"domains": [], "activities": []}
    with open(DATA_FILE, "r", encoding="utf-8") as f:
        return json.load(f)


def save_store(data: dict) -> None:
    DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(DATA_FILE, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)


def compute_days_left(expires_at: str) -> int:
    try:
        dt = datetime.strptime(expires_at, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        now = datetime.now(timezone.utc)
        return max(0, (dt - now).days)
    except Exception:
        return 365


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "dna_web", "port": 8002}


@app.get("/api/domains")
def list_domains(filter_type: str = "all", q: str = ""):
    store = load_store()
    domains = store.get("domains", [])
    for d in domains:
        d["days_left"] = compute_days_left(d.get("expires_at", "2027-12-31"))

    total = len(domains)
    online_count = sum(1 for d in domains if d.get("status") == "Online")
    offline_count = sum(1 for d in domains if d.get("status") != "Online")
    ssl_valid_count = sum(1 for d in domains if d.get("ssl_valid"))
    expiring_count = sum(1 for d in domains if 0 < d.get("days_left", 999) <= 45)
    expired_count = sum(1 for d in domains if d.get("days_left", 999) <= 0)

    filtered = domains
    if filter_type == "online":
        filtered = [d for d in filtered if d.get("status") == "Online"]
    elif filter_type == "offline":
        filtered = [d for d in filtered if d.get("status") != "Online"]
    elif filter_type == "expiring":
        filtered = [d for d in filtered if 0 < d.get("days_left", 999) <= 45]

    if q.strip():
        needle = q.strip().lower()
        filtered = [
            d for d in filtered
            if needle in d.get("name", "").lower()
            or needle in d.get("domain", "").lower()
            or needle in d.get("provider", "").lower()
            or needle in d.get("hosting", "").lower()
        ]

    return {
        "kpis": {
            "total": total,
            "online": online_count,
            "offline": offline_count,
            "ssl_valid": ssl_valid_count,
            "expiring": expiring_count,
            "expired": expired_count,
        },
        "domains": filtered,
        "activities": store.get("activities", [])[:8],
    }


@app.post("/api/domains")
def add_domain(payload: DomainCreate):
    store = load_store()
    domains = store.get("domains", [])
    next_id = max([d.get("id", 0) for d in domains], default=0) + 1
    new_dom = {
        "id": next_id,
        "name": payload.name.strip(),
        "domain": payload.domain.strip().lower(),
        "provider": payload.provider.strip(),
        "hosting": payload.hosting.strip(),
        "vps": payload.vps.strip(),
        "repo": payload.repo.strip(),
        "ssl_valid": payload.ssl_valid,
        "ssl_issuer": "Let's Encrypt",
        "expires_at": payload.expires_at,
        "days_left": compute_days_left(payload.expires_at),
        "status": payload.status,
        "dns_status": payload.dns_status,
        "dns_records": [{"type": "A", "host": payload.domain.split(".")[0], "value": "VPS 01"}],
        "architecture": ["Internet", f"Provider ({payload.provider})", "DNS", payload.vps, "Nginx", "DNA Web"],
    }
    domains.append(new_dom)
    store["domains"] = domains
    store.setdefault("activities", []).insert(0, {
        "title": "Nuovo dominio aggiunto",
        "target": new_dom["domain"],
        "time": "Adesso",
        "kind": "add",
    })
    save_store(store)
    return new_dom


@app.delete("/api/domains/{domain_id}")
def delete_domain(domain_id: int):
    store = load_store()
    domains = store.get("domains", [])
    target = next((d for d in domains if d.get("id") == domain_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="Dominio non trovato")
    store["domains"] = [d for d in domains if d.get("id") != domain_id]
    store.setdefault("activities", []).insert(0, {
        "title": "Dominio rimosso",
        "target": target.get("domain", ""),
        "time": "Adesso",
        "kind": "info",
    })
    save_store(store)
    return {"deleted": domain_id}


@app.get("/api/domains/{domain_id}/check")
def check_domain(domain_id: int):
    store = load_store()
    dom = next((d for d in store.get("domains", []) if d.get("id") == domain_id), None)
    if not dom:
        raise HTTPException(status_code=404, detail="Dominio non trovato")

    host = dom["domain"]
    resolved_ip: Optional[str] = None
    http_code: Optional[int] = None
    ssl_ok = False

    try:
        resolved_ip = socket.gethostbyname(host)
    except Exception:
        resolved_ip = None

    for scheme in ("https", "http"):
        try:
            req = Request(f"{scheme}://{host}", headers={"User-Agent": "DNA-Web/0.1"})
            with urlopen(req, timeout=4) as resp:
                http_code = resp.status
                if scheme == "https":
                    ssl_ok = True
                break
        except Exception:
            continue

    dom["status"] = "Online" if (resolved_ip and http_code) else ("Online" if resolved_ip else "Offline")
    dom["ssl_valid"] = ssl_ok
    if resolved_ip:
        dom["dns_status"] = f"Configurato ({resolved_ip})"

    store.setdefault("activities", []).insert(0, {
        "title": "Verifica dominio completata",
        "target": f"{host} ({dom['status']})",
        "time": "Adesso",
        "kind": "ok",
    })
    save_store(store)
    return {"domain": dom, "resolved_ip": resolved_ip, "http_code": http_code, "ssl_ok": ssl_ok}


if FRONTEND_DIR.exists():
    app.mount("/static", StaticFiles(directory=FRONTEND_DIR), name="static")


@app.get("/")
def root():
    return FileResponse(FRONTEND_DIR / "index.html")
