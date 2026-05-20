import chalk from "chalk";
import { startSandbox, applySandbox, discardSandbox, getSandboxStatus, getSandboxDiff, isSandboxActive } from "../core/sandbox.js";

export async function handleSandbox(action, filePath) {
  if (!action || action === "help") {
    console.log(chalk.blue.bold("\n🏖️ Modo Sandbox — Prueba cambios sin riesgo\n"));
    console.log(chalk.cyan("  sandbox start              ") + chalk.gray("Inicia sandbox (copia todo el proyecto)"));
    console.log(chalk.cyan("  sandbox start <archivos>   ") + chalk.gray("Sandbox solo para archivos específicos"));
    console.log(chalk.cyan("  sandbox status             ") + chalk.gray("Muestra estado del sandbox"));
    console.log(chalk.cyan("  sandbox diff <archivo>     ") + chalk.gray("Muestra diff de un archivo"));
    console.log(chalk.cyan("  sandbox apply              ") + chalk.gray("Aplica cambios del sandbox al proyecto"));
    console.log(chalk.cyan("  sandbox discard            ") + chalk.gray("Descarta cambios del sandbox"));
    console.log("");
    return;
  }

  switch (action) {
    case "start": {
      if (isSandboxActive()) {
        console.log(chalk.yellow("⚠ Ya hay un sandbox activo. Usa 'discard' o 'apply' primero."));
        return;
      }
      const files = filePath ? [filePath] : [];
      console.log(chalk.blue("\n🏖️ Iniciando sandbox..."));
      const result = await startSandbox(files);
      if (result.success) {
        console.log(chalk.green(`✓ ${result.message}`));
        console.log(chalk.gray(`  Directorio: ${result.sandboxDir}`));
        console.log(chalk.cyan("\n  Ahora ejecutá codigox chat o codigox plan"));
        console.log(chalk.cyan("  Los cambios se guardarán en el sandbox."));
        console.log(chalk.cyan("  Usa 'sandbox status' para ver diferencias."));
      } else {
        console.log(chalk.red(`✗ ${result.error}`));
      }
      break;
    }

    case "status": {
      const status = getSandboxStatus();
      if (!status.active) {
        console.log(chalk.yellow("\nNo hay sandbox activo. Usa 'sandbox start' primero.\n"));
        return;
      }
      console.log(chalk.blue.bold(`\n🏖️ Sandbox activo\n`));
      console.log(chalk.gray(`  Directorio: ${status.sandboxDir}`));
      console.log(chalk.gray(`  Archivos: ${status.totalFiles}`));
      console.log(chalk.gray(`  Modificados: ${status.changedFiles}`));
      console.log("");
      for (const f of status.files) {
        if (f.changed) {
          console.log(`  ${chalk.yellow("~")} ${f.file} ${chalk.gray(`(${f.diff} cambios)`)}`);
        } else {
          console.log(`  ${chalk.green("·")} ${f.file}`);
        }
      }
      console.log("");
      break;
    }

    case "diff": {
      if (!filePath) {
        console.log(chalk.red("Uso: sandbox diff <archivo>"));
        return;
      }
      const diff = getSandboxDiff(filePath);
      if (diff === null) {
        console.log(chalk.yellow(`\nArchivo no encontrado en sandbox: ${filePath}\n`));
        return;
      }
      console.log(chalk.blue.bold(`\nDiff de ${filePath}:\n`));
      console.log(diff || chalk.gray("  (sin cambios)"));
      break;
    }

    case "apply": {
      if (!isSandboxActive()) {
        console.log(chalk.yellow("\nNo hay sandbox activo.\n"));
        return;
      }
      console.log(chalk.blue("\nAplicando cambios del sandbox..."));
      const result = await applySandbox();
      if (result.success) {
        console.log(chalk.green(`✓ ${result.applied} archivos actualizados.`));
        if (result.errors.length > 0) {
          console.log(chalk.red(`  Errores: ${result.errors.join(", ")}`));
        }
      }
      break;
    }

    case "discard": {
      if (!isSandboxActive()) {
        console.log(chalk.yellow("\nNo hay sandbox activo.\n"));
        return;
      }
      console.log(chalk.blue("\nDescartando sandbox..."));
      await discardSandbox();
      console.log(chalk.green("✓ Sandbox eliminado.\n"));
      break;
    }

    default:
      console.log(chalk.red(`Acción desconocida: ${action}`));
      console.log(chalk.gray("Usa 'sandbox help' para ver opciones."));
  }
}
