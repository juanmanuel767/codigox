import chalk from "chalk";
import fs from "node:fs";
import { resolveConfig, APP_NAME } from "../core/config.js";

const PROVIDER_ENDPOINTS = {
  ollama: "http://localhost:11434/api/chat",
  openai: "https://api.openai.com/v1/chat/completions",
  openrouter: "https://openrouter.ai/api/v1/chat/completions",
  anthropic: "https://api.anthropic.com/v1/messages",
  groq: "https://api.groq.com/openai/v1/chat/completions"
};

export function handleSetModel(provider, model) {
  if (!provider || !model) {
    console.log(chalk.red(`Usage: ${APP_NAME.toLowerCase()} set-model <proveedor> <modelo>`));
    console.log(chalk.gray("Proveedores: ollama, openai, anthropic, groq"));
    console.log(chalk.gray("Ejemplo: codigox set-model ollama llama3"));
    process.exit(1);
  }

  const cfgPath = resolveConfig();
  let config = {};

  if (fs.existsSync(cfgPath)) {
    try {
      config = JSON.parse(fs.readFileSync(cfgPath, "utf-8"));
    } catch (e) {
      console.log(chalk.yellow("⚠️ Configuración corrupta, creando nueva..."));
    }
  }

  const normalizedProvider = provider.toLowerCase();

  if (!PROVIDER_ENDPOINTS[normalizedProvider]) {
    console.log(chalk.red(`Proveedor desconocido: ${provider}`));
    console.log(chalk.gray("Proveedores disponibles: " + Object.keys(PROVIDER_ENDPOINTS).join(", ")));
    process.exit(1);
  }

  config.provider = normalizedProvider;
  config.model = model;
  config.endpoint = PROVIDER_ENDPOINTS[normalizedProvider];
  delete config.apiKey;

  if (normalizedProvider !== "ollama") {
    console.log(chalk.yellow(`⚠️ Proveedor ${normalizedProvider} requiere API key.`));
    console.log(chalk.gray("Configura la variable de entorno correspondiente:"));
    if (normalizedProvider === "openai") console.log(chalk.gray("   export OPENAI_API_KEY=tu-api-key"));
    if (normalizedProvider === "anthropic") console.log(chalk.gray("   export ANTHROPIC_API_KEY=tu-api-key"));
    if (normalizedProvider === "groq") console.log(chalk.gray("   export GROQ_API_KEY=tu-api-key"));
    console.log("");
  }

  fs.writeFileSync(cfgPath, JSON.stringify(config, null, 2));

  console.log(chalk.green("✅ Modelo configurado:"));
  console.log(chalk.cyan(`   Proveedor: ${config.provider}`));
  console.log(chalk.cyan(`   Modelo: ${config.model}`));
  console.log(chalk.cyan(`   Endpoint: ${config.endpoint}`));
  console.log("");
}