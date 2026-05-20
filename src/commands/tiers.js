import chalk from "chalk";
import { getTierSummary } from "../core/tier_manager.js";

export function handleTiers() {
  console.log(chalk.blue.bold("\n🧠 Configuración de modelos por agente\n"));
  console.log(getTierSummary());

  console.log(chalk.gray("💡 Tip: Edita src/core/tier_manager.js para cambiar modelos\n"));
}
