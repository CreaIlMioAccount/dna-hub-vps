from fastapi import Header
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
def add_domain(payload: DomainCreate, x_sync_origin: str | None = Header(default=None)):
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
    _slug = _hub_v2_slug(new_dom.get("domain") or new_dom.get("name") or "")
    if _slug:
        _forward_to_hub_v2("POST", "/api/projects", {
            "id": _slug,
            "name": new_dom.get("name") or new_dom.get("domain"),
            "domain": new_dom.get("domain"),
            "status": new_dom.get("status") or "Online",
            "ssl_status": "Attivo" if new_dom.get("ssl_valid", True) else "Scaduto",
            "provider": new_dom.get("provider") or "VPS",
        })
    return new_dom


@app.delete("/api/domains/{domain_id}")
def delete_domain(domain_id: int, x_sync_origin: str | None = Header(default=None)):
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
    _del_slug = _hub_v2_slug(target.get("domain") or str(domain_id))
    if _del_slug:
        _forward_to_hub_v2("DELETE", f"/api/projects/{urllib.parse.quote(_del_slug)}")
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
# --- MODULI COMPLETI DNA WEB (SEO, ANALYTICS, PERFORMANCE, SICUREZZA, SOCIAL, AI INSIGHTS) ---
import json
from pathlib import Path
from datetime import datetime
from fastapi import Body

MODULES_FILE = Path(__file__).resolve().parent / "data" / "dna_web_modules.json"

def default_modules_data() -> dict:
    now_str = datetime.now().strftime("%d/%m/%Y %H:%M")
    return {
        "updated_at": now_str,
        "analytics": {
            "kpis": {
                "visitors_today": "1.245",
                "visitors_delta": "↑ +12%",
                "sessions": "1.892",
                "sessions_delta": "↑ +9%",
                "pageviews": "5.438",
                "pageviews_delta": "↑ +16%",
                "avg_time": "3m 42s",
                "avg_time_delta": "↑ +8%"
            },
            "sites": [
                {
                    "id": "dna-informatica",
                    "name": "DNA Informatica",
                    "badge": "N",
                    "domain": "dnainformatica.com",
                    "status": "Online",
                    "visitors": 842,
                    "sessions": 1123,
                    "pages": 3488,
                    "bounce": "28,4%",
                    "avg_time": "3m 42s",
                    "trend": "↑ +12%",
                    "trend_ok": True,
                    "updated": now_str,
                    "panel_visitors": "1.245",
                    "panel_sessions": "1.892",
                    "panel_pageviews": "5.438",
                    "panel_bounce": "28,4%",
                    "pages_per_session": "2,87",
                    "sources": {"google": "72,1%", "direct": "14,3%", "social": "9,2%", "referral": "4,4%"},
                    "devices": {"desktop": "58,0%", "mobile": "37,0%", "tablet": "5,0%"},
                    "top_pages": [
                        ["/ (Home)", "1.842", 100],
                        ["/servizi", "972", 53],
                        ["/contatti", "611", 33],
                        ["/chi-siamo", "488", 26],
                        ["/progetti", "356", 19]
                    ],
                    "countries": [
                        ["🇮🇹 Italia", "83,1%", 83],
                        ["🇩🇪 Germania", "7,0%", 18],
                        ["🇫🇷 Francia", "5,0%", 14],
                        ["🌐 Altri", "4,9%", 13]
                    ]
                },
                {
                    "id": "dna-hub",
                    "name": "DNA Hub",
                    "badge": "H",
                    "domain": "hub.dnainformatica.com",
                    "status": "Online",
                    "visitors": 217,
                    "sessions": 331,
                    "pages": 987,
                    "bounce": "31,2%",
                    "avg_time": "2m 58s",
                    "trend": "↗ +8%",
                    "trend_ok": True,
                    "updated": now_str,
                    "panel_visitors": "217",
                    "panel_sessions": "331",
                    "panel_pageviews": "987",
                    "panel_bounce": "31,2%",
                    "pages_per_session": "2,98",
                    "sources": {"google": "18,0%", "direct": "69,5%", "social": "6,5%", "referral": "6,0%"},
                    "devices": {"desktop": "76,0%", "mobile": "21,0%", "tablet": "3,0%"},
                    "top_pages": [
                        ["/dashboard", "412", 100],
                        ["/vps", "268", 65],
                        ["/dna-web", "184", 45],
                        ["/progetti", "79", 19],
                        ["/impostazioni", "44", 11]
                    ],
                    "countries": [
                        ["🇮🇹 Italia", "94,2%", 94],
                        ["🇩🇪 Germania", "2,8%", 10],
                        ["🇫🇷 Francia", "1,6%", 8],
                        ["🌐 Altri", "1,4%", 6]
                    ]
                },
                {
                    "id": "archivio-libri",
                    "name": "Archivio Libri",
                    "badge": "A",
                    "domain": "archivio-libri.dnainformatica.com",
                    "status": "Online",
                    "visitors": 145,
                    "sessions": 268,
                    "pages": 702,
                    "bounce": "34,1%",
                    "avg_time": "2m 37s",
                    "trend": "↑ +15%",
                    "trend_ok": True,
                    "updated": now_str,
                    "panel_visitors": "145",
                    "panel_sessions": "268",
                    "panel_pageviews": "702",
                    "panel_bounce": "34,1%",
                    "pages_per_session": "2,62",
                    "sources": {"google": "64,0%", "direct": "22,0%", "social": "8,5%", "referral": "5,5%"},
                    "devices": {"desktop": "52,0%", "mobile": "41,0%", "tablet": "7,0%"},
                    "top_pages": [
                        ["/catalogo", "294", 100],
                        ["/autori", "188", 64],
                        ["/novita", "112", 38],
                        ["/ricerca", "68", 23],
                        ["/info", "40", 14]
                    ],
                    "countries": [
                        ["🇮🇹 Italia", "88,5%", 88],
                        ["🇨🇭 Svizzera", "5,2%", 14],
                        ["🇫🇷 Francia", "3,3%", 10],
                        ["🌐 Altri", "3,0%", 9]
                    ]
                },
                {
                    "id": "la-pompeiana-2",
                    "name": "La Pompeiana 2",
                    "badge": "L",
                    "domain": "lapompeiana2.it",
                    "status": "Online",
                    "visitors": 91,
                    "sessions": 157,
                    "pages": 684,
                    "bounce": "39,8%",
                    "avg_time": "2m 11s",
                    "trend": "↓ -6%",
                    "trend_ok": False,
                    "updated": now_str,
                    "panel_visitors": "91",
                    "panel_sessions": "157",
                    "panel_pageviews": "684",
                    "panel_bounce": "39,8%",
                    "pages_per_session": "4,35",
                    "sources": {"google": "59,0%", "direct": "19,0%", "social": "17,5%", "referral": "4,5%"},
                    "devices": {"desktop": "34,0%", "mobile": "61,0%", "tablet": "5,0%"},
                    "top_pages": [
                        ["/ (Home)", "260", 100],
                        ["/menu", "195", 75],
                        ["/prenota", "114", 44],
                        ["/dove-siamo", "72", 28],
                        ["/galleria", "43", 17]
                    ],
                    "countries": [
                        ["🇮🇹 Italia", "79,0%", 79],
                        ["🇬🇧 Regno Unito", "8,5%", 18],
                        ["🇩🇪 Germania", "6,5%", 14],
                        ["🌐 Altri", "6,0%", 12]
                    ]
                }
            ]
        },
        "performance": {
            "sites": [
                {
                    "id": "dna-informatica",
                    "name": "DNA Informatica",
                    "badge": "N",
                    "domain": "dnainformatica.com",
                    "status": "Ottimo",
                    "status_cls": "online",
                    "speed": 92,
                    "mobile": 89,
                    "desktop": 95,
                    "load_time": "1.2 s",
                    "load_detail": "1.2 secondi",
                    "trend": "up",
                    "last_check": now_str,
                    "stability": "Ottima",
                    "responsiveness": "Ottima",
                    "fcp": "0.8 s",
                    "cls": "0.02",
                    "slow_pages": [
                        {"path": "/servizi", "time": "2.8 s", "badge_cls": "err"},
                        {"path": "/portfolio", "time": "2.4 s", "badge_cls": "warn"},
                        {"path": "/contatti", "time": "2.1 s", "badge_cls": "warn"}
                    ]
                },
                {
                    "id": "dna-hub",
                    "name": "DNA Hub",
                    "badge": "H",
                    "domain": "hub.dnainformatica.com",
                    "status": "Ottimo",
                    "status_cls": "online",
                    "speed": 94,
                    "mobile": 91,
                    "desktop": 97,
                    "load_time": "0.9 s",
                    "load_detail": "0.9 secondi",
                    "trend": "up",
                    "last_check": now_str,
                    "stability": "Ottima",
                    "responsiveness": "Ottima",
                    "fcp": "0.6 s",
                    "cls": "0.01",
                    "slow_pages": [
                        {"path": "/vps", "time": "1.6 s", "badge_cls": "warn"},
                        {"path": "/dashboard", "time": "1.3 s", "badge_cls": "ok"},
                        {"path": "/log", "time": "1.1 s", "badge_cls": "ok"}
                    ]
                },
                {
                    "id": "archivio-libri",
                    "name": "Archivio Libri",
                    "badge": "A",
                    "domain": "archivio-libri.dnainformatica.com",
                    "status": "Buono",
                    "status_cls": "provider",
                    "speed": 85,
                    "mobile": 81,
                    "desktop": 90,
                    "load_time": "1.8 s",
                    "load_detail": "1.8 secondi",
                    "trend": "up",
                    "last_check": now_str,
                    "stability": "Buona",
                    "responsiveness": "Ottima",
                    "fcp": "1.1 s",
                    "cls": "0.04",
                    "slow_pages": [
                        {"path": "/catalogo", "time": "2.5 s", "badge_cls": "warn"},
                        {"path": "/scheda-libro", "time": "2.1 s", "badge_cls": "warn"},
                        {"path": "/ricerca", "time": "1.9 s", "badge_cls": "warn"}
                    ]
                },
                {
                    "id": "la-pompeiana-2",
                    "name": "La Pompeiana 2",
                    "badge": "L",
                    "domain": "lapompeiana2.it",
                    "status": "Da migliorare",
                    "status_cls": "offline",
                    "speed": 78,
                    "mobile": 75,
                    "desktop": 82,
                    "load_time": "2.3 s",
                    "load_detail": "2.3 secondi",
                    "trend": "down",
                    "last_check": now_str,
                    "stability": "Da migliorare",
                    "responsiveness": "Buona",
                    "fcp": "1.5 s",
                    "cls": "0.08",
                    "slow_pages": [
                        {"path": "/menu", "time": "3.1 s", "badge_cls": "err"},
                        {"path": "/galleria", "time": "2.7 s", "badge_cls": "err"},
                        {"path": "/prenota", "time": "2.2 s", "badge_cls": "warn"}
                    ]
                },
                {
                    "id": "area-clienti",
                    "name": "Area Clienti",
                    "badge": "C",
                    "domain": "clienti.dnainformatica.com",
                    "status": "Ottimo",
                    "status_cls": "online",
                    "speed": 91,
                    "mobile": 88,
                    "desktop": 94,
                    "load_time": "1.3 s",
                    "load_detail": "1.3 secondi",
                    "trend": "up",
                    "last_check": now_str,
                    "stability": "Ottima",
                    "responsiveness": "Ottima",
                    "fcp": "0.8 s",
                    "cls": "0.02",
                    "slow_pages": [
                        {"path": "/fatture", "time": "1.9 s", "badge_cls": "warn"},
                        {"path": "/ticket", "time": "1.5 s", "badge_cls": "ok"},
                        {"path": "/profilo", "time": "1.2 s", "badge_cls": "ok"}
                    ]
                },
                {
                    "id": "web-hub",
                    "name": "DNA Web Suite",
                    "badge": "W",
                    "domain": "web.hub.dnainformatica.com",
                    "status": "Ottimo",
                    "status_cls": "online",
                    "speed": 95,
                    "mobile": 92,
                    "desktop": 98,
                    "load_time": "0.8 s",
                    "load_detail": "0.8 secondi",
                    "trend": "up",
                    "last_check": now_str,
                    "stability": "Ottima",
                    "responsiveness": "Ottima",
                    "fcp": "0.5 s",
                    "cls": "0.01",
                    "slow_pages": [
                        {"path": "/analytics", "time": "1.2 s", "badge_cls": "ok"},
                        {"path": "/seo", "time": "1.0 s", "badge_cls": "ok"},
                        {"path": "/domini", "time": "0.9 s", "badge_cls": "ok"}
                    ]
                },
                {
                    "id": "cdn-assets",
                    "name": "CDN & Static Assets",
                    "badge": "S",
                    "domain": "static.dnainformatica.com",
                    "status": "Ottimo",
                    "status_cls": "online",
                    "speed": 97,
                    "mobile": 95,
                    "desktop": 99,
                    "load_time": "0.5 s",
                    "load_detail": "0.5 secondi",
                    "trend": "up",
                    "last_check": now_str,
                    "stability": "Ottima",
                    "responsiveness": "Ottima",
                    "fcp": "0.3 s",
                    "cls": "0.00",
                    "slow_pages": [
                        {"path": "/media/hero.webp", "time": "0.7 s", "badge_cls": "ok"},
                        {"path": "/bundles/main.js", "time": "0.6 s", "badge_cls": "ok"},
                        {"path": "/fonts/inter.woff2", "time": "0.4 s", "badge_cls": "ok"}
                    ]
                },
                {
                    "id": "api-gateway",
                    "name": "DNA API Gateway",
                    "badge": "G",
                    "domain": "api.dnainformatica.com",
                    "status": "Ottimo",
                    "status_cls": "online",
                    "speed": 93,
                    "mobile": 90,
                    "desktop": 96,
                    "load_time": "1.0 s",
                    "load_detail": "1.0 secondi",
                    "trend": "up",
                    "last_check": now_str,
                    "stability": "Ottima",
                    "responsiveness": "Ottima",
                    "fcp": "0.7 s",
                    "cls": "0.01",
                    "slow_pages": [
                        {"path": "/v1/reports", "time": "1.4 s", "badge_cls": "ok"},
                        {"path": "/v1/domains", "time": "0.9 s", "badge_cls": "ok"},
                        {"path": "/v1/health", "time": "0.2 s", "badge_cls": "ok"}
                    ]
                }
            ]
        },
        "sicurezza": {
            "score": 92,
            "ssl_valid": 8,
            "backups_active": 7,
            "dns_secure": 8,
            "alerts_count": 2,
            "sites": [
                {"id": "dna-informatica", "name": "DNA Informatica", "badge": "N", "domain": "dnainformatica.com", "ssl_ok": True, "ssl_days": 74, "backup_ok": True, "dns_ok": True, "protection": 94, "status": "Protetto", "status_cls": "online"},
                {"id": "dna-hub", "name": "DNA Hub", "badge": "H", "domain": "hub.dnainformatica.com", "ssl_ok": True, "ssl_days": 82, "backup_ok": True, "dns_ok": True, "protection": 96, "status": "Protetto", "status_cls": "online"},
                {"id": "archivio-libri", "name": "Archivio Libri", "badge": "A", "domain": "archivio-libri.dnainformatica.com", "ssl_ok": True, "ssl_days": 65, "backup_ok": True, "dns_ok": True, "protection": 89, "status": "Protetto", "status_cls": "online"},
                {"id": "la-pompeiana-2", "name": "La Pompeiana 2", "badge": "L", "domain": "lapompeiana2.it", "ssl_ok": True, "ssl_days": 12, "backup_ok": False, "dns_ok": True, "protection": 74, "status": "Attenzione", "status_cls": "offline"},
                {"id": "area-clienti", "name": "Area Clienti", "badge": "C", "domain": "clienti.dnainformatica.com", "ssl_ok": True, "ssl_days": 71, "backup_ok": True, "dns_ok": True, "protection": 91, "status": "Protetto", "status_cls": "online"},
                {"id": "web-hub", "name": "DNA Web Suite", "badge": "W", "domain": "web.hub.dnainformatica.com", "ssl_ok": True, "ssl_days": 85, "backup_ok": True, "dns_ok": True, "protection": 95, "status": "Protetto", "status_cls": "online"},
                {"id": "cdn-assets", "name": "CDN & Static Assets", "badge": "S", "domain": "static.dnainformatica.com", "ssl_ok": True, "ssl_days": 79, "backup_ok": True, "dns_ok": True, "protection": 93, "status": "Protetto", "status_cls": "online"},
                {"id": "api-gateway", "name": "DNA API Gateway", "badge": "G", "domain": "api.dnainformatica.com", "ssl_ok": True, "ssl_days": 81, "backup_ok": True, "dns_ok": True, "protection": 95, "status": "Protetto", "status_cls": "online"}
            ],
            "activities": [
                {"type": "ok", "title": "SSL verificato", "sub": "dnainformatica.com – Certificato valido.", "time": "Oggi, 10:24"},
                {"type": "ok", "title": "Backup completato", "sub": "hub.dnainformatica.com – Backup automatico.", "time": "Oggi, 07:30"},
                {"type": "info", "title": "Record DNS aggiornato", "sub": "archivio-libri.dnainformatica.com – Configurazione aggiornata.", "time": "Ieri, 18:12"},
                {"type": "ok", "title": "Controllo sicurezza completato", "sub": "Scansione pianificata su tutti i siti.", "time": "Ieri, 08:00"}
            ]
        },
        "social": {
            "followers_total": "12.845",
            "followers_delta": "↗ +287",
            "engagement_avg": "8,4%",
            "engagement_delta": "↗ +1,2%",
            "growth_monthly": "+2,3%"
        },
        "ai_logs": []
    }

def load_modules_store() -> dict:
    if not MODULES_FILE.exists():
        data = default_modules_data()
        save_modules_store(data)
        return data
    try:
        return json.loads(MODULES_FILE.read_text(encoding="utf-8"))
    except Exception:
        data = default_modules_data()
        save_modules_store(data)
        return data

def save_modules_store(data: dict) -> None:
    MODULES_FILE.parent.mkdir(parents=True, exist_ok=True)
    MODULES_FILE.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

@app.get("/api/modules")
def get_modules():
    return load_modules_store()


def _probe_host_live(host: str, timeout: float = 2.5) -> dict:
    """Verifica DNS, latenza HTTP/HTTPS reale e scadenza certificato TLS se presente."""
    import ssl, time
    from datetime import datetime, timezone

    result = {
        "reachable": False,
        "http_code": None,
        "latency_ms": None,
        "ssl_valid": False,
        "ssl_days": None,
    }
    if not host:
        return result

    t0 = time.perf_counter()
    for scheme in ("https", "http"):
        try:
            req = Request(f"{scheme}://{host}", headers={"User-Agent": "DNA-Web/0.2"})
            with urlopen(req, timeout=timeout) as resp:
                result["http_code"] = resp.status
                result["latency_ms"] = max(1, round((time.perf_counter() - t0) * 1000))
                result["reachable"] = True
                if scheme == "https":
                    result["ssl_valid"] = True
                break
        except Exception:
            continue

    try:
        ctx = ssl.create_default_context()
        with socket.create_connection((host, 443), timeout=timeout) as sock:
            with ctx.wrap_socket(sock, server_hostname=host) as ssock:
                cert = ssock.getpeercert()
                not_after = cert.get("notAfter") if cert else None
                if not_after:
                    exp_dt = datetime.strptime(not_after, "%b %d %H:%M:%S %Y %Z").replace(tzinfo=timezone.utc)
                    days_left = (exp_dt - datetime.now(timezone.utc)).days
                    result["ssl_days"] = days_left
                    result["ssl_valid"] = days_left >= 0
                    result["reachable"] = True
    except Exception:
        pass

    return result


@app.post("/api/modules/refresh")
def refresh_modules(payload: dict = Body(default={})):
    data = load_modules_store()
    now_str = datetime.now().strftime("%d/%m/%Y %H:%M")
    data["updated_at"] = now_str

    for s in data.get("analytics", {}).get("sites", []):
        s["updated"] = now_str

    probes_cache = {}
    def get_probe(host: str) -> dict:
        if host not in probes_cache:
            probes_cache[host] = _probe_host_live(host, timeout=2.5)
        return probes_cache[host]

    perf_sites = data.get("performance", {}).get("sites", [])
    for s in perf_sites:
        s["last_check"] = now_str
        host = s.get("domain", "").strip()
        if host:
            pr = get_probe(host)
            if pr["latency_ms"] is not None:
                s["latency_ms"] = pr["latency_ms"]
                est_sec = round(max(0.35, min(4.5, (pr["latency_ms"] / 1000.0) * 3.2 + 0.35)), 1)
                s["load_time"] = f"{est_sec} s"
                s["load_detail"] = f"{est_sec} secondi (latenza {pr['latency_ms']} ms)"
            if not pr["reachable"] and s.get("status") == "Online":
                s["status"] = "Degradato"

    sec = data.setdefault("sicurezza", {})
    sec_sites = sec.get("sites", [])
    for s in sec_sites:
        host = s.get("domain", "").strip()
        if host:
            pr = get_probe(host)
            if pr["ssl_days"] is not None:
                s["ssl_days"] = pr["ssl_days"]
                s["ssl_ok"] = pr["ssl_valid"]

    if sec_sites:
        generated_alerts = []
        for s in sec_sites:
            days = s.get("ssl_days", 90)
            dom = s.get("domain", s.get("name", ""))
            if isinstance(days, (int, float)) and days <= 20:
                generated_alerts.append({
                    "level": "warn",
                    "badge": f"{int(days)} giorni",
                    "title": "SSL in scadenza",
                    "desc": f"Il certificato di {dom} scade tra {int(days)} giorni."
                })
            if not s.get("backup_ok"):
                generated_alerts.append({
                    "level": "crit",
                    "badge": "Critico",
                    "title": "Backup non attivo",
                    "desc": f"Nessun backup configurato per {dom}."
                })
        sec["alerts"] = generated_alerts
        sec["backups_active"] = sum(1 for s in sec_sites if s.get("backup_ok"))
        sec["alerts_count"] = len(generated_alerts)
        sec["score"] = round(
            sum(s.get("protection", 90) for s in sec_sites) / max(1, len(sec_sites))
        )

    sec.setdefault("activities", []).insert(0, {
        "type": "ok",
        "title": "Scansione live completata",
        "sub": f"Controllati {len(probes_cache)} host reali (HTTP/TLS/latenza).",
        "time": "Adesso"
    })
    sec["activities"] = sec["activities"][:6]
    # Allinea anche gli stati principali dei domini nello store principale
    domain_store = load_store()
    dom_updated = False
    for dom in domain_store.get("domains", []):
        host = (dom.get("domain") or "").strip()
        if host and host in probes_cache:
            pr = probes_cache[host]
            dom["status"] = "Online" if pr.get("reachable") else "Offline"
            dom["ssl_valid"] = bool(pr.get("ssl_valid"))
            dom["last_check"] = now_str
            dom_updated = True
    if dom_updated:
        domain_store.setdefault("activities", []).insert(0, {
            "title": "Allineamento domini da scansione live",
            "target": f"{len(probes_cache)} host verificati",
            "time": "Adesso",
            "kind": "ok",
        })
        domain_store["activities"] = domain_store["activities"][:20]
        save_store(domain_store)

    # Registra sintesi operativa in ai_logs basata sui dati live
    latencies = [v["latency_ms"] for v in probes_cache.values() if isinstance(v.get("latency_ms"), (int, float))]
    min_lat = min(latencies) if latencies else None
    max_lat = max(latencies) if latencies else None
    alerts_cnt = sec.get("alerts_count", 0)
    summary_label = (
        f"Check live: {len(probes_cache)} host"
        + (f" ({min_lat}-{max_lat} ms)" if min_lat is not None and max_lat is not None else "")
        + f", avvisi sicurezza: {alerts_cnt}"
    )
    data.setdefault("ai_logs", []).insert(0, {"label": summary_label, "at": now_str})
    data["ai_logs"] = data["ai_logs"][:10]

    save_modules_store(data)
    return {"status": "ok", "updated_at": now_str, "probed_hosts": probes_cache, "data": data}

@app.post("/api/sicurezza/{site_id}/fix")
def fix_site_security(site_id: str, payload: dict = Body(default={})):
    action = payload.get("action", "all")
    data = load_modules_store()
    sec = data.setdefault("sicurezza", {})
    target = None
    for s in sec.get("sites", []):
        if s["id"] == site_id:
            target = s
            if action in ("backup", "all"):
                s["backup_ok"] = True
            if action in ("ssl", "all"):
                s["ssl_ok"] = True
                s["ssl_days"] = 90
            if s.get("ssl_ok") and s.get("backup_ok") and s.get("dns_ok") and s.get("ssl_days", 90) > 20:
                s["protection"] = max(s.get("protection", 85), 92)
                s["status"] = "Protetto"
                s["status_cls"] = "online"
            break
    if target:
        active_backups = sum(1 for s in sec.get("sites", []) if s.get("backup_ok"))
        alerts = sum(1 for s in sec.get("sites", []) if (not s.get("backup_ok")) or s.get("ssl_days", 90) <= 20)
        avg_prot = round(sum(s.get("protection", 90) for s in sec.get("sites", [])) / max(1, len(sec.get("sites", []))))
        sec["backups_active"] = active_backups
        sec["alerts_count"] = alerts
        sec["score"] = avg_prot
        sec.setdefault("activities", []).insert(0, {
            "type": "ok",
            "title": f"Intervento sicurezza ({action.upper()})",
            "sub": f"{target['domain']} – Configurazione messa in sicurezza.",
            "time": "Adesso"
        })
        sec["activities"] = sec["activities"][:6]
        save_modules_store(data)
    return {"status": "ok", "data": data}

@app.post("/api/ai-insights/action")
def execute_ai_action(payload: dict = Body(default={})):
    label = str(payload.get("label", "Azione AI"))
    data = load_modules_store()
    now_str = datetime.now().strftime("%d/%m/%Y %H:%M")
    data.setdefault("ai_logs", []).insert(0, {"label": label, "at": now_str})
    data["ai_logs"] = data["ai_logs"][:10]
    save_modules_store(data)
    return {"status": "ok", "label": label, "at": now_str}


import urllib.request
import urllib.error


def _hub_v2_slug(domain_or_id: str) -> str:
    return "".join(ch if ch.isalnum() or ch == "-" else "-" for ch in str(domain_or_id).strip().lower()).strip("-")


def _forward_to_hub_v2(method: str, path: str, payload: dict | None = None, origin: str = "dna_web") -> None:
    if origin == "dna_hub": return
    url = f"http://127.0.0.1:8000{path}"
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = (
        {"Content-Type": "application/json", "Accept": "application/json"}
        if payload is not None
        else {"Accept": "application/json"}
    )
    try:
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        with urllib.request.urlopen(req, timeout=2.0):
            pass
    except Exception:
        pass


def _fetch_hub_json(path: str, timeout: float = 2.0):
    url = f"http://127.0.0.1:8000{path}"
    try:
        req = urllib.request.Request(url, headers={"Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status == 200:
                return json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None
    return None


@app.get("/api/hub/sync")
def sync_from_dna_hub():
    projects = _fetch_hub_json("/api/projects") or []
    settings_payload = _fetch_hub_json("/api/settings") or {}
    vps_settings = _fetch_hub_json("/api/vps/settings") or {}
    hub_settings = settings_payload.get("settings", {}) if isinstance(settings_payload, dict) else {}

    synced_domains = []
    for idx, proj in enumerate(projects, start=1):
        if not isinstance(proj, dict):
            continue
        dom = (proj.get("domain") or "").strip()
        if not dom:
            continue
        synced_domains.append({
            "id": proj.get("id") or f"hub-{idx}",
            "name": proj.get("name") or dom,
            "domain": dom,
            "provider": vps_settings.get("provider") or "VPS",
            "status": proj.get("status") or "Online",
            "ssl_status": proj.get("ssl_status") or "Attivo",
            "last_deploy": proj.get("last_deploy") or "",
            "last_backup": proj.get("last_backup") or "",
            "source": "dna_hub",
        })

    return {
        "status": "ok",
        "hub_reachable": bool(projects or hub_settings or vps_settings),
        "theme": hub_settings.get("appearance") or hub_settings,
        "company": hub_settings.get("company", {}),
        "locale": hub_settings.get("locale", {}),
        "vps_settings": vps_settings,
        "projects": projects,
        "domains_from_hub": synced_domains,
    }

# --- BIDI_WEB_SYNC_START ---
class HubProjectSyncPayload(BaseModel):
    action: str = "upsert"
    id: str = ""
    name: str = ""
    domain: str = ""
    status: str = "Online"
    ssl_status: str = "Attivo"
    provider: str = "VPS"

@app.post("/api/internal/sync/project")
def sync_project_to_domain(payload: HubProjectSyncPayload, x_sync_origin: str | None = Header(default=None)):
    store = load_store()
    domains = store.get("domains", [])
    t_slug = _hub_v2_slug(payload.domain or payload.name or payload.id)
    t_dom = (payload.domain or "").strip().lower()
    m = lambda d: bool((t_dom and (d.get("domain") or "").strip().lower() == t_dom) or (t_slug and _hub_v2_slug((d.get("domain") or d.get("name") or str(d.get("id", ""))) ) == t_slug))
    if payload.action == "delete":
        store["domains"] = [d for d in domains if not m(d)]
        save_store(store)
        return {"status": "ok", "action": "delete"}
    ex = next((d for d in domains if m(d)), None)
    cd = t_dom or (f"{t_slug}.local" if t_slug else "progetto.local")
    cn = (payload.name or cd).strip()
    if ex:
        ex.update({"name": cn, "domain": cd, "status": payload.status or ex.get("status", "Online")})
    else:
        nid = max([d.get("id", 0) for d in domains if isinstance(d.get("id"), int)], default=0) + 1
        domains.append({"id": nid, "name": cn, "domain": cd, "provider": payload.provider or "VPS", "hosting": "VPS", "vps": "VPS 01", "repo": "", "ssl_valid": True, "ssl_issuer": "Let's Encrypt", "expires_at": "", "days_left": 90, "status": payload.status or "Online", "dns_status": "Attivo", "dns_records": [], "architecture": ["Internet", "DNS", "VPS 01", "Nginx", "DNA Web"]})
        store["domains"] = domains
    save_store(store)
    return {"status": "ok", "action": "upsert", "domain": cd}
# --- BIDI_WEB_SYNC_END ---
