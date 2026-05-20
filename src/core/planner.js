import { chatStream } from "./llm.js";
import { scanProject } from "./scanner.js";
import { resolveConfig } from "./config.js";
import { reviewCode } from "./reviewer.js";
import { getModifiedFiles, clearModifiedFiles } from "./tools.js";
import fs from "node:fs";
import path from "node:path";

let planCounter = 0;

export class Plan {
  constructor(data) {
    planCounter++;
    this.id = String(planCounter).padStart(3, "0");
    this.title = data.title || "Plan de trabajo";
    this.summary = data.summary || "";
    this.files = data.files || [];
    this.dependencies = data.dependencies || [];
    this.estimatedTime = data.estimatedTime || "?";
    this.risks = data.risks || [];
    this.steps = (data.steps || []).map((s, i) => ({
      order: s.order || i + 1,
      description: typeof s === "string" ? s : s.description,
      status: s.status || "pending",
      result: s.result || ""
    }));
    this.aiModel = data.aiModel || "Groq";
    this.reviewerModel = data.reviewerModel || "Ollama (local)";
    this.status = data.status || "pending";
    this.source = data.source || "primary";
  }

  static parse(text) {
    const planData = {};

    const extractTag = (tag) => {
      const matches = text.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "i"));
      if (matches) return matches[1].trim();
      const matches2 = text.match(new RegExp(`<[^>]*${tag}[^>]*>([\\s\\S]*?)</[^>]*${tag}[^>]*>`, "i"));
      return matches2 ? matches2[1].trim() : "";
    };

    const extractBrokenTag = (open, close) => {
      const m = text.match(new RegExp(`${open}([\\s\\S]*?)${close}`, "i"));
      return m ? m[1].trim() : "";
    };

    const cleanText = (t) => t.replace(/<[^>]*>/g, "").trim();

    planData.title = extractTag("title") || extractTag("name") ||
      cleanText(extractBrokenTag("title>", "</" || extractBrokenTag("<", "/title>"))) ||
      text.match(/#\s*Plan[:\s]+(.+)/i)?.[1] || "Plan de trabajo";
    planData.title = cleanText(planData.title).replace(/^[<>]+\s*/, "");

    planData.summary = extractTag("summary") || extractTag("desc") || extractTag("description") ||
      text.match(/(?:resumen|summary|descripción)[:\s]+(.+)/i)?.[1] || "";

    let filesRaw = extractTag("files");
    if (!filesRaw) {
      const allFiles = [...text.matchAll(/<files>([\s\S]*?)<\/files>/gi)];
      if (allFiles.length > 0) filesRaw = allFiles.map(m => m[1].trim()).join("\n");
    }
    if (filesRaw) {
      planData.files = filesRaw.split(/\n|\.\s+\d+\./).filter(l => l.trim()).map(l => {
        l = l.replace(/^[+\-~]\s*/, "").trim();
        const parts = l.match(/^([\w\/\.\-]+(?:\.[a-z]+)?)\s*(?:\(([^)]*)\))?/i);
        return parts ? { action: "create", path: parts[1], details: parts[2] || "" } : null;
      }).filter(f => f && f.path && f.path.length > 1);
    }

    if (!planData.files || planData.files.length === 0) {
      const fileLines = text.match(/[+~\-]\s*[\w\/\.\-]+\.[a-z]+\s*/g);
      if (fileLines) {
        planData.files = fileLines.map(l => {
          const clean = l.replace(/^[+\-~]\s*/, "").trim();
          const details = l.match(/\(([^)]+)\)/);
          return { action: "create", path: clean, details: details ? details[1] : "" };
        });
      }
    }

    let stepsRaw = extractTag("steps");
    if (!stepsRaw) {
      const allSteps = [...text.matchAll(/<steps>([\s\S]*?)<\/steps>/gi)];
      if (allSteps.length > 0) {
        stepsRaw = allSteps.map(m => m[1].trim()).join("\n");
      }
    }
    if (stepsRaw) {
      planData.steps = stepsRaw.replace(/(\d+\.)\s*/g, "\n$1").split("\n").filter(l => l.trim()).map((l, i) => ({
        order: i + 1,
        description: cleanText(l).replace(/^\d+[\.\)]\s*/, "").trim(),
        status: "pending"
      })).filter(s => s.description && s.description.length > 3);
    }

    if (!planData.steps || planData.steps.length === 0) {
      const stepMatches = text.match(/\d+[\.\)]\s*.{5,}?(?=\d+[\.\)]|$)/g);
      if (stepMatches) {
        planData.steps = stepMatches.map((l, i) => ({
          order: i + 1,
          description: cleanText(l).replace(/^\d+[\.\)]\s*/, "").trim(),
          status: "pending"
        }));
      }
    }

    if (!planData.steps || planData.steps.length === 0) {
      const lines = text.split(/\n/).filter(l => l.trim());
      const actionLines = lines.filter(l => /(?:crear|instalar|configurar|implementar|agregar|modificar|ejecutar|correr|verificar|testear|hacer|escribir)/i.test(l));
      if (actionLines.length > 0) {
        planData.steps = actionLines.map((l, i) => ({
          order: i + 1,
          description: cleanText(l).replace(/^\d+[\.\)]\s*/, "").replace(/^-\s*/, "").trim(),
          status: "pending"
        })).filter(s => s.description.length > 5);
      }
    }

    planData.estimatedTime = extractTag("estimatedTime") || extractTag("estimated_time") || extractTag("time") ||
      text.match(/tiempo estimado[:\s]+(.+)/i)?.[1] || "5-10 minutos";

    let risksRaw = extractTag("risks");
    if (!risksRaw) {
      const allRisks = [...text.matchAll(/<risks>([\s\S]*?)<\/risks>/gi)];
      if (allRisks.length > 0) risksRaw = allRisks.map(m => m[1].trim()).join("\n");
    }
    if (risksRaw) {
      planData.risks = risksRaw.split("\n").map(l => cleanText(l)).filter(l => l).map(l => l.replace(/^-\s*/, "")).filter(r => r);
    } else {
      const riskMatch = text.match(/riesgo[s]?[:\s]+(.+?)(?=\n|$)/i);
      if (riskMatch) planData.risks = [riskMatch[1]];
    }

    planData.aiModel = extractTag("aiModel") || extractTag("ai_model") || "Groq (Llama 3.3)";
    planData.reviewerModel = extractTag("reviewerModel") || extractTag("reviewer_model") || "Ollama (local)";

    let depsRaw = extractTag("dependencies");
    if (!depsRaw) {
      const allDeps = [...text.matchAll(/<dependencies>([\s\S]*?)<\/dependencies>/gi)];
      if (allDeps.length > 0) depsRaw = allDeps.map(m => m[1].trim()).join("\n");
    }
    if (depsRaw) {
      planData.dependencies = depsRaw.split("\n").map(l => cleanText(l)).filter(l => l).map(l => {
        const parts = l.split("@");
        const name = parts[0].trim().replace(/^-\s*/, "");
        return { name, version: parts[1] ? parts[1].split(" ")[0] : "*", verified: false };
      }).filter(d => d.name && d.name !== "Ninguna" && d.name !== "N/A" && d.name !== "ninguna");
    }

    if (!planData.steps || planData.steps.length === 0) {
      planData.steps = [{ order: 1, description: "Implementar la tarea", status: "pending" }];
    }

    return new Plan(planData);
  }

  render() {
    const line = "─".repeat(50);
    const yellow = "\x1b[33m";
    const cyan = "\x1b[36m";
    const green = "\x1b[32m";
    const red = "\x1b[31m";
    const reset = "\x1b[0m";

    let o = `\n${yellow}${line}${reset}\n`;
    o += `${yellow}📋 PLAN #${this.id} — ${this.title}${reset}\n`;
    o += `${yellow}${line}${reset}\n\n`;

    o += `📋 RESUMEN\n  ${this.summary}\n\n`;

    if (this.files.length > 0) {
      o += "📁 ARCHIVOS A CREAR / MODIFICAR\n";
      for (const f of this.files) {
        const icon = f.action === "create" ? "+" : f.action === "delete" ? "−" : "~";
        const color = f.action === "create" ? green : f.action === "delete" ? red : cyan;
        o += `  ${color}${icon}${reset} ${f.path}`;
        if (f.details) o += `  ${gray(f.details)}`;
        o += "\n";
      }
      o += "\n";
    }

    if (this.dependencies && this.dependencies.length > 0 && this.dependencies[0]?.name) {
      o += "📦 DEPENDENCIAS A INSTALAR\n";
      for (const d of this.dependencies) {
        if (d.name) {
          o += `  ${d.name}@${d.version} ${d.verified ? green + "✓" + reset : "🔍"}\n`;
        }
      }
      o += "\n";
    }

    o += `⏱ TIEMPO ESTIMADO\n  ~${this.estimatedTime}\n\n`;

    if (this.risks && this.risks.length > 0 && this.risks[0]) {
      o += "⚠️ RIESGOS DETECTADOS\n";
      for (const r of this.risks) {
        if (r) o += `  ${red}!${reset} ${r}\n`;
      }
      o += "\n";
    }

    o += "🔄 PASOS DE EJECUCIÓN\n";
    for (const s of this.steps) {
      const icon = s.status === "done" ? green + "✓" + reset : s.status === "running" ? yellow + "▶" + reset : s.status === "failed" ? red + "✗" + reset : " ";
      o += `  ${icon} ${s.order}. ${s.description}\n`;
    }
    o += "\n";

    o += `🧠 IA QUE EJECUTARÁ\n  ${this.aiModel}`;
    if (this.reviewerModel) o += ` → revisor: ${this.reviewerModel}`;
    if (this.source && this.source !== "primary") o += ` (${this.source})`;
    o += "\n\n";

    return o;
  }

  renderSimple() {
    return `PLAN #${this.id}: ${this.title}\n  ${this.summary.substring(0, 120)}\n  Archivos: ${(this.files||[]).filter(f => f.action === "create").length} crear, ${(this.files||[]).filter(f => f.action === "modify").length} modificar · Pasos: ${(this.steps||[]).length} · ~${this.estimatedTime}`;
  }
}

function gray(t) { return "\x1b[90m" + t + "\x1b[0m"; }

function buildPlanPrompt(task) {
  const project = scanProject();
  return {
    system: `Eres un arquitecto de software experto. Tu única tarea es generar planes detallados y estructurados.

REGLAS:
- Sé específico con rutas de archivos reales del proyecto.
- Los pasos deben ser accionables y concretos (no genéricos).
- Cada paso debe poder ejecutarse de forma independiente.
- No incluyas explicaciones adicionales fuera del XML.`,
    user: `Genera un plan detallado para:

TAREA: ${task}

CONTEXTO DEL PROYECTO:
- Nombre: ${project.name}
- Lenguajes: ${project.languages.join(", ")}
- Dependencias: ${project.dependencies.join(", ")}

Estructura actual del proyecto:
${project.structure.slice(0, 30).map(s => "  " + s).join("\n")}

Debes responder SOLO con XML exactamente en este formato (sin texto antes ni después):

<plan>
<title>Título descriptivo del plan</title>
<summary>Qué se va a hacer, en 2-3 líneas</summary>
<files>
  + src/archivo_nuevo.js (crear)
  ~ src/archivo_existente.js (modificar líneas X-Y)
  - src/archivo_obsoleto.js (eliminar)
</files>
<dependencies>
  libreria@version
</dependencies>
<estimatedTime>X minutos</estimatedTime>
<risks>
  - Descripción del riesgo 1
  - Descripción del riesgo 2
</risks>
<steps>
  1. Descripción concreta del paso 1
  2. Descripción concreta del paso 2
  3. Descripción concreta del paso 3
</steps>
<aiModel>Groq (Llama 3.3)</aiModel>
<reviewerModel>Ollama (local)</reviewerModel>
</plan>`
  };
}

async function callModel(messages, onChunk) {
  let full = "";
  await chatStream(messages, (chunk) => {
    full += chunk;
    if (onChunk) onChunk(chunk);
  });
  return full;
}

async function tryGenerateWithProvider(provider, task) {
  const cfgPath = resolveConfig();
  const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf-8"));
  const originalProvider = cfg.provider;
  const originalModel = cfg.model;
  const originalKey = cfg.apiKey;

  try {
    if (provider === "ollama") {
      cfg.provider = "ollama";
      cfg.model = task.includes("llama3") ? "llama3.2" : "llama3.2";
      cfg.endpoint = "http://localhost:11434/api/chat";
      delete cfg.apiKey;
    }
    fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));

    const prompt = buildPlanPrompt(task);
    const result = await callModel([
      { role: "system", content: prompt.system },
      { role: "user", content: prompt.user }
    ]);
    return result;
  } catch (e) {
    return null;
  } finally {
    cfg.provider = originalProvider;
    cfg.model = originalModel;
    cfg.endpoint = originalProvider === "ollama" ? "http://localhost:11434/api/chat" :
      originalProvider === "groq" ? "https://api.groq.com/openai/v1/chat/completions" : cfg.endpoint;
    if (originalKey) cfg.apiKey = originalKey;
    fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));
  }
}

export async function generatePlan(task) {
  const cfgPath = resolveConfig();
  let cfg = {};
  try { cfg = JSON.parse(fs.readFileSync(cfgPath, "utf-8")); } catch(e) {}

  const plan = new Plan({
    title: "Plan para: " + task.substring(0, 60),
    summary: "Generando...",
    steps: [{ order: 1, description: "Cargando plan...", status: "pending" }]
  });

  const prompt = buildPlanPrompt(task);

  let fullResponse = "";
  try {
    await callModel([
      { role: "system", content: prompt.system },
      { role: "user", content: prompt.user }
    ], (chunk) => { fullResponse += chunk; });
  } catch (e) {
    plan.summary = `Error generando plan: ${e.message}`;
    plan.steps = [{ order: 1, description: `Ejecutar: ${task}`, status: "pending" }];
    return plan;
  }

  const xmlMatch = fullResponse.match(/<plan>([\s\S]*?)<\/plan>/i);
  const parsed = xmlMatch ? Plan.parse(`<plan>${xmlMatch[1]}</plan>`) : Plan.parse(fullResponse);

  parsed.id = plan.id;
  return parsed;
}

export async function generatePlanWithVote(task) {
  const plan = await generatePlan(task);
  plan.source = "primary";

  let hasOllama = false;
  try {
    const result = await tryGenerateWithProvider("ollama", task);
    if (result) {
      hasOllama = true;
      const xmlMatch2 = result.match(/<plan>([\s\S]*?)<\/plan>/i);
      const plan2 = xmlMatch2 ? Plan.parse(`<plan>${xmlMatch2[1]}</plan>`) : Plan.parse(result);
      plan2.source = "ollama (secundario)";

      if (plan2.steps.length > plan.steps.length || (plan2.steps.length === plan.steps.length && plan2.files.length > plan.files.length)) {
        plan.title = plan2.title;
        plan.summary = plan2.summary;
        plan.files = plan2.files;
        plan.dependencies = plan2.dependencies;
        plan.steps = plan2.steps;
        plan.risks = plan2.risks;
        plan.estimatedTime = plan2.estimatedTime;
        plan.source = "ollama (votación: mejor plan)";
      } else {
        plan.source = "groq (votación: mejor plan)";
      }
      plan.reviewerModel = "Gemini (evaluación)";
    }
  } catch (e) {}

  return plan;
}

export async function executePlan(plan, onStepUpdate) {
  plan.status = "executing";

  for (const step of plan.steps) {
    if (plan.status === "cancelled") break;

    step.status = "running";
    if (onStepUpdate) onStepUpdate(plan);

    const stepPrompt = `Ejecutando PLAN #${plan.id}: ${plan.title}

PASO ${step.order}: ${step.description}

Contexto del plan:
${plan.render()}

IMPORTANTE:
1. Usa las herramientas disponibles (readFile, writeFile, patchFile, runCommand, searchWeb).
2. Completa SOLO este paso, no hagas pasos adicionales.
3. Cuando termines, responde: ✓ PASO ${step.order} COMPLETADO
4. Si el paso ya está hecho o no requiere acción, responde: ✓ PASO ${step.order} OMITIDO`;

    try {
      let response = "";
      await callModel([
        { role: "system", content: "Executas planes de software paso a paso. Usas herramientas para completar cada paso." },
        { role: "user", content: stepPrompt }
      ], (chunk) => { response += chunk; });

      const completed = response.includes("COMPLETADO") || response.includes("✓") || response.includes("OMITIDO");
      step.status = completed ? "done" : "failed";
      step.result = response.substring(0, 200);

      if (completed) {
        const files = getModifiedFiles();
        if (files.length > 0) {
          let reviewOk = true;
          for (const f of files) {
            const review = await reviewCode(f);
            if (review.issues && review.issues.length > 0) {
              const errors = review.issues.filter(i => i.severity === "error");
              if (errors.length > 0) {
                reviewOk = false;
                step.status = "failed";
                step.result += `\n\n⚠️ REVISIÓN detectó ${errors.length} error(es) en ${f}. Revisa y corrige.`;
                break;
              }
            }
          }
          if (reviewOk) {
            step.result += `\n\n✅ REVISIÓN: código limpio (${files.length} archivo(s) verificado(s))`;
          }
          clearModifiedFiles();
        }
      }

      if (!completed) {
        plan.status = "failed";
        if (onStepUpdate) onStepUpdate(plan);
        break;
      }

      if (onStepUpdate) onStepUpdate(plan);
    } catch (e) {
      step.status = "failed";
      plan.status = "failed";
      if (onStepUpdate) onStepUpdate(plan);
      break;
    }
  }

  if (plan.steps.every(s => s.status === "done")) {
    plan.status = "completed";
  }
  if (onStepUpdate) onStepUpdate(plan);
  return plan;
}
