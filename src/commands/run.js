import { spawn } from "node:child_process";
import chalk from "chalk";

export function handleRun(cmdParts) {
  const cmdLine = Array.isArray(cmdParts) ? cmdParts.join(" ") : cmdParts;
  console.log(chalk.gray(`$ ${cmdLine}`));
  const child = spawn(cmdLine, {
    stdio: "inherit",
    shell: true,
    cwd: process.cwd()
  });
  child.on("error", (err) => {
    console.error(chalk.red(`Error ejecutando comando: ${err.message}`));
  });
  child.on("exit", (code) => {
    if (code === 0) {
      console.log(chalk.green(`\n✓ Proceso terminado correctamente`));
    } else {
      console.log(chalk.yellow(`\n⚠ Proceso terminado con código ${code}`));
    }
  });
}
