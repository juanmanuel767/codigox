import chalk from "chalk";
import { generatePlan, generatePlanWithVote, executePlan } from "../core/planner.js";
import { APP_NAME } from "../core/config.js";
import readline from "node:readline";

export async function handlePlan(task) {
  if (!task) {
    console.log(chalk.red(`Usage: ${APP_NAME.toLowerCase()} plan <descripción de la tarea>`));
    console.log(chalk.gray(`       ${APP_NAME.toLowerCase()} plan --vote <tarea>`));
    process.exit(1);
  }

  const useVote = task.startsWith("--vote ") || task.startsWith("-v ");
  if (useVote) task = task.replace(/^--vote\s+|^-v\s+/, "");

  if (useVote) {
    console.log(chalk.blue.bold("\n🧠 Generando plan con votación entre IAs...\n"));
  } else {
    console.log(chalk.blue.bold("\n🧠 Generando plan...\n"));
  }

  const plan = useVote ? await generatePlanWithVote(task) : await generatePlan(task);

  if (plan.source && plan.source.includes("votación")) {
    console.log(chalk.yellow(`🏆 Plan seleccionado por: ${plan.source}\n`));
  }

  console.log(plan.render());

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  await new Promise((resolve) => {
    rl.question(chalk.yellow("¿Aceptas este plan? (s/n/m para modificar): "), async (answer) => {
      const a = answer.toLowerCase().trim();

      if (a === "s" || a === "si" || a === "y" || a === "yes") {
        rl.close();
        console.log(chalk.green("\n✅ Plan aprobado. Ejecutando...\n"));

        await executePlan(plan, (updatedPlan) => {
          console.clear();
          console.log(updatedPlan.render());
        });

        if (plan.status === "completed") {
          console.log(chalk.green.bold("\n✅ Plan completado exitosamente!\n"));
        } else if (plan.status === "failed") {
          console.log(chalk.red.bold("\n❌ El plan falló en uno de los pasos.\n"));
        }
        resolve();
      } else if (a === "m" || a === "modificar") {
        rl.question(chalk.yellow("Describe los cambios al plan: "), async (modifications) => {
          rl.close();
          console.log(chalk.gray(`\nRegenerando plan con: ${modifications}...\n`));
          const newPlan = await generatePlan(task + "\n\nModificaciones solicitadas: " + modifications);
          plan.title = newPlan.title;
          plan.summary = newPlan.summary;
          plan.files = newPlan.files;
          plan.steps = newPlan.steps;
          plan.risks = newPlan.risks;
          plan.dependencies = newPlan.dependencies;
          plan.estimatedTime = newPlan.estimatedTime;

          console.log(plan.render());
          console.log(chalk.yellow(`Ejecuta '${APP_NAME.toLowerCase()} plan "${task}"' de nuevo para aceptar.\n`));
          resolve();
        });
      } else {
        rl.close();
        console.log(chalk.yellow("\n⏭ Plan rechazado. Podés ajustar la tarea y generar otro plan.\n"));
        resolve();
      }
    });
  });
}
