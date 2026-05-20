import { execSync } from "node:child_process";
import fs from "node:fs";
import chalk from "chalk";
import { resolveConfig, APP_NAME } from "../core/config.js";
import { scanProject } from "../core/indexer.js";

export function handleInit() {
  console.log(chalk.green(`Inicializando ${APP_NAME} en el proyecto...`));
  const config = {
    provider: "ollama",
    model: "llama3",
    endpoint: "http://localhost:11434/api/chat",
    temperature: 0.7,
    maxTokens: 4096,
    systemPrompt: "Eres un asistente de desarrollo experto.",
    mcpServers: {
      filesystem: {
        command: "node",
        args: ["mcp-servers/filesystem-server.js"]
      },
      terminal: {
        command: "node",
        args: ["mcp-servers/terminal-server.js"]
      },
      web: {
        command: "node",
        args: ["mcp-servers/web-server.js"]
      },
      github: {
        command: "node",
        args: ["mcp-servers/github-server.js"]
      }
    }
  };
  const cfgPath = resolveConfig();
  if (!fs.existsSync(cfgPath)) {
    fs.writeFileSync(cfgPath, JSON.stringify(config, null, 2));
    console.log(chalk.blue(`Creado ${cfgPath}`));
  } else {
    console.log(chalk.yellow(`${cfgPath} ya existe`));
  }
  if (!fs.existsSync("package.json")) {
    execSync("npm init -y", { stdio: "inherit" });
  }
  console.log(chalk.gray("🔍 Escaneando proyecto..."));
  const idx = scanProject(".");
  console.log(chalk.gray(`   ${idx.files} archivos indexados (${idx.time}ms)`));
  console.log(chalk.green(`${APP_NAME} listo. Usa '${APP_NAME.toLowerCase()}' para iniciar el chat interactivo.`));
}
