import chalk from "chalk";
import { PreviewServer } from "../core/preview_server.js";

export async function handlePreview(action) {
  if (action === "--help" || action === "help") {
    console.log(chalk.cyan("\nPreview en vivo:"));
    console.log(chalk.gray("  codigox preview          — Inicia servidor web con live reload"));
    console.log(chalk.gray("  codigox preview --browse  — Inicia y abre el navegador"));
    console.log(chalk.gray("  codigox preview --port 3000 — Puerto específico"));
    console.log("");
    return;
  }

  const portIndex = process.argv.indexOf("--port");
  const port = portIndex >= 0 ? parseInt(process.argv[portIndex + 1]) : 0;
  const browse = action === "--browse" || process.argv.includes("--browse");

  const server = new PreviewServer({ port });
  server.onStatusChange = (status) => {
    if (status.running) {
      console.log(chalk.green(`\n✅ Preview en vivo: ${chalk.underline(status.url)}`));
      console.log(chalk.gray("   Hot reload activo para .html, .css, .js, .ts\n"));
      console.log(chalk.gray("   Ctrl+C para detener\n"));

      if (browse) {
        server.openBrowser();
        console.log(chalk.blue("   Navegador abierto\n"));
      }
    }
  };

  console.log(chalk.blue("Iniciando servidor de preview..."));
  await server.start();

  process.on("SIGINT", () => {
    server.stop();
    process.exit(0);
  });

  await new Promise(() => {});
}
