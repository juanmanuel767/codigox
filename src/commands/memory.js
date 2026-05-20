import chalk from "chalk";
import { memoryStore } from "../core/long_term_memory.js";

export function handleMemory(query) {
  if (query === "diary" || query === "diario") {
    console.log(chalk.blue.bold("\n📔 Diario del proyecto\n"));
    const diary = memoryStore.getDiary(30);
    if (diary) {
      console.log(diary);
    } else {
      console.log(chalk.gray("  No hay entradas en el diario aún."));
    }
    console.log("");
    return;
  }

  if (query === "profile" || query === "perfil") {
    const profile = memoryStore.getProfile();
    console.log(chalk.blue.bold("\n👤 Perfil del Programador\n"));
    console.log(chalk.cyan("Lenguajes:") + " " + (profile.languages.join(", ") || "ninguno"));
    console.log(chalk.cyan("Convenciones:") + " " + (profile.conventions.join(", ") || "ninguna"));
    console.log(chalk.cyan("Patrones:") + " " + (profile.patterns.join(", ") || "ninguno"));
    console.log("");
    return;
  }

  if (query === "decisions" || query === "decisiones") {
    const decisions = memoryStore.getDecisions(15);
    console.log(chalk.blue.bold("\n📋 Decisiones del proyecto\n"));
    if (decisions.length === 0) {
      console.log(chalk.gray("  No hay decisiones registradas aún."));
    } else {
      for (const d of decisions) {
        console.log(chalk.yellow(`  [#${d.id}] ${d.date} — ${d.title}`));
        console.log(`       ${d.description}`);
        console.log("");
      }
    }
    return;
  }

  if (!query || query === "--help") {
    console.log(chalk.blue.bold("\n🧠 Memoria de CódigoX\n"));
    console.log(chalk.cyan("  memory diary") + "       — Ver diario del proyecto");
    console.log(chalk.cyan("  memory profile") + "     — Ver perfil del programador");
    console.log(chalk.cyan("  memory decisions") + "   — Ver decisiones tomadas");
    console.log(chalk.cyan('  memory "<texto>"') + " — Buscar en la memoria");
    console.log("");
    return;
  }

  const results = memoryStore.recall(query, 8);
  console.log(chalk.blue.bold(`\n🔍 Resultados para: "${query}"\n`));
  if (results.length === 0) {
    console.log(chalk.gray("  No se encontraron resultados."));
  } else {
    for (const r of results) {
      const label = r.file ? r.file : (r.title || r.type);
      console.log(`  ${chalk.cyan(label)}`);
      console.log(`  ${r.text.substring(0, 120)}...`);
      console.log("");
    }
  }
}
