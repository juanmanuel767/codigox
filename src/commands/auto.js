import chalk from "chalk";
import { runPipeline } from "../core/orchestrator.js";
import fs from "node:fs";
import path from "node:path";

export async function handleAuto(task, options) {
  if (options && options.list) {
    console.log(chalk.blue.bold("\n🧠 Agentes del pipeline:\n"));
    const agents = [
      ["Arquitecto", "Diseña la solución técnica", "36"],
      ["Coder", "Implementa el código usando herramientas", "32"],
      ["Reviewer", "Revisa bugs, vulnerabilidades, estilo", "33"],
      ["Tester", "Ejecuta tests y verificaciones", "35"],
      ["Debugger", "Analiza errores, corrige y reintenta", "31"]
    ];
    for (const [name, desc, color] of agents) {
      console.log(`  \x1b[${color}m●\x1b[0m ${chalk.bold(name)}: ${desc}`);
    }
    console.log(chalk.gray("\n  El pipeline itera hasta que todo pase (máx 5 loops).\n"));
    return;
  }

  if (!task || options?.help) {
    console.log(chalk.cyan("\nPipeline multi-agente: Arquitecto → Coder → Reviewer → Tester → Debugger (loop)"));
    console.log(chalk.gray("\n  codigox auto \"<tarea>\"     — Ejecuta pipeline completo"));
    console.log(chalk.gray("  codigox auto --list         — Muestra agentes disponibles"));
    console.log(chalk.gray("  codigox auto --help          — Esta ayuda"));
    console.log("");
    return;
  }

  if (options?.list) {
    console.log(chalk.blue.bold("\n🧠 Agentes del pipeline:\n"));
    const agents = [
      ["Arquitecto", "Diseña la solución técnica", "36"],
      ["Coder", "Implementa el código usando herramientas", "32"],
      ["Reviewer", "Revisa bugs, vulnerabilidades, estilo", "33"],
      ["Tester", "Ejecuta tests y verificaciones", "35"],
      ["Debugger", "Analiza errores, corrige y reintenta", "31"]
    ];
    for (const [name, desc, color] of agents) {
      console.log(`  \x1b[${color}m●\x1b[0m ${chalk.bold(name)}: ${desc}`);
    }
    console.log(chalk.gray("\n  El pipeline itera hasta que todo pase (máx 5 loops).\n"));
    return;
  }

  console.log(chalk.blue.bold(`\n🚀 Pipeline: ${task}\n`));

  const result = await runPipeline(task, (chunk) => {});

  if (result.ok) {
    console.log(chalk.green.bold(`\n✅ Éxito después de ${result.attempts} iteración(es)`));
    if (result.files && result.files.length > 0) {
      console.log(chalk.gray(`Archivos: ${result.files.join(", ")}`));
    }
  } else {
    console.log(chalk.red.bold(`\n❌ Falló después de ${result.attempts} iteración(es)`));
    if (result.error) console.log(chalk.red(result.error.substring(0, 500)));
  }
}
