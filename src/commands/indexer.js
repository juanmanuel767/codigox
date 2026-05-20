import chalk from "chalk";
import { scanProject, loadIndex, findInIndex, getIndexSummary, getRelevantContext, startFileWatcher, stopFileWatcher } from "../core/indexer.js";

export async function handleIndexCmd(query, options) {
  if (options?.watch) {
    console.log(chalk.blue.bold("\n👁️  File watcher iniciado (Ctrl+C para detener)\n"));
    startFileWatcher(".");
    process.on("SIGINT", () => {
      stopFileWatcher();
      process.exit(0);
    });
    await new Promise(() => {}); // keep alive
    return;
  }

  if (query === "status" || !query) {
    const loaded = loadIndex();
    if (!loaded) {
      console.log(chalk.yellow("\nNo hay índice. Escaneando proyecto...\n"));
      scanProject(".");
    }
    const summary = getIndexSummary();
    console.log(chalk.blue.bold("\n📊 Índice del proyecto\n"));
    console.log(`  Archivos:   ${chalk.cyan(summary.totalFiles)}`);
    console.log(`  Funciones:  ${chalk.cyan(summary.totalFunctions)}`);
    console.log(`  Clases:     ${chalk.cyan(summary.totalClasses)}`);
    console.log(`  Último scan: ${chalk.gray(summary.lastScan)}`);
    console.log("");
    return;
  }

  if (query === "scan" || query === "rescan") {
    console.log(chalk.blue("\nEscaneando proyecto...\n"));
    const result = scanProject(".");
    console.log(chalk.green(`✓ ${result.files} archivos indexados en ${result.time}ms\n`));
    return;
  }

  const loaded = loadIndex();
  if (!loaded) scanProject(".");

  const results = findInIndex(query);
  const any = results.files.length + results.functions.length + results.classes.length + results.exports.length;

  if (any === 0) {
    console.log(chalk.yellow(`\nNo se encontró "${query}" en el índice.\n`));
    return;
  }

  console.log(chalk.blue.bold(`\n🔍 Resultados para: ${query}\n`));

  if (results.functions.length > 0) {
    console.log(chalk.cyan(`  Funciones (${results.functions.length}):`));
    for (const f of results.functions.slice(0, 10)) {
      console.log(`    ${chalk.yellow("→")} ${f.name} ${chalk.gray(`→ ${f.file}:${f.line}`)}`);
    }
    console.log("");
  }

  if (results.classes.length > 0) {
    console.log(chalk.cyan(`  Clases (${results.classes.length}):`));
    for (const c of results.classes.slice(0, 10)) {
      console.log(`    ${chalk.yellow("→")} ${c.name} ${chalk.gray(`→ ${c.file}:${c.line}`)}`);
    }
    console.log("");
  }

  if (results.files.length > 0) {
    console.log(chalk.cyan(`  Archivos (${results.files.length}):`));
    for (const f of results.files.slice(0, 10)) {
      console.log(`    ${chalk.yellow("→")} ${f.file}`);
    }
    console.log("");
  }

  const ctx = getRelevantContext(query, 3);
  if (ctx.length > 0) {
    console.log(chalk.cyan("  Contexto relevante:"));
    for (const c of ctx) {
      console.log(`    ${chalk.gray("📄")} ${c.file} (${c.content.length} chars)`);
    }
    console.log("");
  }
}
