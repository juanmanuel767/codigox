import chalk from "chalk";
import { getMcpToolsPrompt } from "../core/mcp_client.js";
import fs from "node:fs";
import path from "node:path";
import { resolveConfig } from "../core/config.js";

export function handleMcp(action) {
  if (!action || action === "status") {
    console.log(chalk.blue.bold("\n🔌 Servidores MCP configurados\n"));

    try {
      const cfg = JSON.parse(fs.readFileSync(resolveConfig(), "utf-8"));
      const servers = cfg.mcpServers || {};

      if (Object.keys(servers).length === 0) {
        console.log(chalk.gray("  No hay servidores MCP configurados."));
        console.log(chalk.gray("  Ejecuta 'codigox init' para configurarlos.\n"));
        return;
      }

      for (const [name, config] of Object.entries(servers)) {
        const cmd = config.command + " " + (config.args || []).join(" ");
        console.log(`  ${chalk.green("✓")} ${chalk.cyan(name)}`);
        console.log(`    ${chalk.gray(cmd)}`);
      }
      console.log("");

      const toolsPrompt = getMcpToolsPrompt();
      if (toolsPrompt) {
        console.log(chalk.blue("Herramientas disponibles:"));
        const lines = toolsPrompt.split("\n").filter(l => l.includes('"'));
        for (const line of lines.slice(0, 15)) {
          const match = line.match(/- "(\w+)"(.*)/);
          if (match) {
            console.log(`  ${chalk.yellow("→")} ${chalk.cyan(match[1])}${chalk.gray(match[2] || "")}`);
          }
        }
        console.log("");
      }
    } catch (e) {
      console.log(chalk.red(`Error: ${e.message}\n`));
    }
    return;
  }

  if (action === "help" || action === "--help") {
    console.log(chalk.cyan("\nComandos MCP:"));
    console.log(chalk.gray("  mcp           — Muestra estado de servidores y herramientas"));
    console.log(chalk.gray("  mcp status    — Igual que mcp solo"));
    console.log("");
  }
}
