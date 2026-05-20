import chalk from "chalk";
import fs from "node:fs";
import { resolveConfig, APP_NAME } from "../core/config.js";

export function handleSetApiKey(provider, apiKey) {
  if (!provider || !apiKey) {
    console.log(chalk.red(`Usage: ${APP_NAME.toLowerCase()} set-apikey <proveedor> <api-key>`));
    console.log(chalk.gray("Proveedores: openai, anthropic, groq"));
    console.log(chalk.gray("Ejemplo: codigox set-apikey groq gsk_xxxxx"));
    process.exit(1);
  }

  const cfgPath = resolveConfig();
  let config = {};

  if (fs.existsSync(cfgPath)) {
    try {
      config = JSON.parse(fs.readFileSync(cfgPath, "utf-8"));
    } catch (e) {}
  }

  const normalizedProvider = provider.toLowerCase();
  if (!["openai", "openrouter", "anthropic", "groq"].includes(normalizedProvider)) {
    console.log(chalk.red(`Proveedor desconocido: ${provider}`));
    console.log(chalk.gray("Solo openai, anthropic, groq soportan API key"));
    process.exit(1);
  }

  if (!config.provider || config.provider === "ollama") {
    console.log(chalk.yellow("⚠️ Primero selecciona un proveedor con set-model"));
    console.log(chalk.gray(`   Ejemplo: ${APP_NAME.toLowerCase()} set-model groq llama-3.1-70b-versatile`));
    process.exit(1);
  }

  if (config.provider !== normalizedProvider) {
    console.log(chalk.yellow(`⚠️ Proveedor actual es '${config.provider}', pero vas a configurar clave para '${normalizedProvider}'`));
    console.log(chalk.gray("   ¿Querés cambiar también el proveedor?"));
  }

  config.apiKey = apiKey;
  fs.writeFileSync(cfgPath, JSON.stringify(config, null, 2));

  console.log(chalk.green("✅ API key guardada para " + normalizedProvider));
  console.log(chalk.gray("   (No se muestra por seguridad)\n"));
}