# Documentazione Tecnica — DNA Hub & DNA Web (`sala_di_controllo`)
**Data:** 12 dicembre 2026  
**Host / Ambiente:** `Server-DNA` (VPS Ubuntu, Nginx, FastAPI/Uvicorn)  
**Repository principale:** `/var/www/sala_di_controllo` (con sottomoduli `dna_hub` e `dna_web`)

---

## 1. Dove eravamo (Baseline e punto di partenza)
* Architettura basata su **Nginx** come reverse proxy e server statico per i due domini/servizi:
* `https://hub.dnainformatica.com`: serve il frontend statico in `/var/www/sala_di_controllo/dna_hub/frontend` e inoltra `/api/` verso il backend su `127.0.0.1:8000`.
* `https://web.hub.dnainformatica.com`: configurato in proxy verso `127.0.0.1:8002` (`dna_web`).
* Lavoro precedente focalizzato sulla stabilità dell'interfaccia di DNA Hub (header, breadcrumb, sincronizzazione tema chiaro/scuro ed eliminazione del flickering tra Hub e Web).

---

## 2. Cosa abbiamo fatto (Tentativi, criticità e ripristini)
1. **Gestione redirect e annidamento ("doppio sistema"):**
* È emerso un effetto di annidamento/loop visivo dentro `hub.dnainformatica.com` quando il percorso caricato nell'iframe o il reindirizzamento rimandava sulla root `/` o creava rimbalzi tra `hub.dnainformatica.com` e `web.hub.dnainformatica.com`.
* Sono stati eseguiti ripristini mirati dai backup `.bak` e verifiche sintattiche (`node -c` su `dna-web-menu.js` e `nginx -t` + `systemctl reload nginx`).
2. **Prova del flusso di login da `web.hub.dnainformatica.com` verso `hub.dnainformatica.com`:**
* È stato individuato il form esistente in `/var/www/sala_di_controllo/dna_hub/frontend/login.html` (che invia `POST /api/login` gestito da `dna_hub/backend/main.py` e salva `auth_token` in `sessionStorage`).
* Si è tentato di far servire `login.html` su `web.hub.dnainformatica.com` e reindirizzare a `https://hub.dnainformatica.com/` dopo il login riuscito, ma la modifica ha riattivato il problema del doppio sistema/attrito con la struttura esistente, portando all'immediato rollback ai backup precedenti.
3. **Messa in sicurezza e pulizia dei backup:**
* Tutti i file di backup (`.bak*`, `.pre_*`, `.before_*`) e le note di ripristino sono stati archiviati in `/root/backup_archivi_dna_web/` (`backup_completo_pre_pulizia_*.tar.gz` e archivi dei `.bak*` nei repository) prima di ripulire le cartelle operative.

---

## 3. Dove siamo (Stato attuale)
* **Nginx:** configurazioni di `hub.dnainformatica.com` e `web.hub.dnainformatica.com` valide (`nginx -t` ok, reload eseguito); `web.hub.dnainformatica.com` punta a `127.0.0.1:8002` senza redirect `301` forzati né forzature di `login.html`.
* **Frontend / JS:** `dna-web-menu.js` supera `node -c` senza errori; header, breadcrumb e navigazione di `hub.dnainformatica.com` sono tornati allo stato stabile di riferimento.
* **Backup & ordine:** archivi `.tar.gz` salvati in `/root/backup_archivi_dna_web/` e cartelle di lavoro ripulite dai backup temporanei.

---

## 4. A cosa siamo arrivati (Risultato ottenuto nella sessione)
* Evitato il blocco o la perdita di lavoro: ogni cambio rischioso è stato preceduto da backup e seguito da rollback rapido quando necessario.
* Chiusa la fase di caos da troppi `.bak` sparsi, concentrando gli archivi storici in un'unica cartella dedicata (`/root/backup_archivi_dna_web/`) e mantenendo leggibile e verificabile lo stato del sistema.

---

## 5. Dove vogliamo andare e a cosa puntiamo (Prossimi passi)
1. **Chiusura/stabilizzazione di DNA Web:** decidere con calma e chiarezza il ruolo definitivo di `web.hub.dnainformatica.com` e dell'integrazione in `hub.dnainformatica.com` (mantenere l'assetto attuale stabile, oppure progettare un flusso di accesso/redirect che non tocchi l'iframe e tenga conto dell'isolamento `sessionStorage` tra sottodomini).
2. **Allineamento Git pulito:** fissare commit chiari e descrittivi nei sottomoduli `dna_hub` e `dna_web` e aggiornare il puntamento nel repository principale `/var/www/sala_di_controllo`, evitando di committare file temporanei o di backup.
3. **Procedura di modifica disciplinata:** per ogni futura patch su Nginx, backend FastAPI o frontend statico, procedere con un solo cambiamento alla volta, backup `.bak` / `.tar.gz`, validazione (`node -c`, `nginx -t`) e test in finestra in incognito.

---

## 6. Stato reale della sincronizzazione (`dna_web :8002` <-> `dna_hub / VPS :8000`)
* **Versione dichiarata chiusa (parziale / baseline stabile):**
  * `dna_web` (`:8002`) gestisce localmente (`backend/data/domains.json`, `dna_web_modules.json`, `sections.json`) lettura, creazione e cancellazione dei domini (`GET/POST/DELETE /api/domains`) e legge dati da `dna_hub` (`:8000`) tramite `/api/hub/sync`.
  * `dna_hub` (`:8000`) gestisce in autonomia file, servizi, SSL, progetti, knowledge e terminale della VPS.
* **Fuori perimetro di questa chiusura (rimandato alla prossima fase):**
  * Sincronizzazione bidirezionale completa (CRUD reciproco automatico tra `:8002` e `:8000` su tutte le entità con risoluzione conflitti e protezione anti-loop).

## Sincronizzazione Bidirezionale DNA Hub (:8000) <-> DNA Web (:8002)
- **Header anti-loop**: `X-Sync-Origin` (`dna_hub` / `dna_web`) impedisce il rimbalzo infinito tra i due backend.
- **Da `dna_hub` (`:8000`) a `dna_web` (`:8002`)**: `create_project`, `update_project` e `delete_project` inoltrano l'evento tramite `_forward_to_web_v2` verso `http://127.0.0.1:8002/api/internal/sync/project` con `X-Sync-Origin: dna_hub`.
- **Da `dna_web` (`:8002`) a `dna_hub` (`:8000`)**: `add_domain` e `delete_domain` inoltrano tramite `_forward_to_hub_v2` verso `http://127.0.0.1:8000` con `X-Sync-Origin: dna_web`, salvo quando la richiesta proviene già da `dna_hub`.
