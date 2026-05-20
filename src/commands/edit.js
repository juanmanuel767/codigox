import fs from "node:fs";
import path from "node:path";
import chalk from "chalk";
import { chatStream } from "../core/llm.js";
import { Surgeon, listSnapshots, restoreSnapshot } from "../core/surgeon.js";

function showUsage() {
  console.log(chalk.cyan("\nModos de edición quirúrgica:"));
  console.log(chalk.gray(`  codigox edit llm <archivo> "<instrucción>"        — Edición con IA`));
  console.log(chalk.gray(`  codigox edit show <archivo> <función>             — Muestra función sin editar (AST)`));
  console.log(chalk.gray(`  codigox edit sniper <archivo> <función> "<código>" — Reemplaza UNA función exacta`));
  console.log(chalk.gray(`  codigox edit snapshots <archivo>                  — Lista snapshots`));
  console.log(chalk.gray(`  codigox edit restore <archivo> <timestamp>        — Restaura snapshot`));
  console.log("");
}

export async function handleEdit(filePath, instruction, options) {
  if (options?.help || !filePath) {
    showUsage();
    return;
  }

  const absolute = path.resolve(filePath);
  if (!fs.existsSync(absolute)) {
    console.error(chalk.red(`Archivo no encontrado: ${absolute}`));
    process.exit(1);
  }

  if (options?.snapshots) {
    const snaps = listSnapshots(filePath);
    if (snaps.length === 0) {
      console.log(chalk.yellow("\nNo hay snapshots para este archivo."));
    } else {
      console.log(chalk.blue.bold(`\n📸 Snapshots de ${path.basename(filePath)}:\n`));
      for (const s of snaps) {
        console.log(`  #${snaps.indexOf(s) + 1} ${s.date} — ${s.file}`);
      }
    }
    return;
  }

  if (options?.restore) {
    const snaps = listSnapshots(filePath);
    const ts = parseInt(options.restore, 10);
    const found = snaps.find(s => s.timestamp === ts || s.file.includes(options.restore));
    if (!found) {
      console.error(chalk.red("Snapshot no encontrado."));
      return;
    }
    const content = restoreSnapshot(found.file);
    if (content) {
      fs.writeFileSync(absolute, content);
      console.log(chalk.green(`\n✓ Restaurado: ${found.date}`));
    }
    return;
  }

  if (options?.show) {
    const surgeon = new Surgeon(filePath);
    const nodes = surgeon.findNode(instruction);
    if (nodes.length === 0) {
      console.log(chalk.yellow(`\n⚠ No se encontró "${instruction}" en ${filePath}`));
      return;
    }
    console.log(chalk.blue.bold(`\n🔍 ${nodes[0].type}: ${nodes[0].name} (líneas ${nodes[0].startLine}-${nodes[0].endLine})\n`));
    console.log(nodes[0].code);
    console.log("");
    return;
  }

  if (options?.sniper) {
    const functionName = instruction;
    const newCode = options.sniper;

    const surgeon = new Surgeon(filePath);
    const nodes = surgeon.findNode(functionName);

    if (nodes.length === 0) {
      console.log(chalk.red(`\n❌ No se encontró la función "${functionName}" en ${filePath}`));
      return;
    }

    const target = nodes[0];
    console.log(chalk.blue.bold(`\n🎯 Modo Sniper: ${target.name} (${target.startLine}-${target.endLine})`));

    console.log(chalk.gray("\nCódigo actual:"));
    console.log(chalk.red(target.code));

    console.log(chalk.gray("\nNuevo código:"));
    console.log(chalk.green(newCode));

    console.log(chalk.gray("\nDiff:"));
    const diff = surgeon.generateDiff(target, newCode);
    console.log(diff);

    const result = surgeon.replace(target, newCode);
    if (result.success) {
      console.log(chalk.green(`\n✓ Editado. Snapshot: ${result.snapshot?.backup || "ninguno"}`));
    }
    return;
  }

  const original = fs.readFileSync(absolute, "utf-8");

  const prompt = `Tienes que aplicar la siguiente instrucción de edición al archivo proporcionado.
NO devuelvas el archivo completo. Devuelve ÚNICAMENTE los bloques de búsqueda y reemplazo con este formato estricto:

<<<< SEARCH
(código exacto actual a reemplazar)
====
(nuevo código)
>>>> REPLACE

Instrucción: ${instruction}

Archivo actual:
${original}`;

  console.log(chalk.gray(`Calculando Smart Diff para ${filePath} usando LLM...`));

  try {
    let result = await chatStream([{ role: "user", content: prompt }]);

    const regex = /<<<< SEARCH\n([\s\S]*?)\n====\n([\s\S]*?)\n>>>> REPLACE/g;
    let match;
    let newContent = original;
    let replacedCount = 0;

    while ((match = regex.exec(result)) !== null) {
      const searchBlock = match[1];
      const replaceBlock = match[2];

      if (newContent.includes(searchBlock)) {
        newContent = newContent.replace(searchBlock, replaceBlock);
        replacedCount++;
      } else {
        console.log(chalk.yellow(`\n⚠ No se encontró un bloque exacto para reemplazar:\n${searchBlock.substring(0, 50)}...`));
      }
    }

    if (replacedCount > 0) {
      const surgeon = new Surgeon(filePath);
      surgeon.replace(
        { startLine: 1, endLine: original.split("\n").length, code: original },
        newContent
      );
      console.log(chalk.green(`\n✓ Archivo actualizado exitosamente (${replacedCount} reemplazos). Snapshot guardado.`));
    } else {
      console.log(chalk.red(`\n❌ No se aplicaron cambios. El LLM no generó bloques válidos o no coincidieron.`));
      console.log(chalk.gray("Respuesta del modelo:\n" + result));
    }
  } catch (e) {
    console.error(chalk.red(`\nError editando archivo: ${e.message}`));
  }
}
