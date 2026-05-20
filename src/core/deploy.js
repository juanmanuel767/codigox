import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

export function detectProject() {
  const root = process.cwd();
  const pkgPath = path.join(root, "package.json");
  let pkg = { dependencies: {}, devDependencies: {}, scripts: {} };
  try { pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8")); } catch (e) {}

  const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
  const has = (name) => allDeps[name] !== undefined;

  const hasNext = has("next");
  const hasReact = has("react") || has("react-dom");
  const hasVue = has("vue") || has("@vue/cli-service");
  const hasSvelte = has("svelte") || has("@sveltejs/kit");
  const hasExpress = has("express");
  const hasStatic = !hasNext && !hasReact && !hasVue && !hasSvelte && !hasExpress;
  const hasBuildScript = pkg.scripts && pkg.scripts.build;
  const hasDevScript = pkg.scripts && pkg.scripts.dev;
  const hasStartScript = pkg.scripts && pkg.scripts.start;

  let type = "static";
  let buildCommand = hasBuildScript ? pkg.scripts.build : null;
  let outputDir = ".";
  let startCommand = null;

  if (hasNext) {
    type = "next";
    buildCommand = buildCommand || "next build";
    outputDir = ".next";
    startCommand = "next start";
  } else if (hasReact) {
    if (hasBuildScript) {
      type = "react";
      outputDir = "build";
    } else {
      type = "vite";
      outputDir = "dist";
    }
  } else if (hasVue) {
    type = "vue";
    outputDir = "dist";
  } else if (hasSvelte) {
    type = "svelte";
    outputDir = "build";
  } else if (hasExpress) {
    type = "node";
    startCommand = pkg.scripts?.start || "node index.js";
  }

  return {
    type,
    name: pkg.name || path.basename(root),
    hasNext,
    hasReact,
    hasVue,
    hasSvelte,
    hasExpress,
    hasBuildScript,
    hasStartScript,
    buildCommand,
    outputDir,
    startCommand
  };
}

export function ensureVercelConfig(project) {
  const configPath = path.resolve("vercel.json");
  if (fs.existsSync(configPath)) return JSON.parse(fs.readFileSync(configPath, "utf-8"));

  let config = {};

  if (project.type === "next") {
    // Next.js auto-detects by Vercel, no config needed
    return null;
  } else if (project.type === "react" || project.type === "vite") {
    config = {
      buildCommand: project.buildCommand || "npm run build",
      outputDirectory: project.outputDir,
      devCommand: "npm run dev",
      installCommand: "npm install"
    };
  } else if (project.type === "static") {
    config = {
      version: 2,
      builds: [{ src: "package.json", use: "@vercel/static-build" }]
    };
  } else if (project.type === "node") {
    config = {
      version: 2,
      builds: [{ src: "index.js", use: "@vercel/node" }],
      routes: [{ src: "/(.*)", dest: "index.js" }]
    };
  }

  fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
  return config;
}

export function ensureRailwayConfig(project) {
  const configPath = path.resolve("railway.json");
  if (fs.existsSync(configPath)) return JSON.parse(fs.readFileSync(configPath, "utf-8"));

  let config = {};

  if (project.type === "node" || project.type === "next") {
    config = {
      build: {
        builder: "NIXPACKS",
        buildCommand: project.buildCommand || "npm run build"
      },
      deploy: {
        startCommand: project.startCommand || "npm start",
        restartPolicyType: "ON_FAILURE",
        restartPolicyMaxRetries: 10
      }
    };
  } else {
    config = {
      build: {
        builder: "NIXPACKS",
        buildCommand: project.buildCommand || "npm run build"
      },
      deploy: {
        startCommand: "npx serve " + project.outputDir,
        restartPolicyType: "ON_FAILURE"
      }
    };
  }

  fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
  return config;
}

export function checkVercelCLI() {
  try {
    execSync("npx vercel --version", { encoding: "utf-8", timeout: 10000, stdio: "pipe" });
    return true;
  } catch (e) {
    return false;
  }
}

export function checkRailwayCLI() {
  try {
    execSync("npx @railway/cli --version", { encoding: "utf-8", timeout: 10000, stdio: "pipe" });
    return true;
  } catch (e) {
    return false;
  }
}

export function deployToVercel(project) {
  ensureVercelConfig(project);

  console.log("\n🚀 Desplegando a Vercel...\n");

  try {
    const result = execSync("npx vercel deploy --prod --yes --debug 2>&1", {
      encoding: "utf-8",
      timeout: 120000,
      cwd: process.cwd()
    });

    const urlMatch = result.match(/https:\/\/[^\s]+\.vercel\.app/);
    const url = urlMatch ? urlMatch[0] : "URL no encontrada";

    return { ok: true, url, output: result.substring(0, 500) };
  } catch (e) {
    const output = e.stdout || e.message || "Error desconocido";
    // Check if not logged in
    if (output.includes("Error: The specified token was not found") || output.includes("No token found")) {
      return {
        ok: false,
        needsLogin: true,
        error: "No autenticado. Ejecuta: npx vercel login",
        output
      };
    }
    return { ok: false, error: output.substring(0, 500), output };
  }
}

export function deployToRailway(project) {
  ensureRailwayConfig(project);

  console.log("\n🚀 Desplegando a Railway...\n");

  try {
    const result = execSync("npx @railway/cli up --detach --debug 2>&1", {
      encoding: "utf-8",
      timeout: 120000,
      cwd: process.cwd()
    });

    const urlMatch = result.match(/https:\/\/[^\s]+\.railway\.app/);
    const url = urlMatch ? urlMatch[0] : "URL no encontrada";

    return { ok: true, url, output: result.substring(0, 500) };
  } catch (e) {
    const output = e.stdout || e.message || "Error desconocido";
    if (output.includes("not authenticated") || output.includes("login")) {
      return {
        ok: false,
        needsLogin: true,
        error: "No autenticado. Ejecuta: npx railway login",
        output
      };
    }
    return { ok: false, error: output.substring(0, 500), output };
  }
}

export function getDeploySummary(project) {
  const typeLabels = {
    next: "Next.js",
    react: "React (CRA/Vite)",
    vue: "Vue.js",
    svelte: "Svelte",
    node: "Node.js (Express)",
    static: "Static HTML"
  };

  let summary = `📦 ${project.name}\n`;
  summary += `  Tipo: ${typeLabels[project.type] || project.type}\n`;

  if (project.buildCommand) summary += `  Build: ${project.buildCommand}\n`;
  if (project.startCommand) summary += `  Start: ${project.startCommand}\n`;
  summary += `  Output: ${project.outputDir}\n\n`;

  summary += "Plataformas recomendadas:\n";
  if (project.type === "next") {
    summary += "  ✅ Vercel (optimizado para Next.js)\n";
  } else if (project.type === "node") {
    summary += "  ✅ Railway (ideal para backends)\n";
    summary += "  ✅ Vercel\n";
  } else {
    summary += "  ✅ Vercel\n";
    summary += "  ✅ Railway\n";
  }

  if (project.hasBuildScript) {
    summary += `\nBuild command: ${project.buildCommand}\n`;
  }

  return summary;
}
