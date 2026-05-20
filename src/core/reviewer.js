import { chatStream } from "./llm.js";
import { memoryStore } from "./long_term_memory.js";
import fs from "node:fs";
import path from "node:path";

export async function reviewCode(filePath, content) {
  if (!content) {
    try {
      content = fs.readFileSync(path.resolve(filePath), "utf-8");
    } catch (e) {
      return { file: filePath, issues: [], error: `No se pudo leer ${filePath}` };
    }
  }

  const reviewPrompt = `Eres un revisor de código experto. Revisa el siguiente código y busca:

1. 🐛 **Bugs lógicos** — errores que causarían mal funcionamiento
2. 🔒 **Vulnerabilidades de seguridad** — inyección SQL, XSS, exposición de datos
3. ⚠️ **Malas prácticas** — código no idiomático, patrones incorrectos
4. 🎯 **Rendimiento** — cuellos de botella, operaciones innecesarias
5. 📝 **Estilo** — violaciones de convenciones del lenguaje

Devuelve SOLO JSON con este formato exacto (sin texto adicional):
{
  "issues": [
    {
      "severity": "error" | "warning" | "info",
      "line": 123,
      "message": "Descripción corta del problema",
      "suggestion": "Cómo arreglarlo"
    }
  ],
  "summary": "Resumen general en 1-2 líneas"
}

Si no hay issues, devuelve: {"issues":[],"summary":"Código limpio, sin problemas detectados."}

Archivo: ${filePath || "desconocido"}

\`\`\`
${content.substring(0, 4000)}
\`\`\``;

  try {
    let response = "";
    await chatStream([
      { role: "system", content: "Eres un revisor de código estricto y detallado. Siempre respondes en JSON." },
      { role: "user", content: reviewPrompt }
    ], (chunk) => { response += chunk; });

    let jsonStr = response;

    const codeBlock = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (codeBlock) jsonStr = codeBlock[1];

    const braceMatch = jsonStr.match(/\{[\s\S]*\}/);
    if (braceMatch) jsonStr = braceMatch[0];

    jsonStr = jsonStr.replace(/[\x00-\x1F]/g, " ").replace(/\x1B/g, "").trim();

    let result;
    try {
      result = JSON.parse(jsonStr);
    } catch (_) {
      result = parseReviewFallback(jsonStr);
    }
    result.file = filePath;

    if (result.issues && result.issues.length > 0) {
      memoryStore.remember(`Revisión de ${filePath}: ${result.issues.length} issue(s) encontrados`, {
        type: "code_review",
        file: filePath,
        title: `Revisó ${path.basename(filePath)}`
      });
    }

    return result;
  } catch (e) {
    return { file: filePath, issues: [], summary: `Error en revisión: ${e.message}` };
  }
}

export async function autoFix(filePath, issues) {
  if (!issues || issues.length === 0) return { fixed: 0, message: "Sin issues que arreglar." };

  let content = fs.readFileSync(path.resolve(filePath), "utf-8");
  let fixed = 0;
  let errors = [];

  for (const issue of issues) {
    if (!issue.suggestion || issue.suggestion.length < 5) continue;

    const fixPrompt = `Aplica este fix al código:

ISSUE: ${issue.message}
SUGERENCIA: ${issue.suggestion}
LÍNEA APROX: ${issue.line || "?"}

Devuelve SOLO el bloque SEARCH/REPLACE:
<<<< SEARCH
(código exacto a reemplazar)
====
(código nuevo)
>>>> REPLACE

Código actual:
\`\`\`
${content}
\`\`\``;

    try {
      let response = "";
      await chatStream([
        { role: "user", content: fixPrompt }
      ], (chunk) => { response += chunk; });

      const match = response.match(/<<<< SEARCH\n([\s\S]*?)\n====\n([\s\S]*?)\n>>>> REPLACE/);
      if (match) {
        const searchBlock = match[1];
        const replaceBlock = match[2];
        if (content.includes(searchBlock)) {
          content = content.replace(searchBlock, replaceBlock);
          fixed++;
        }
      }
    } catch (e) {
      errors.push(issue.message);
    }
  }

  if (fixed > 0) {
    fs.writeFileSync(path.resolve(filePath), content, "utf-8");
  }

  return { fixed, total: issues.length, errors };
}

function parseReviewFallback(str) {
  const issues = [];
  const issueBlocks = str.match(/\{[^{}]*"severity"[^{}]*\}/gi) || [];

  for (const block of issueBlocks) {
    try {
      const issue = JSON.parse(
        block
          .replace(/'/g, '"')
          .replace(/([{,])\s*([a-zA-Z_]\w*)\s*:/g, '$1"$2":')
          .replace(/:\s*,/g, ': null,')
          .replace(/:\s*}/g, ': null}')
          .replace(/,(\s*[}\]])/g, '$1')
      );
      if (issue.severity && issue.message) {
        issues.push(issue);
      }
    } catch (_) {}
  }

  const summaryMatch = str.match(/"summary"\s*:\s*"([^"]+)"/i);
  const summary = summaryMatch ? summaryMatch[1] : "Revisión completada con parseo manual.";

  return { issues, summary };
}

export function formatReview(result) {
  if (!result || !result.issues) return "No hay resultados de revisión.";

  const { issues, summary, file } = result;
  const errors = issues.filter(i => i.severity === "error");
  const warnings = issues.filter(i => i.severity === "warning");
  const info = issues.filter(i => i.severity === "info");

  let output = `\n${"─".repeat(50)}\n`;
  output += `🔍 REVISIÓN DE CÓDIGO\n`;
  output += `${"─".repeat(50)}\n`;
  output += `Archivo: ${file || "?"}\n`;
  output += `\n📊 Resumen: ${summary || ""}\n`;
  output += `  ${errors.length} errores · ${warnings.length} warnings · ${info.length} info\n\n`;

  for (const issue of issues) {
    const color = issue.severity === "error" ? "\x1b[31m" : issue.severity === "warning" ? "\x1b[33m" : "\x1b[36m";
    const label = issue.severity === "error" ? "ERROR" : issue.severity === "warning" ? "WARN" : "INFO";
    output += `${color}[${label}]${"\x1b[0m"} Línea ${issue.line || "?"}: ${issue.message}\n`;
    if (issue.suggestion) {
      output += `  ${"\x1b[90m"}→ ${issue.suggestion}${"\x1b[0m"}\n`;
    }
    output += "\n";
  }

  return output;
}
