# CódigoX — Plan Maestro Completo
> Editor de código open source, gratuito y en español que supera a Cursor, Windsurf, Google Antigravity y OpenCode.

---

## Identidad

- **Nombre:** CódigoX
- **Colores:** Negro `#0a0a0a` + Amarillo `#F5C300`
- **Eslogan:** *Build the future*
- **Licencia:** Open Source — 100% gratuito para siempre
- **Idioma principal:** Español nativo (el único editor que lo hace bien)

---

## Stack tecnológico

| Capa | Tecnología |
|------|-----------|
| Base | Fork de VS Code (Electron + TypeScript) |
| UI | React + Tailwind CSS |
| Motor de IAs | Groq API + Gemini API + Ollama (local) |
| Memoria corta | SQLite en memoria + sliding window |
| Memoria larga | SQLite-VSS (base de datos vectorial local) |
| MCP | Model Context Protocol — servidores propios |
| Empaquetado | Electron Builder (.deb, .exe, .dmg) |
| Tests | Jest + Pytest + Playwright |

---

## Ventajas únicas — nadie más las tiene

### 1. Motor de 3 IAs en paralelo + votación
Claude + Gemini + Groq/Llama3 responden al mismo tiempo. Un sistema de votación compara las 3 respuestas y muestra la mejor al usuario automáticamente. Si Groq se agota, cambia a Gemini. Si Gemini se agota, usa Ollama local. Sin interrupciones.

### 2. Control por voz en español
Usando Whisper de OpenAI. El usuario habla en español y el agente escribe el código directamente. Sin teclado.

### 3. Preview dual en tiempo real
Panel dividido mostrando la app corriendo en resolución móvil (375px) y desktop (1280px) simultáneamente mientras el usuario edita, conectado al puerto local con hot reload.

### 4. Deploy con 1 clic
Botón en la barra de herramientas que despliega a Vercel, Netlify o Railway sin configuración manual.

### 5. IA que aprende tu estilo
El editor analiza el historial de código del usuario y ajusta las sugerencias para que coincidan con su forma de programar. Embeddings + vector DB local.

### 6. Modo privado total con Ollama
Opción de usar solo modelos locales. El código nunca sale del PC del usuario.

### 7. 100% gratis y open source
Sin suscripciones, sin límites, sin telemetría.

---

## Sistema de memoria — ahorro máximo de tokens

### Memoria corta (contexto activo)
- **Resumen del archivo activo:** Solo carga un resumen comprimido del archivo que se está editando, no el archivo completo. Ahorra 80% de tokens.
- **Historial de chat comprimido:** Cada 10 mensajes el agente resume la conversación en 3 líneas y borra los anteriores.
- **Contexto de sesión:** Recuerda qué archivos se abrieron, qué errores hubo y qué funciones se crearon en la sesión actual.
- **Mapa del código activo:** Solo envía las funciones y clases relevantes al prompt, no todo el archivo. Detección automática de relevancia usando AST parsing.

### Memoria larga (base de conocimiento del proyecto)
- **Base de datos vectorial local (SQLite-VSS):** Guarda todo el código del proyecto como vectores. El agente busca solo lo relevante, no lee todo.
- **Diario del proyecto:** El agente escribe automáticamente qué se decidió, por qué y qué problemas se resolvieron. Como un README vivo.
- **Perfil del programador:** Aprende el estilo del usuario: lenguajes favoritos, convenciones, errores frecuentes.
- **Memoria de decisiones:** Recuerda por qué se usó cierta librería o patrón. Nunca pregunta lo mismo dos veces.

### Modo turbo — tokens mínimos
Modo especial donde el agente usa el menor contexto posible. Ideal cuando se agotan los tokens gratuitos de Groq.

---

## Sistema de planes elaborados

Antes de tocar un solo archivo, CódigoX genera un plan completo para que el usuario lo apruebe, rechace o modifique.

### Estructura de un plan
```
PLAN #001 — NOMBRE DE LA TAREA

📋 RESUMEN
  Descripción en 2-3 líneas de qué se va a hacer.

📁 ARCHIVOS A CREAR / MODIFICAR
  + archivo_nuevo.js        (crear)
  ~ archivo_existente.js    (modificar líneas 44-52)
  - archivo_obsoleto.js     (eliminar)

📦 DEPENDENCIAS A INSTALAR
  libreria@version  ✓ verificada en npm/pypi

⏱ TIEMPO ESTIMADO
  ~X minutos de ejecución

⚠️ RIESGOS DETECTADOS
  ! Posibles conflictos o consideraciones importantes

🔄 PASOS DE EJECUCIÓN
  1. Paso uno
  2. Paso dos
  ...

🧠 IA QUE EJECUTARÁ
  Groq (Llama 3) → revisor: Gemini Flash
```

### Tipos de planes
| Tipo | Cuándo | Tiempo |
|------|--------|--------|
| Plan rápido | 1-3 archivos, tarea simple | < 5 min |
| Plan estándar | Feature mediana, 4-10 archivos | 5-15 min |
| Plan arquitectural | App completa, DB + API + UI | +30 min |
| Plan de refactorización | Mejorar código existente | variable |

### Opciones al ver un plan
- ✓ **Aceptar** — el agente ejecuta automáticamente paso a paso
- ✗ **Rechazar** — el agente pregunta por qué y genera un plan alternativo
- ✎ **Modificar** — el usuario edita el plan en texto antes de ejecutar
- ▶ **Ejecutar paso a paso** — el agente muestra cada paso antes de ejecutarlo

---

## Sistema anti-código basura

### Flujo obligatorio antes de escribir código
1. **Entender antes de hacer:** El agente hace 3 preguntas clave al usuario. Sin esto, no empieza.
2. **Plan escrito y aprobado:** Arquitectura, archivos y flujo de datos en texto plano. El usuario aprueba.
3. **Verificación de librerías:** Antes de usar cualquier librería, verifica en npm/pypi que existe y que la versión es compatible. Nunca inventa nombres.
4. **Escritura por bloques:** Escribe un bloque pequeño, lo ejecuta, verifica que funciona, luego escribe el siguiente. Nunca genera 500 líneas de golpe.
5. **Auto-corrección:** Si el código falla, lee el error, lo entiende y lo corrige solo. Máximo 3 intentos — si falla los 3, pide ayuda al usuario.

### Capas de calidad automáticas
- **Linter en tiempo real:** ESLint, Prettier y Ruff corriendo en cada guardado.
- **Tests automáticos:** El agente escribe tests al mismo tiempo que escribe el código.
- **Segundo agente revisor:** Un segundo agente revisa el código del primero buscando bugs, vulnerabilidades y malas prácticas antes de mostrarlo al usuario.
- **Modo producción vs desarrollo:** El agente sabe el entorno y escribe código apropiado. Sin console.log en producción.
- **Búsqueda en docs oficiales:** Antes de escribir código, consulta la documentación oficial. Nunca usa sintaxis desactualizada.

**Regla de oro:** El agente nunca escribe código que no pueda ejecutar y verificar él mismo.

---

## Edición quirúrgica / milimétrica

### Flujo de edición
1. **Búsqueda inteligente:** Usa AST para encontrar exactamente la función, clase o variable. No adivina.
2. **Análisis de impacto:** Mapea qué otros archivos usan esa función antes de tocarla.
3. **Diff visual obligatorio:** Muestra exactamente qué líneas cambian (verde = nuevo, rojo = eliminado). El usuario aprueba.
4. **Edición de línea exacta:** Toca solo las líneas necesarias. Nunca reescribe el archivo completo.
5. **Verificación post-edición:** Corre los tests relacionados. Si algo falla, revierte automáticamente.

### Modos de edición
| Modo | Descripción |
|------|-------------|
| Sniper 🎯 | 1 sola línea o función. Máxima precisión. |
| Cirujano 🔬 | Múltiples archivos coordinados en orden seguro. |
| Refactor 🔄 | Renombra, mueve y reestructura manteniendo referencias. |
| Solo lectura 👁 | Analiza y explica sin tocar nada. |

### Sistema de seguridad anti-desastre
- **Snapshot automático:** Copia del estado antes de cualquier edición. 1 clic para volver atrás.
- **Zona protegida:** El usuario puede marcar archivos como intocables.
- **Historial de cambios:** Cada edición registrada con hora y motivo. Revert individual disponible.
- **Modo sandbox:** Prueba cambios en una copia del proyecto antes de aplicarlos al original.

**Regla de oro:** CódigoX toca el mínimo número de líneas posible. Si el cambio afecta más archivos de los esperados, se detiene y espera aprobación.

---

## Integraciones MCP

### MCPs del día 1
| MCP | Función |
|-----|---------|
| GitHub MCP | Commits, ramas, pull requests desde el editor |
| Terminal MCP | Ejecuta bash, npm, docker con control total |
| Base de datos MCP | Consulta y modifica PostgreSQL, MySQL, SQLite |
| Navegador MCP | Abre páginas, hace clic, prueba la app E2E |
| Filesystem MCP | Lee y escribe archivos con permisos controlados |
| Web Search MCP | Busca documentación y soluciones en internet |

### MCPs de productividad
| MCP | Función |
|-----|---------|
| Slack / Discord | Avisa al equipo cuando termina una tarea |
| Jira / Linear | Crea y cierra tickets automáticamente |
| Figma | Convierte diseños directamente a código React |
| Vercel / Railway | Deploy, logs y rollback desde el editor |

### MCPs únicos
| MCP | Función |
|-----|---------|
| Stripe | Configura pagos y suscripciones con un comando |
| Analytics | Explica métricas de usuarios en lenguaje simple |
| WhatsApp / Email | Notifica al celular cuando termina una tarea larga |
| IA de imágenes | Genera assets e íconos con DALL-E o Stable Diffusion |

---

## Fases de construcción

### Fase 1 — Base del editor (semanas 1-2)
- Fork de VS Code
- Cambio de branding a CódigoX (negro + amarillo)
- Eliminación de telemetría de Microsoft
- Build para Linux (.deb), Windows (.exe) y macOS (.dmg)

### Fase 2 — Motor de IAs (semanas 3-4)
- Integración de Groq API (Llama 3)
- Integración de Gemini Flash API
- Integración de Ollama (modelos locales)
- Sistema de votación entre IAs
- Rotación automática cuando se agota la cuota

### Fase 3 — Sistema de memoria (semana 5)
- Memoria corta con sliding window
- Base de datos vectorial local (SQLite-VSS)
- Perfil del programador
- Diario automático del proyecto

### Fase 4 — Planes y edición quirúrgica (semanas 6-7)
- Generador de planes elaborados
- Sistema de aprobación/rechazo/modificación
- AST parsing para búsqueda de código
- Diff visual antes de editar
- Snapshot y rollback automático

### Fase 5 — MCPs (semana 8)
- GitHub MCP
- Terminal MCP
- Navegador MCP (Playwright)
- Filesystem MCP
- Web Search MCP

### Fase 6 — Funciones únicas (semanas 9-10)
- Control por voz en español (Whisper)
- Preview dual móvil + desktop en tiempo real
- Deploy con 1 clic (Vercel + Railway)
- Segundo agente revisor anti-código basura
- Modo sandbox

### Fase 7 — Lanzamiento
- Publicar en GitHub como open source
- Página web en español
- Video demo en YouTube
- Comunidad en Discord

---

## Prompt maestro para Antigravity / OpenCode

Copia y pega este prompt completo en el agente:

```
Quiero construir CódigoX, un editor de código open source y gratuito 
que compita y supere a Cursor, Windsurf, Google Antigravity y OpenCode.

IDENTIDAD:
- Nombre: CódigoX
- Colores: Negro #0a0a0a y Amarillo #F5C300
- Eslogan: Build the future
- Idioma: Español nativo en toda la interfaz
- Licencia: Open Source, 100% gratuito

STACK:
- Base: Fork de VS Code (Electron + TypeScript + React)
- IAs: Groq API + Gemini API + Ollama local
- Memoria: SQLite-VSS para embeddings locales
- MCP: Model Context Protocol integrado

CARACTERÍSTICAS ÚNICAS:
1. Motor de 3 IAs en paralelo (Groq + Gemini + Ollama) con sistema de 
   votación automática. Rotación automática cuando se agota la cuota.
2. Control por voz en español con Whisper.
3. Preview dual en tiempo real: móvil 375px + desktop 1280px simultáneo.
4. Deploy con 1 clic a Vercel o Railway.
5. IA que aprende el estilo del programador con embeddings locales.
6. Modo privado total con Ollama — el código nunca sale del PC.
7. Sistema de planes elaborados: el agente genera un plan completo 
   (archivos, dependencias, riesgos, pasos) y el usuario lo aprueba, 
   rechaza o modifica antes de que empiece a codear.
8. Edición quirúrgica: usa AST para encontrar código exacto, muestra 
   diff visual antes de editar, toca solo las líneas necesarias, hace 
   snapshot automático y revierte si algo falla.
9. Segundo agente revisor que revisa el código del primero antes de 
   mostrarlo al usuario.
10. MCPs integrados: GitHub, Terminal, Navegador, Filesystem, 
    Web Search, Slack, Jira, Figma, Vercel, Stripe.
11. Memoria corta (sliding window) + memoria larga (vector DB local) 
    para ahorrar tokens al máximo.
12. Modo sandbox: prueba cambios en copia del proyecto antes del original.

REGLAS DE ORO:
- Nunca tocar un archivo sin que el usuario apruebe el plan primero.
- Nunca escribir código que no pueda ejecutar y verificar.
- Tocar el mínimo número de líneas posible en cada edición.
- Si algo falla 3 veces, pedir ayuda al usuario.
- Verificar que las librerías existen en npm/pypi antes de usarlas.

EMPIEZA POR:
Crear la estructura base del proyecto: fork de VS Code, cambio de 
branding a CódigoX con colores negro #0a0a0a y amarillo #F5C300, 
eliminar telemetría de Microsoft, y configurar el build para Linux .deb.
Genera el plan completo con archivos, dependencias y pasos antes de 
empezar a codear.
```

---

*CódigoX — El primer editor de código verdaderamente en español, gratuito y más poderoso que todos.*
