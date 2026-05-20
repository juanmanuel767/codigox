import chalk from "chalk";
import { execSync } from "node:child_process";
import fs from "node:fs";
import { resolveConfig, APP_NAME } from "../core/config.js";

const SUPPORTED_MODELS = {
  ollama: {
    name: "Ollama (local)",
    models: ["llama3", "llama3.1", "llama3.2", "codellama", "mistral", "phi3", "codestral", "qwen2", "phi", "gemma2", "llava"],
    description: "Modelos locales instalados en tu máquina"
  },
  openrouter: {
    name: "OpenRouter (gratis)",
    models: ["openai/gpt-4o-mini", "google/gemma-2-9b-it", "meta-llama/llama-3.1-8b-instruct", "mistralai/mistral-7b-instruct", "anthropic/claude-3-haiku", "deepseek/deepseek-chat"],
    description: "Muchos modelos gratuitos via OpenRouter"
  },
  openai: {
    name: "OpenAI",
    models: ["gpt-4o", "gpt-4o-mini", "gpt-4-turbo", "gpt-3.5-turbo"],
    description: "Requiere API key (tienen tier gratuito)"
  },
  anthropic: {
    name: "Anthropic (Claude)",
    models: ["claude-3-5-sonnet", "claude-3-opus", "claude-3-haiku"],
    description: "Requiere API key (tienen tier gratuito)"
  },
  groq: {
    name: "Groq",
    models: ["llama-3.1-70b-versatile", "llama-3.1-8b-instant", "mixtral-8x7b-32768"],
    description: "Gratis con quota generosa"
  }
};

export async function handleModels() {
  const cfgPath = resolveConfig();
  let currentConfig = {};
  if (fs.existsSync(cfgPath)) {
    try {
      currentConfig = JSON.parse(fs.readFileSync(cfgPath, "utf-8"));
    } catch (e) {}
  }

  console.log(chalk.blue.bold(`\n📦 Modelos disponibles en ${APP_NAME}\n`));

  for (const [key, provider] of Object.entries(SUPPORTED_MODELS)) {
    const isActive = currentConfig.provider === key;
    console.log(chalk.bold(`${isActive ? "✓" : " "} ${provider.name}`));
    console.log(chalk.gray(`   ${provider.description}`));
    console.log(chalk.cyan(`   Modelos: ${provider.models.join(", ")}\n`));
  }

  console.log(chalk.yellow("💡 Para usar un modelo, ejecuta:"));
  console.log(chalk.cyan(`   ${APP_NAME.toLowerCase()} set-model <proveedor> <modelo>`));
  console.log(chalk.gray(`   Ejemplo: ${APP_NAME.toLowerCase()} set-model ollama llama3\n`));

  console.log(chalk.blue("🔍 Modelos Ollama instalados localmente:"));
  try {
    const output = execSync("ollama list", { encoding: "utf-8" });
    const lines = output.split("\n").filter(l => l.trim() && !l.startsWith("NAME"));
    if (lines.length === 0) {
      console.log(chalk.gray("   Ninguno. Ejecuta 'ollama pull <modelo>' para instalar."));
    } else {
      for (const line of lines.slice(0, 10)) {
        const parts = line.trim().split(/\s+/);
        if (parts[0]) {
          console.log(chalk.green(`   • ${parts[0]}`) + chalk.gray(` (${parts.slice(1).join(" ").trim()})`));
        }
      }
    }
  } catch (e) {
    console.log(chalk.gray("   Ollama no está instalado o no está corriendo."));
    console.log(chalk.gray("   Instala desde: https://ollama.com"));
  }
  console.log("");
}