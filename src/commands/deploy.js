import chalk from "chalk";
import { detectProject, getDeploySummary, deployToVercel, deployToRailway, checkVercelCLI, checkRailwayCLI } from "../core/deploy.js";

export async function handleDeploy(platform, options) {
  if (platform === "--help" || (options && options.help)) {
    console.log(chalk.cyan("\n🚀 Deploy 1-click:"));
    console.log(chalk.gray("  codigox deploy              — Detecta proyecto y recomienda plataforma"));
    console.log(chalk.gray("  codigox deploy vercel       — Deploy a Vercel"));
    console.log(chalk.gray("  codigox deploy railway      — Deploy a Railway"));
    console.log(chalk.gray("  codigox deploy --auto       — Elige automáticamente la mejor plataforma"));
    console.log("");
    return;
  }

  console.log(chalk.blue.bold("\n🔍 Detectando proyecto...\n"));
  const project = detectProject();

  console.log(getDeploySummary(project));

  if (platform === "vercel" || platform === "--vercel" || (platform === "--auto" && (project.type === "next" || project.type === "react" || project.type === "vue" || project.type === "static" || project.type === "vite"))) {
    await _deployVercel(project);
  } else if (platform === "railway" || platform === "--railway" || (platform === "--auto" && project.type === "node")) {
    await _deployRailway(project);
  } else if (!platform || platform === "--auto") {
    // Recommend
    if (project.type === "next") {
      console.log(chalk.cyan("🎯 Recomendado: Vercel (optimizado para Next.js)\n"));
      await _askAndDeploy(project);
    } else if (project.type === "node") {
      console.log(chalk.cyan("🎯 Recomendado: Railway (ideal para backends Node.js)\n"));
      await _askAndDeploy(project, "railway");
    } else {
      console.log(chalk.cyan("🎯 Recomendado: Vercel\n"));
      await _askAndDeploy(project);
    }
  } else {
    console.log(chalk.yellow(`Plataforma no reconocida: "${platform}". Usa "vercel" o "railway".\n`));
  }
}

async function _askAndDeploy(project, defaultPlatform) {
  // Just deploy to default
  if (defaultPlatform === "railway") {
    await _deployRailway(project);
  } else {
    await _deployVercel(project);
  }
}

async function _deployVercel(project) {
  console.log(chalk.blue("🔧 Verificando Vercel CLI..."));
  const hasVercel = checkVercelCLI();

  if (!hasVercel) {
    console.log(chalk.yellow("⚠️  Vercel CLI no encontrado. Instalando..."));
    console.log(chalk.gray("   npx vercel\n"));
  }

  const result = deployToVercel(project);

  if (result.ok) {
    console.log(chalk.green.bold(`\n✅ Deploy completado: ${chalk.underline(result.url)}\n`));
  } else if (result.needsLogin) {
    console.log(chalk.red("\n❌ Necesitas autenticarte:\n"));
    console.log(chalk.gray("   npx vercel login\n"));
    console.log(chalk.gray("   Luego ejecuta de nuevo: codigox deploy vercel\n"));
  } else {
    console.log(chalk.red(`\n❌ Error: ${result.error}\n`));
  }
}

async function _deployRailway(project) {
  console.log(chalk.blue("🔧 Verificando Railway CLI..."));
  const hasRailway = checkRailwayCLI();

  if (!hasRailway) {
    console.log(chalk.yellow("⚠️  Railway CLI no encontrado. Instalando..."));
    console.log(chalk.gray("   npx @railway/cli\n"));
  }

  const result = deployToRailway(project);

  if (result.ok) {
    console.log(chalk.green.bold(`\n✅ Deploy completado: ${chalk.underline(result.url)}\n`));
  } else if (result.needsLogin) {
    console.log(chalk.red("\n❌ Necesitas autenticarte:\n"));
    console.log(chalk.gray("   npx railway login\n"));
    console.log(chalk.gray("   Luego ejecuta de nuevo: codigox deploy railway\n"));
  } else {
    console.log(chalk.red(`\n❌ Error: ${result.error}\n`));
  }
}
