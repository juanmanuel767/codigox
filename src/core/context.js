import { scanProject } from "./scanner.js";
import { loadIndex, getRelevantContext, getIndexSummary } from "./indexer.js";
import { toolsPrompt } from "./tools.js";
import { getAllScratchpad } from "./working_memory.js";
import { getMcpToolsPrompt } from "./mcp_client.js";
import { memoryStore } from "./long_term_memory.js";

export function getSystemContext(agentProfile) {
  const project = scanProject();
  const scratchpad = getAllScratchpad();
  const longTermContext = memoryStore.getContextSummary();
  
  let ctx = `${agentProfile.prompt}

Estás trabajando en el siguiente proyecto:
# Contexto del Proyecto
- Nombre: ${project.name}
- Archivos totales: ${project.files}
- Lenguajes detectados: ${project.languages.join(", ")}
- Dependencias: ${project.dependencies.join(", ")}
`;

  // Fast index lookup (0 disk reads for common queries)
  loadIndex();
  const idx = getIndexSummary();
  if (idx.totalFiles > 0) {
    ctx += `- Índice rápido: ${idx.totalFunctions} funciones, ${idx.totalClasses} clases\n`;
  }

  ctx += `\n# Estructura (hasta 100 archivos):
${project.structure.map(s => `- ${s}`).join("\n")}
`;

  if (longTermContext) {
    ctx += `\n# Memoria a Largo Plazo (Vector DB local):\n${longTermContext}\n`;
  }

  const scratchpadKeys = Object.keys(scratchpad);
  if (scratchpadKeys.length > 0) {
    ctx += `\n# Memoria a Corto Plazo (Scratchpad actual):\n`;
    for (const key of scratchpadKeys) {
      ctx += `- ${key}: ${scratchpad[key]}\n`;
    }
  }

  ctx += `\n# Reglas
1. Sé conciso.
2. Si proporcionas código, formatéalo claramente.

${toolsPrompt}
${getMcpToolsPrompt()}
`;

  return ctx;
}
