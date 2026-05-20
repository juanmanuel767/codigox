import chalk from "chalk";
import { APP_NAME, APP_VERSION, APP_TAGLINE } from "../core/config.js";

export function showHelp() {
  console.log(chalk.blue.bold(`\n${APP_NAME} v${APP_VERSION} — ${APP_TAGLINE}\n`));
  console.log(chalk.white("Uso: codigox <comando> [opciones]\n"));

  const commands = [
    ["chat", "Inicia el chat interactivo (TUI)"],
    ["init", "Inicializa configuración en el proyecto"],
    [""],
    ["plan <tarea>", "Genera un plan detallado y lo ejecuta paso a paso"],
    ["plan --vote <tarea>", "Usa 2 IAs, elige la mejor respuesta"],
    ["auto <tarea>", "Pipeline multi-agente: Arquitecto→Coder→Reviewer→Tester→Debugger"],
    [""],
    ["edit llm <file> <inst>", "Edita archivo con IA usando lenguaje natural"],
    ["edit show <file> <func>", "Muestra función/clase exacta (AST)"],
    ["edit sniper <file> <func> <code>", "Reemplaza UNA función exacta"],
    ["edit snapshots <file>", "Lista snapshots del archivo"],
    ["edit restore <file> <snap>", "Restaura un snapshot"],
    [""],
    ["review <file>", "Revisa código: bugs, vulnerabilidades, malas prácticas"],
    ["review <file> --fix", "Revisa y auto-corrige"],
    [""],
    ["memory [query]", "Memoria del proyecto: diary, profile, decisions, o búsqueda"],
    ["index [query]", "Índice en vivo: busca funciones, clases, archivos al instante"],
    ["index --watch", "File watcher en tiempo real"],
    [""],
    ["sandbox start", "Inicia modo sandbox (cambios aislados)"],
    ["sandbox status|diff|apply|discard", "Gestiona el sandbox"],
    [""],
    ["mcp", "Estado de servidores MCP y herramientas"],
    ["tiers", "Modelos usados por cada agente del pipeline"],
    ["preview", "Servidor de preview en vivo con hot reload"],
    ["preview --browse", "Preview + abre navegador"],
    ["deploy [vercel|railway]", "Deploy 1-click"],
    [""],
    ["models", "Lista modelos disponibles"],
    ["set-model <prov> <modelo>", "Cambia el modelo activo"],
    ["set-apikey <prov> <key>", "Configura API key"],
    ["tree", "Muestra estructura del proyecto"],
    ["suggest <pregunta>", "Pregunta rápida al LLM"],
    ["run <cmd>", "Ejecuta comando shell"],
    ["git <subcmd>", "Pasa comandos a git"],
  ];

  for (const [cmd, desc] of commands) {
    if (!cmd && !desc) { console.log(""); continue; }
    if (!desc) { console.log(chalk.gray(`  ── ${cmd} ──`)); continue; }
    console.log(`  ${chalk.cyan(cmd.padEnd(32))} ${chalk.gray(desc)}`);
  }

  console.log(chalk.blue.bold("\nAtajos del Dashboard (codigox chat):\n"));
  const shortcuts = [
    ["Tab", "Cambia foco entre paneles"],
    ["Ctrl+T", "Abrir/cerrar terminal"],
    ["Ctrl+P", "Abrir/cerrar preview"],
    ["↑↓", "Navegar árbol / Scroll preview"],
    ["/", "Buscar archivos"],
    ["e", "Editar archivo"],
    ["r", "Refrescar árbol"],
    ["Enter", "Abrir archivo / Expandir carpeta"],
    ["PageUp/Down", "Scroll rápido"],
  ];
  for (const [key, desc] of shortcuts) {
    console.log(`  ${chalk.yellow(key.padEnd(16))} ${chalk.gray(desc)}`);
  }

  console.log(`\n${chalk.gray("Documentación completa:")} ${chalk.underline("https://codigox.dev")}\n`);
}
