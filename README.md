# 🧠 CódigoX

**Editor de IA open source, gratuito y en español.** Sin límites artificiales, sin vendor lock-in.

```bash
npx codigox chat
```

## Features

| | Feature | Comando |
|---|---------|---------|
| 💬 | Chat con IA multinavegador | `codigox chat` |
| 📁 | Panel de archivos interactivo | `Ctrl+Tab` en chat |
| 🖥️ | Terminal integrada | `Ctrl+T` en chat |
| 👁️ | Preview dual (móvil + desktop) | `Ctrl+P` en chat |
| 🚀 | Deploy 1-click (Vercel + Railway) | `codigox deploy` |
| 🧠 | Pipeline multi-agente | `codigox auto "<tarea>"` |
| 📋 | Sistema de planes | `codigox plan "<tarea>"` |
| 🔍 | Revisor de código | `codigox review <archivo>` |
| 🔪 | Edición quirúrgica (AST) | `codigox edit sniper` |
| 🏖️ | Modo sandbox | `codigox sandbox start` |
| 📊 | Índice de proyecto en vivo | `codigox index <query>` |
| 🧩 | 4 servidores MCP | `codigox mcp` |

## Instalación

```bash
npm install -g codigox
```

O usa directamente con npx (sin instalar):

```bash
npx codigox chat
```

## Configuración inicial

```bash
cd tu-proyecto
codigox init
codigox set-apikey groq tu-api-key
codigox chat
```

## Compatibilidad de proveedores

| Proveedor | Modelo recomendado | Comando |
|-----------|-------------------|---------|
| **Groq** (gratis) | `llama-3.3-70b-versatile` | `codigox set-apikey groq <key>` |
| **Ollama** (local, gratis) | `llama3.2` | `codigox set-model ollama llama3.2` |
| **OpenAI** | `gpt-4o` | `codigox set-apikey openai <key>` |
| **OpenRouter** | `gryphe/mythomax-l2-13b` | `codigox set-apikey openrouter <key>` |

## Atajos del Dashboard

| Tecla | Acción |
|-------|--------|
| `Tab` | Cambiar foco entre paneles |
| `Ctrl+T` | Abrir/cerrar terminal |
| `Ctrl+P` | Abrir/cerrar preview dual |
| `↑↓` | Navegar archivos / Scroll |
| `Enter` | Abrir archivo / Expandir carpeta |
| `/` | Buscar archivos |
| `e` | Editar archivo |
| `r` | Refrescar árbol |
| `q` / `Esc` | Cerrar preview |
| `PageUp/Down` | Scroll rápido |

## Comandos principales

### Chat y planificación
```bash
codigox chat                          # TUI interactiva
codigox plan "Crea un login con JWT"  # Plan detallado + ejecución
codigox plan --vote "Refactor SQL"    # 2 IAs votan el mejor plan
codigox auto "API REST con Express"   # Pipeline multi-agente completo
```

### Edición quirúrgica
```bash
codigox edit show src/app.js "loginUser"           # Ver función exacta
codigox edit sniper src/app.js "loginUser" "...código nuevo..."  # Reemplazar
codigox edit llm src/app.js "agrega validación"    # Editar con lenguaje natural
codigox edit snapshots src/app.js                  # Ver historial
codigox edit restore src/app.js 3                  # Restaurar versión
```

### Revisión de código
```bash
codigox review src/app.js           # Buscar bugs y vulnerabilidades
codigox review src/app.js --fix     # Revisar y auto-corregir
```

### Memoria del proyecto
```bash
codigox memory diary                # Diario del proyecto
codigox memory profile              # Perfil del programador
codigox memory decisions            # Decisiones tomadas
codigox memory "autenticación"      # Buscar en la memoria
```

### Preview y deploy
```bash
codigox preview                     # Servidor de preview con hot reload
codigox preview --browse            # Preview + abre navegador
codigox deploy                      # Detecta proyecto y recomienda plataforma
codigox deploy vercel               # Deploy a Vercel
codigox deploy railway             # Deploy a Railway
```

### Pipeline multi-agente
```bash
codigox auto "Crea un dashboard con React"  # Pipeline completo
codigox auto --list                          # Ver los agentes
codigox tiers                                # Ver modelos por agente
```

## Pipeline multi-agente

```
Tarea → ARQUITECTO → CODER → REVIEWER → TESTER → ✅
                          ↑                    │
                          └── DEBUGGER ←── ❌ ──┘
```

Cada agente usa un modelo optimizado para su tarea:
- **Arquitecto**: `llama-3.3-70b` (diseño)
- **Coder**: `llama-3.3-70b` (código)
- **Reviewer**: `mixtral-8x7b` (rápido, barato)
- **Tester**: Validación local (sin LLM)
- **Debugger**: `llama-3.3-70b` (depuración)

## Requisitos

- Node.js 18+
- Una API key de Groq (gratis) o cualquier proveedor compatible

## Licencia

MIT
