#!/usr/bin/env node
import { Command } from "commander";
import chalk from "chalk";
import { APP_NAME, APP_VERSION, APP_TAGLINE } from "./core/config.js";
import { handleInit } from "./commands/init.js";
import { handleSuggest } from "./commands/suggest.js";
import { handleEdit } from "./commands/edit.js";
import { handleRun } from "./commands/run.js";
import { handleGit } from "./commands/git.js";
import { handleChat } from "./commands/chat.js";
import { handleTree } from "./commands/tree.js";
import { handleModels } from "./commands/models.js";
import { handleSetModel } from "./commands/set-model.js";
import { handleSetApiKey } from "./commands/set-apikey.js";
import { handlePlan } from "./commands/plan.js";
import { handleMemory } from "./commands/memory.js";
import { handleSandbox } from "./commands/sandbox.js";
import { handleMcp } from "./commands/mcp.js";
import { handleReview } from "./commands/review.js";
import { handleAuto } from "./commands/auto.js";
import { handleTiers } from "./commands/tiers.js";
import { handleIndexCmd } from "./commands/indexer.js";
import { handlePreview } from "./commands/preview.js";
import { handleDeploy } from "./commands/deploy.js";
import { showHelp } from "./commands/help.js";

export function runCLI() {
  const program = new Command();
  program
    .name(APP_NAME.toLowerCase())
    .description(`${APP_NAME} — ${APP_TAGLINE}`)
    .version(APP_VERSION);

  program
    .command("init")
    .description(`Inicializa el proyecto con configuración de ${APP_NAME}`)
    .action(handleInit);

  program
    .command("chat")
    .description("Inicia una sesión de chat interactiva (REPL)")
    .action(handleChat);

  program
    .command("tree")
    .description("Muestra la estructura del proyecto")
    .action(handleTree);

  program
    .command("suggest <prompt>")
    .description("Obtiene una sugerencia o explicación del LLM")
    .action(handleSuggest);

  const editCmd = program.command("edit")
    .description("Edita un archivo usando lenguaje natural o modo quirúrgico");

  editCmd.command("llm <file> <instruction>")
    .description("Edita con IA usando lenguaje natural")
    .action((file, instruction) => handleEdit(file, instruction, {}));

  editCmd.command("show <file> <function>")
    .description("Muestra función/clase sin editar (AST)")
    .action((file, func) => handleEdit(file, func, { show: true }));

  editCmd.command("sniper <file> <function> <code>")
    .description("Reemplaza UNA función exacta con nuevo código")
    .action((file, func, code) => handleEdit(file, func, { sniper: code }));

  editCmd.command("snapshots <file>")
    .description("Lista snapshots del archivo")
    .action((file) => handleEdit(file, null, { snapshots: true }));

  editCmd.command("restore <file> <snapshot>")
    .description("Restaura un snapshot")
    .action((file, snap) => handleEdit(file, null, { restore: snap }));

  editCmd.command("help")
    .description("Muestra ayuda de edición")
    .action(() => handleEdit(null, null, { help: true }));

  program
    .command("run <cmd...>")
    .description("Ejecuta un comando del sistema y muestra la salida")
    .action(handleRun);

  program
    .command("git <subcmd...>")
    .description("Pasa comandos a git (commit, push, status, etc.)")
    .action(handleGit);

  program
    .command("models")
    .description("Lista los modelos disponibles y los instalados localmente")
    .action(handleModels);

  program
    .command("set-model <proveedor> <modelo>")
    .description("Cambia el modelo activo (proveedor: ollama, openai, anthropic, groq)")
    .action(handleSetModel);

  program
    .command("set-apikey <proveedor> <api-key>")
    .description("Configura la API key para openai, anthropic o groq")
    .action(handleSetApiKey);

  program
    .command("plan <task>")
    .description("Genera un plan detallado y lo ejecuta paso a paso")
    .action(handlePlan);

  program
    .command("memory [query]")
    .description("Consulta la memoria del proyecto (diary, profile, decisions, o búsqueda)")
    .action(handleMemory);

  program
    .command("sandbox [action] [file]")
    .description("Modo sandbox: prueba cambios sin riesgo (start, status, diff, apply, discard)")
    .action(handleSandbox);

  program
    .command("review [file]")
    .description("Revisa código buscando bugs, vulnerabilidades y malas prácticas. Usa --fix para auto-corregir.")
    .option("--fix", "Auto-corrige los issues encontrados")
    .action(handleReview);

  program
    .command("mcp [action]")
    .description("Muestra estado de servidores MCP y herramientas disponibles")
    .action(handleMcp);

  const autoCmd = program
    .command("auto [task]")
    .description("Pipeline multi-agente: Arquitecto→Coder→Reviewer→Tester→Debugger (loop automático)")
    .action(handleAuto);

  autoCmd.option("--list", "Muestra los agentes disponibles");

  program
    .command("tiers")
    .description("Muestra la configuración de modelos por agente")
    .action(handleTiers);

  program
    .command("index [query]")
    .description("Índice de proyecto en vivo. Busca funciones, clases, archivos al instante")
    .option("--watch", "Inicia file watcher en tiempo real")
    .action(handleIndexCmd);

  program
    .command("preview")
    .description("Inicia servidor de preview en vivo con hot reload")
    .option("--browse", "Abre el navegador automáticamente")
    .option("--port <num>", "Puerto del servidor")
    .action(handlePreview);

  program
    .command("deploy [platform]")
    .description("Deploy 1-click a Vercel o Railway. Detecta el proyecto automáticamente.")
    .option("--auto", "Elige la mejor plataforma automáticamente")
    .action(handleDeploy);

  program
    .command("help")
    .description("Muestra ayuda detallada de todos los comandos")
    .action(showHelp);

  if (process.argv.length <= 2) {
    handleChat();
  } else {
    program.parse(process.argv);
  }
}
