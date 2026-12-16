# Estudos DPE-SP
#   make up       sobe o site em http://localhost:8001/ (Ctrl+C para parar)
#   make indice   regenera markdown/index.json (rode depois de criar ou apagar um .md)
PYTHON ?= python3
PORTA ?= 8001

.PHONY: up indice

indice:
	$(PYTHON) indice_markdown.py

up: indice
	$(PYTHON) -m http.server $(PORTA) --bind 127.0.0.1
