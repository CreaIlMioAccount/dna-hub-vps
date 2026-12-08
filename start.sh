#!/bin/bash
cd /var/www/sala_di_controllo/dna_hub
source venv/bin/activate
exec uvicorn backend.main:app --host 127.0.0.1 --port 8000
