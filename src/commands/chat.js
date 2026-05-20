import { chatStream } from "../core/llm.js";
import { getSystemContext } from "../core/context.js";
import { loadHistory, saveHistory, clearHistory, loadLongTermMemory, saveLongTermMemory } from "../core/memory.js";
import { clearScratchpad } from "../core/working_memory.js";
import { Dashboard } from "../ui/Dashboard.js";
import { tools } from "../core/tools.js";
import { agents } from "../core/agents.js";
import { initMcpServers, isMcpTool, callMcpTool } from "../core/mcp_client.js";
import { generatePlan, executePlan } from "../core/planner.js";
import { reviewCode, formatReview, autoFix } from "../core/reviewer.js";
import { runPipeline } from "../core/orchestrator.js";
import { memoryStore } from "../core/long_term_memory.js";
import { loadIndex, getRelevantContext, getIndexSummary } from "../core/indexer.js";
import { formatErrorMessage } from "../core/errors.js";

export async function handleChat() {
  await initMcpServers(); 

  // Background index load
  loadIndex();
  setTimeout(async () => {
    const { scanProject } = await import("../core/indexer.js");
    try { scanProject("."); } catch (e) {}
  }, 100);

  let currentAgent = agents.Orchestrator;
  let pendingPlan = null;

  let messages = loadHistory();
  if (messages.length === 0) {
    messages.push({ role: "system", content: getSystemContext(currentAgent) });
  } else {
    messages[0] = { role: "system", content: getSystemContext(currentAgent) };
  }

  let isGenerating = false;

  const dashboard = new Dashboard(async (input) => {
    if (isGenerating) return;

    if (pendingPlan) {
      const a = input.toLowerCase().trim();
      if (a === "s" || a === "si" || a === "y" || a === "yes" || a === "aprobar" || a === "ejecutar") {
        const plan = pendingPlan;
        pendingPlan = null;
        dashboard.appendSystemMessage("✅ Plan aprobado. Ejecutando...");
        memoryStore.addDecision(`Plan #${plan.id}: ${plan.title}`, "Plan aprobado y ejecutado", plan.summary);
        isGenerating = true;
        await executePlan(plan, (updatedPlan) => {
          dashboard.appendSystemMessage(`Paso ${updatedPlan.steps.filter(s => s.status === "done" || s.status === "failed").length}/${updatedPlan.steps.length} completado.`);
        });
        if (plan.status === "completed") {
          dashboard.appendSystemMessage("✅ Plan completado exitosamente!");
          memoryStore.remember(`Plan #${plan.id} completado: ${plan.title}`, { type: "plan_complete", title: plan.title });
        } else if (plan.status === "failed") {
          dashboard.appendSystemMessage("❌ El plan falló en uno de los pasos.");
        }
        isGenerating = false;
        return;
      } else if (a === "no" || a === "n" || a === "rechazar") {
        pendingPlan = null;
        dashboard.appendSystemMessage("⏭ Plan rechazado.");
        return;
      } else if (a.startsWith("m ") || a.startsWith("modificar ")) {
        const modifications = a.replace(/^m\s+/, "").replace(/^modificar\s+/, "");
        dashboard.appendSystemMessage(`Modificando plan: ${modifications}...`);
        pendingPlan = null;
        isGenerating = true;
        const task = input;
        const newPlan = await generatePlan(task + "\nModificaciones: " + modifications);
        pendingPlan = newPlan;
        dashboard.appendSystemMessage("🔄 Plan modificado:\n" + newPlan.renderSimple());
        dashboard.appendSystemMessage("¿Aceptas el plan modificado? (s/n)");
        isGenerating = false;
        return;
      } else {
        pendingPlan = null;
      }
    }
    
    if (input === "/clear") {
      clearHistory();
      clearScratchpad();
      dashboard.updateScratchpad();
      currentAgent = agents.Orchestrator;
      messages = [{ role: "system", content: getSystemContext(currentAgent) }];
      dashboard.appendSystemMessage("Historial y memoria borrados.");
      return;
    }
    if (input === "/help") {
      dashboard.appendSystemMessage("Comandos: /exit, /clear, /plan <tarea>, /plan --vote <tarea>, /review <archivo> [--fix], /auto <tarea>, /memory [query], /help\n   /plan: genera plan detallado y lo ejecuta paso a paso\n   /plan --vote: usa 2 IAs y elige la mejor respuesta\n   /review: revisa código en busca de bugs y vulnerabilidades\n   /auto: pipeline multi-agente completo (Arquitecto→Coder→Reviewer→Tester→Debugger)\n   /memory: consulta la memoria del proyecto");
      return;
    }

    if (input.startsWith("/memory")) {
      const query = input.slice(8).trim();
      if (!query || query === "diary" || query === "diario") {
        const diary = memoryStore.getDiary(15);
        dashboard.appendSystemMessage("📔 Diario del proyecto:\n" + (diary || "  Vacío"));
      } else if (query === "profile" || query === "perfil") {
        const p = memoryStore.getProfile();
        dashboard.appendSystemMessage("👤 Perfil:\n  Lenguajes: " + (p.languages.join(", ") || "ninguno") + "\n  Convenciones: " + (p.conventions.join(", ") || "ninguna"));
      } else {
        const results = memoryStore.recall(query, 5);
        if (results.length === 0) {
          dashboard.appendSystemMessage("🔍 No se encontraron resultados para: " + query);
        } else {
          let msg = "🔍 Resultados:\n";
          for (const r of results) {
            msg += `- ${r.file || r.title}: ${r.text.substring(0, 80)}...\n`;
          }
          dashboard.appendSystemMessage(msg);
        }
      }
      return;
    }

    if (input.startsWith("/review")) {
      const rest = input.slice(7).trim();
      const parts = rest.split(/\s+/);
      const filePath = parts[0];
      const opts = { fix: parts.includes("--fix") };

      if (!filePath) {
        dashboard.appendSystemMessage("Uso: /review <archivo> [--fix]\nRevisa código en busca de bugs, vulnerabilidades y malas prácticas.\n--fix: auto-corrige los issues detectados.");
        return;
      }

      isGenerating = true;
      dashboard.appendSystemMessage(`🔍 Revisando ${filePath}...`);
      try {
        const result = await reviewCode(filePath);
        const msg = formatReview(result);
        dashboard.appendSystemMessage(msg);

        if (opts.fix && result.issues && result.issues.length > 0) {
          dashboard.appendSystemMessage("🔧 Auto-corrigiendo...");
          const fixResult = await autoFix(filePath, result.issues);
          dashboard.appendSystemMessage(`✓ Corregidos ${fixResult.fixed}/${fixResult.total} issues.`);
        }
      } catch (e) {
        dashboard.appendSystemMessage(formatErrorMessage(e));
      }
      isGenerating = false;
      return;
    }

    if (input.startsWith("/auto") || input.startsWith("/pipeline")) {
      const task = input.includes(" ") ? input.slice(input.indexOf(" ") + 1).trim() : "";
      if (!task) {
        dashboard.appendSystemMessage("Uso: /auto <tarea>\nEjecuta el pipeline multi-agente: Arquitecto→Coder→Reviewer→Tester→Debugger");
        return;
      }
      isGenerating = true;
      dashboard.appendSystemMessage(`🚀 Pipeline: ${task}`);
      try {
        const result = await runPipeline(task);
        if (result.ok) {
          dashboard.appendSystemMessage(`✅ Pipeline completado en ${result.attempts} iteración(es). Archivos: ${(result.files || []).join(", ") || "ninguno"}`);
        } else {
          dashboard.appendSystemMessage(`❌ Pipeline falló después de ${result.attempts} iteración(es). ${result.error || ""}`);
        }
      } catch (e) {
        dashboard.appendSystemMessage(formatErrorMessage(e));
      }
      isGenerating = false;
      return;
    }

    if (input.startsWith("/plan ")) {
      const task = input.slice(6);
      isGenerating = true;
      dashboard.appendSystemMessage("🧠 Generando plan...");
      try {
        const plan = await generatePlan(task);
        pendingPlan = plan;
        dashboard.appendSystemMessage(plan.render());
        dashboard.appendSystemMessage("\n¿Aceptas este plan? (s/n) o 'modificar: <cambios>'");
      } catch (e) {
        dashboard.appendSystemMessage(`Error generando plan: ${e.message}`);
      }
      isGenerating = false;
      return;
    }

    // Smart context: inject relevant files based on user query
    loadIndex();
    const keywords = input.split(/\s+/).filter(w => w.length > 3).slice(0, 5).join(" ");
    const relevantFiles = getRelevantContext(keywords || input, 3);
    if (relevantFiles.length > 0) {
      let fileCtx = "\n📄 Archivos relevantes:\n";
      for (const f of relevantFiles) {
        fileCtx += `\n### ${f.file}\n\`\`\`\n${f.content.substring(0, 500)}\n\`\`\`\n`;
      }
      messages.push({ role: "system", content: fileCtx });
    }

    messages.push({ role: "user", content: input });
    isGenerating = true;

    async function processModel() {
      // Re-inject the right system prompt in case the agent changed or scratchpad updated
      messages[0] = { role: "system", content: getSystemContext(currentAgent) };
      
      dashboard.startAssistantMessage(currentAgent.role);
      let responseText = "";

      try {
        responseText = await chatStream(messages, (chunk) => {
          dashboard.appendAssistantChunk(chunk);
        });
        messages.push({ role: "assistant", content: responseText });
        
        const { summaryUpdateNeeded, evicted, newMessages } = saveHistory(messages);
        messages = newMessages;

        if (summaryUpdateNeeded && evicted.length > 0) {
           await updateLongTermMemory(evicted);
        }

        const delegateMatch = responseText.match(/<delegate>([\s\S]*?)<\/delegate>/);
        if (delegateMatch) {
          try {
            const delReq = JSON.parse(delegateMatch[1].trim());
            const target = agents[delReq.agent];
            if (target) {
              dashboard.appendSystemMessage(`Delegando a ${target.role}...`);
              currentAgent = target;
              messages.push({ role: "user", content: `(Delegado por Orquestador): ${delReq.task}` });
              await processModel();
              return; 
            }
          } catch(e) {}
        }

        const toolMatch = responseText.match(/<tool_call>([\s\S]*?)<\/tool_call>/);
        if (toolMatch) {
          try {
            const toolReq = JSON.parse(toolMatch[1].trim());
            dashboard.appendSystemMessage(`Ejecutando herramienta: ${toolReq.tool}...`);
            
            let result = "";
            if (isMcpTool(toolReq.tool)) {
              result = await callMcpTool(toolReq.tool, toolReq.args);
            } else if (toolReq.tool === "runCommand") {
              result = tools.runCommand(toolReq.args.cmd);
            } else if (toolReq.tool === "readFile") {
              result = tools.readFile(toolReq.args.filePath);
            } else if (toolReq.tool === "listDirectory") {
              result = tools.listDirectory(toolReq.args.dirPath);
            } else if (toolReq.tool === "searchFiles") {
              result = tools.searchFiles(toolReq.args.query);
            } else if (toolReq.tool === "writeFile") {
              result = tools.writeFile(toolReq.args.filePath, toolReq.args.content);
              dashboard.initSidebar(); // refresh file tree UI
            } else if (toolReq.tool === "patchFile") {
              result = tools.patchFile(toolReq.args.filePath, toolReq.args.searchBlock, toolReq.args.replaceBlock);
            } else if (toolReq.tool === "executeScript") {
              result = tools.executeScript(toolReq.args.language, toolReq.args.code);
            } else if (toolReq.tool === "writeScratchpad") {
              result = tools.writeScratchpad(toolReq.args.key, toolReq.args.value);
              dashboard.updateScratchpad();
            } else if (toolReq.tool === "readScratchpad") {
              result = tools.readScratchpad(toolReq.args.key);
            } else if (toolReq.tool === "searchWeb") {
              result = await tools.searchWeb(toolReq.args.query);
            } else if (toolReq.tool === "fetchUrl") {
              result = await tools.fetchUrl(toolReq.args.url);
            } else {
              result = "Herramienta desconocida.";
            }

            dashboard.appendSystemMessage(`Resultado:\n${(result || "").substring(0, 500)}...`);
            messages.push({ role: "user", content: `Resultado de la herramienta:\n${result}\nContinúa con la tarea.` });
            
            await processModel();
            return;
          } catch (e) {
             dashboard.appendSystemMessage(`Error invocando tool: ${e.message}. Pidiendo corrección al LLM...`);
             messages.push({ role: "user", content: `Error parseando el JSON de tu tool_call: ${e.message}. Asegúrate de enviar un JSON válido y de abrir/cerrar exactamente con <tool_call> y </tool_call>. Corrige el error y vuelve a intentarlo.` });
             await processModel();
             return;
          }
        }
        
        // Reset to Orchestrator for next user input
        currentAgent = agents.Orchestrator;
        
      } catch (e) {
        dashboard.appendSystemMessage(formatErrorMessage(e));
        messages.pop();
      }
      
      dashboard.finishAssistantMessage();
    }

    await processModel();
    isGenerating = false;
  });
  
  async function updateLongTermMemory(evictedMessages) {
    try {
       const oldMem = loadLongTermMemory();
       const textToSummarize = evictedMessages.map(m => `${m.role}: ${m.content}`).join("\n");
       const summaryPrompt = `Eres un agente de memoria. Tienes la memoria antigua y nuevos mensajes que han salido de la ventana de contexto. Genera un resumen compacto (máx 100 palabras) de los hechos técnicos clave que deben recordarse para el futuro del proyecto (decisiones, bugs arreglados, reglas de estilo, configuraciones hechas). NO pierdas información clave antigua.
       
       Memoria antigua:
       ${oldMem || "Ninguna"}
       
       Mensajes nuevos:
       ${textToSummarize}
       
       Devuelve SOLO el nuevo resumen de memoria:`;
       
       let newMem = "";
       await chatStream([{ role: "user", content: summaryPrompt }], (chunk) => {
         newMem += chunk;
       });
       
       saveLongTermMemory(newMem.trim());
       dashboard.appendSystemMessage(`Memoria a largo plazo actualizada (Ahorro de tokens activo).`);
    } catch(e) {
       // Silently ignore
    }
  }
}
