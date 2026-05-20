import chalk from "chalk";
import { chatStream } from "../core/llm.js";

export async function handleSuggest(prompt) {
  console.log(chalk.gray("Consultando modelo..."));

  try {
    process.stdout.write(chalk.magenta.bold("\n  [Assistant] "));
    await chatStream([{ role: "user", content: prompt }], (chunk) => {
      process.stdout.write(chalk.white(chunk));
    });
    console.log("\n");
  } catch (err) {
    console.error(chalk.red("\nError:"), err.message);
  }
}
