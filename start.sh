#!/usr/bin/env bash
set -e
cd /var/www/sala_di_controllo/dna_web
source venv/bin/activate
exec python3 -m uvicorn backend.main:app --host 127.0.0.1 --port 8002