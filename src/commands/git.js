import { spawn } from "node:child_process";
import chalk from "chalk";

export function handleGit(subcmd) {
  const args = Array.isArray(subcmd) ? subcmd : [subcmd];
  console.log(chalk.gray(`$ git ${args.join(" ")}`));
  const child = spawn("git", args, {
    stdio: "inherit",
    cwd: process.cwd()
  });
  child.on("error", (err) => {
    console.error(chalk.red(`Error ejecutando git: ${err.message}`));
  });
  child.on("exit", (code) => {
    if (code === 0) {
      console.log(chalk.green(`\n✓ Git terminó correctamente`));
    } else {
      console.log(chalk.yellow(`\n⚠ Git terminó con código ${code}`));
    }
  });
}
