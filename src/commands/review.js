import chalk from "chalk";
import fs from "node:fs";
import path from "node:path";
import { reviewCode, autoFix, formatReview } from "../core/reviewer.js";

export async function handleReview(filePath, options) {
  if (!filePath) {
    console.log(chalk.cyan("\nModos de revisión:"));
    console.log(chalk.gray("  codigox review <archivo>              — Revisa código y muestra issues"));
    console.log(chalk.gray("  codigox review --fix <archivo>         — Revisa y auto-corrige"));
    console.log(chalk.gray("  codigox review --help                  — Esta ayuda"));
    console.log("");
    return;
  }

  const absolute = path.resolve(filePath);
  if (!fs.existsSync(absolute)) {
    console.log(chalk.red(`Archivo no encontrado: ${absolute}`));
    return;
  }

  console.log(chalk.blue.bold(`\n🔍 Revisando ${filePath}...\n`));

  const result = await reviewCode(filePath);

  if (result.error) {
    console.log(chalk.red(`Error: ${result.error}\n`));
    return;
  }

  console.log(formatReview(result));

  if (options?.fix && result.issues && result.issues.length > 0) {
    console.log(chalk.blue("🔧 Auto-corrigiendo...\n"));
    const fixResult = await autoFix(filePath, result.issues);
    console.log(chalk.green(`✓ Corregidos ${fixResult.fixed}/${fixResult.total} issues.\n`));

    if (fixResult.fixed > 0) {
      console.log(chalk.blue("✅ Re-revisando después del fix...\n"));
      const recheck = await reviewCode(filePath);
      const remaining = recheck.issues?.filter(i => i.severity === "error" || i.severity === "warning").length || 0;
      if (remaining === 0) {
        console.log(chalk.green("✓ Todos los issues críticos resueltos.\n"));
      } else {
        console.log(chalk.yellow(`⚠ Quedan ${remaining} issues por revisar.\n`));
      }
    }
  }
}
