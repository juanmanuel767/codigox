import { chatStream } from "./llm.js";
import { chatStreamForRole, compressContext, getCached, setCached } from "./tier_manager.js";
import { reviewCode, formatReview, autoFix } from "./reviewer.js";
import { getModifiedFiles, clearModifiedFiles } from "./tools.js";
import { memoryStore } from "./long_term_memory.js";
import { loadIndex, getRelevantContext, getIndexSummary } from "./indexer.js";
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const MAX_LOOPS = 5;
const ROLE_COLORS = {
  architect: "\x1b[36m",
  coder: "\x1b[32m",
  reviewer: "\x1b[33m",
  tester: "\x1b[35m",
  debugger: "\x1b[31m",
  done: "\x1b[32m"
};

function log(role, msg) {
  const color = ROLE_COLORS[role] || "\x1b[37m";
  const label = role.toUpperCase().padEnd(10);
  console.log(`${color}[${label}]\x1b[0m ${msg}`);
}

const systemPrompts = {
  architect: `Eres un ARQUITECTO de software sénior.
Tu tarea es diseñar la solución técnica antes de escribir código.
Debes analizar el problema y generar un plan detallado con:
- Estructura de archivos a crear/modificar
- Algoritmos y patrones a usar
- APIs y dependencias necesarias
- Consideraciones de seguridad y rendimiento
- Pasos de implementación ordenados

Responde con un diseño técnico completo y claro. NO escribas código, solo el diseño.`,

  coder: `Eres un PROGRAMADOR experto. SOLO escribes código JavaScript/TypeScript válido.

REGLAS ESTRICTAS:
1. Cada bloque de código DEBE empezar con \`\`\`ruta/del/archivo.js
2. El código DENTRO del bloque DEBE ser JavaScript/TypeScript válido y ejecutable
3. NUNCA pongas texto explicativo dentro de los bloques de código
4. NUNCA uses console.log("Hola") sin el punto y coma correcto
5. El código debe poder ejecutarse con node sin errores de sintaxis
6. Maneja edge cases (errores, nulls, undefined)

Ejemplo CORRECTO:
\`\`\`src/hello.js
console.log("Hola Mundo");
\`\`\`

Ejemplo INCORRECTO (NO HAGAS ESTO):
\`\`\`src/hello.js
Este archivo imprime un mensaje
console.log("Hola")
\`\`\`

Al terminar, responde: ✓ CÓDIGO COMPLETADO`,

  tester: `Eres un INGENIERO DE CALIDAD.
Tu tarea es VERIFICAR que el código funcione correctamente.
Debes:
1. Ejecutar node --check en cada archivo .js creado para verificar sintaxis
2. Ejecutar el proyecto o los tests
3. Si hay tests configurados (npm test, pytest, etc.), ejecútalos
4. Reportar cualquier error de sintaxis o ejecución

Si todo está bien, responde: ✓ TESTS PASADOS
Si hay errores, responde: ✗ ERROR: [descripción del error]`,

  debugger: `Eres un DEBUGGER experto.
Tu tarea es ANALIZAR errores y generar fixes.
Recibirás:
- El código actual
- El error que ocurrió

Debes:
1. Analizar la causa raíz del error
2. Proponer y aplicar el fix usando patchFile o writeFile
3. Verificar que el fix funciona

Al terminar, responde: ✓ DEBUG COMPLETADO
Si no puedes arreglarlo, responde: ✗ NO SE PUDO ARREGLAR: [razón]`
};

export async function architect(task, context = "") {
  log("architect", `Diseñando solución para: ${task.substring(0, 100)}...`);

  loadIndex();
  const relevant = getRelevantContext(task, 5);
  let smartCtx = context;
  if (relevant.length > 0) {
    smartCtx += "\n\nArchivos relevantes del proyecto:\n";
    for (const f of relevant) {
      smartCtx += `\n--- ${f.file} ---\n${f.content.substring(0, 2000)}\n`;
    }
  }

  let response = "";
  try {
    await chatStreamForRole([
      { role: "system", content: systemPrompts.architect },
      { role: "user", content: `Tarea: ${task}\n\nContexto del proyecto:\n${smartCtx}\n\nDiseña la solución técnica completa.` }
    ], (chunk) => { response += chunk; }, "architect");
  } catch (e) {
    log("architect", `Error: ${e.message}`);
    return { ok: false, design: `Error: ${e.message}` };
  }

  memoryStore.remember(`Arquitecto diseñó: ${task.substring(0, 100)}`, {
    type: "architect_design",
    title: `Diseño arquitectura`
  });

  return { ok: true, design: response };
}

export async function coder(design, onProgress) {
  log("coder", `Implementando código según diseño...`);

  clearModifiedFiles();
  let response = "";

  try {
    const compressedDesign = compressContext(design, 2000);
    await chatStreamForRole([
      { role: "system", content: systemPrompts.coder },
      { role: "user", content: `Diseño del ARQUITECTO:\n\n${compressedDesign}\n\nGenera el código completo siguiendo el formato especificado.` }
    ], (chunk) => {
      response += chunk;
      if (onProgress) onProgress(chunk);
    }, "coder");
  } catch (e) {
    log("coder", `Error: ${e.message}`);
    return { ok: false, code: `Error: ${e.message}`, files: [] };
  }

  const writtenFiles = writeCodeBlocks(response);

  const completed = response.includes("COMPLETADO") || response.includes("✓");

  log("coder", `Archivos escritos: ${writtenFiles.length > 0 ? writtenFiles.join(", ") : "ninguno"}`);
  return { ok: completed || writtenFiles.length > 0, code: response, files: writtenFiles };
}

function writeCodeBlocks(text) {
  const pattern = /```(\S+)\s*\n([\s\S]*?)```/g;
  const written = [];
  let match;

  while ((match = pattern.exec(text)) !== null) {
    const filePath = match[1].trim();
    const code = match[2].trim();

    if (!filePath || !code || filePath.startsWith("bash") || filePath.startsWith("json") || filePath.startsWith("text")) continue;
    if (filePath.includes(" ")) continue;

    try {
      const absolute = path.resolve(filePath);
      if (!absolute.startsWith(process.cwd())) continue;

      const dir = path.dirname(absolute);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

      fs.writeFileSync(absolute, code, "utf-8");
      written.push(filePath);
      log("coder", `✍️  Escribió ${filePath} (${code.length} chars)`);
    } catch (e) {
      log("coder", `⚠️  Error escribiendo ${filePath}: ${e.message}`);
    }
  }

  return written;
}

export async function reviewer(files) {
  log("reviewer", `Revisando ${files.length} archivo(s)...`);

  const allResults = [];
  let hasErrors = false;

  for (const f of files) {
    let content;
    try { content = fs.readFileSync(path.resolve(f), "utf-8"); } catch (e) { content = ""; }

    const cached = getCached("review", content);
    if (cached) {
      cached.file = f;
      allResults.push(cached);
      log("reviewer", `${f}: ✅ desde caché`);
      if (cached.issues?.some(i => i.severity === "error")) hasErrors = true;
      continue;
    }

    const result = await reviewCode(f);
    setCached("review", content, result);
    allResults.push(result);

    const errors = result.issues?.filter(i => i.severity === "error") || [];
    const warnings = result.issues?.filter(i => i.severity === "warning") || [];

    if (errors.length > 0 || warnings.length > 0) {
      hasErrors = true;
      log("reviewer", `${f}: ${errors.length} errores, ${warnings.length} warnings`);
      console.log(formatReview(result));
    } else {
      log("reviewer", `${f}: ✅ limpio`);
    }
  }

  return { ok: !hasErrors, results: allResults };
}

export async function tester(files = []) {
  log("tester", `Verificando código...`);

  const checks = [];

  for (const f of files) {
    if (f.endsWith(".js") || f.endsWith(".mjs") || f.endsWith(".cjs")) {
      try {
        const result = execSync(`node --check "${f}"`, { encoding: "utf-8", timeout: 10000, cwd: process.cwd() });
        checks.push({ check: `node --check ${f}`, ok: true, output: "OK" });
      } catch (e) {
        checks.push({ check: `node --check ${f}`, ok: false, output: e.stderr || e.message });
      }
    }
  }

  try {
    const result = execSync("node -e \"console.log('Node.js OK')\"", { encoding: "utf-8", timeout: 5000 });
    checks.push({ check: "node", ok: true, output: result.trim() });
  } catch (e) {
    checks.push({ check: "node", ok: false, output: e.message });
  }

  const pkgPath = path.resolve("package.json");
  if (fs.existsSync(pkgPath)) {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
    const hasTestScript = pkg.scripts && pkg.scripts.test;

    if (hasTestScript) {
      log("tester", `Ejecutando tests...`);
      try {
        const result = execSync("npm test 2>&1", { encoding: "utf-8", timeout: 60000, cwd: process.cwd() });
        const passed = result.includes("pass") || result.includes("ok") || result.includes("✓");
        checks.push({ check: "npm test", ok: passed, output: result.substring(0, 300) });
      } catch (e) {
        checks.push({ check: "npm test", ok: false, output: e.stdout ? e.stdout.substring(0, 300) : e.message });
      }
    }
  }

  const syntaxErrors = checks.filter(c => !c.ok);
  const allOk = syntaxErrors.length === 0;

  log("tester", allOk ? "✅ Todo OK" : `⚠️ ${syntaxErrors.length} verificación(es) fallaron`);

  return { ok: allOk, checks };
}

export async function debugger1(design, error, files) {
  log("debugger", `Analizando error y generando fix...`);

  clearModifiedFiles();
  let response = "";

  const fileContents = files.map(f => {
    try {
      const content = fs.readFileSync(path.resolve(f), "utf-8");
      return `=== ${f} ===\n${content.substring(0, 2000)}`;
    } catch (e) {
      return `=== ${f} ===\n(no se pudo leer)`;
    }
  }).join("\n\n");

  try {
    await chatStreamForRole([
      { role: "system", content: systemPrompts.debugger },
      { role: "user", content: `DISEÑO:\n${design}\n\nCÓDIGO ACTUAL:\n${fileContents}\n\nERROR:\n${error}\n\nAnaliza la causa raíz y genera el código corregido usando el formato de bloques \`\`\`ruta/archivo.js` }
    ], (chunk) => { response += chunk; }, "debugger");
  } catch (e) {
    log("debugger", `Error: ${e.message}`);
    return { ok: false, result: `Error: ${e.message}` };
  }

  const written = writeCodeBlocks(response);
  log("debugger", `Archivos corregidos: ${written.length > 0 ? written.join(", ") : "ninguno"}`);
  return { ok: written.length > 0 || response.includes("COMPLETADO"), result: response, files: written };
}

export async function runPipeline(task, onProgress) {
  console.log(`\n${"═".repeat(60)}`);
  console.log(`\x1b[36m🤖 PIPELINE MULTI-AGENTE\x1b[0m`);
  console.log(`Tarea: ${task}`);
  console.log(`${"═".repeat(60)}\n`);

  let context = "";
  try {
    context = fs.readdirSync(".").filter(f => !f.startsWith(".") && !f.startsWith("node_modules")).slice(0, 20).join(", ");
  } catch (e) {}

  let design = "";
  let allFiles = [];
  let result;
  let attempts = 0;

  for (let loop = 0; loop < MAX_LOOPS; loop++) {
    attempts = loop + 1;
    console.log(`\n\x1b[1m── Iteración #${attempts} ──\x1b[0m\n`);

    if (loop === 0) {
      const archResult = await architect(task, context);
      if (!archResult.ok) return { ok: false, error: archResult.design, attempts };
      design = archResult.design;
      log("architect", `Diseño generado (${design.length} chars)`);
    }

    const codeResult = await coder(design, onProgress);
    if (!codeResult.ok && codeResult.files.length === 0) {
      log("coder", "No se modificaron archivos. Reintentando con diseño más específico...");
      design = `Diseño previo:\n${design}\n\nIMPORTANTE: Debes USAR las herramientas (writeFile) para escribir código real.`;
      continue;
    }
    allFiles = codeResult.files;

    const reviewResult = await reviewer(allFiles);
    if (!reviewResult.ok) {
      log("reviewer", "Issues encontrados. Auto-corrigiendo...");
      for (const r of reviewResult.results) {
        if (r.issues && r.issues.length > 0) {
          await autoFix(r.file || "", r.issues);
        }
      }
    }

    const testResult = await tester(allFiles);
    if (testResult.ok) {
      result = { ok: true, files: allFiles, attempts, design, testResult };
      break;
    }

    log("tester", `Tests fallaron. Debug mode...`);
    const errorMsg = (testResult.checks || []).filter(c => !c.ok).map(c => `${c.check}: ${c.output}`).join("\n");

    const debugResult = await debugger1(design, errorMsg, allFiles);
    if (!debugResult.ok) {
      result = { ok: false, error: `No se pudo corregir: ${debugResult.result}`, files: allFiles, attempts };
      break;
    }

    allFiles = [...new Set([...allFiles, ...(debugResult.files || [])])];
  }

  const finalTest = await tester(allFiles);

  console.log(`\n${"═".repeat(60)}`);
  if (finalTest.ok) {
    console.log(`\x1b[32m✅ PIPELINE COMPLETADO en ${attempts} iteración(es)\x1b[0m`);
    console.log(`Archivos: ${allFiles.join(", ") || "ninguno"}`);
  } else {
    console.log(`\x1b[31m❌ PIPELINE FALLÓ después de ${attempts} iteración(es)\x1b[0m`);
  }
  console.log(`${"═".repeat(60)}\n`);

  return { ok: finalTest.ok, files: allFiles, attempts, design, testResult: finalTest };
}

function getToolList() {
  return `
HERRAMIENTAS DISPONIBLES:
- readFile(<path>) — Lee un archivo
- writeFile(<path>, <content>) — Crea/sobrescribe un archivo
- patchFile(<file>, <search>, <replace>) — Reemplaza texto exacto
- runCommand(<cmd>) — Ejecuta comando shell
- listDirectory(<path>) — Lista directorio
- searchFiles(<query>) — Busca texto en archivos

IMPORTANTE: Siempre usa estas herramientas para interactuar con los archivos.`;
}
