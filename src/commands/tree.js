import { scanProject } from "../core/scanner.js";
import chalk from "chalk";

export function handleTree() {
  const project = scanProject();
  console.log(chalk.blue.bold(`\nEstructura de ${project.name}:`));
  for (const p of project.structure) {
    console.log(chalk.gray(`  ${p}`));
  }
  console.log(chalk.green(`\nTotal: ${project.files} archivos en ${project.languages.join(", ")}\n`));
}
