import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { diffLines } from "diff";

const SANDBOX_DIR = path.join(os.tmpdir(), "codigox-sandbox");
const MANIFEST_FILE = path.join(SANDBOX_DIR, "manifest.json");
const PROJECT_ROOT = process.cwd();

export function isSandboxActive() {
  return fs.existsSync(MANIFEST_FILE);
}

function loadManifest() {
  if (!fs.existsSync(MANIFEST_FILE)) return null;
  try {
    return JSON.parse(fs.readFileSync(MANIFEST_FILE, "utf-8"));
  } catch (e) { return null; }
}

function saveManifest(data) {
  if (!fs.existsSync(SANDBOX_DIR)) fs.mkdirSync(SANDBOX_DIR, { recursive: true });
  fs.writeFileSync(MANIFEST_FILE, JSON.stringify(data, null, 2));
}

function getTrackedFiles() {
  const manifest = loadManifest();
  return manifest?.files || {};
}

export function getSandboxPath(originalPath) {
  if (!isSandboxActive()) return originalPath;
  const relative = path.relative(PROJECT_ROOT, path.resolve(originalPath));
  return path.join(SANDBOX_DIR, relative);
}

export async function startSandbox(files = []) {
  if (isSandboxActive()) {
    return { success: false, error: "Ya hay un sandbox activo. Usa 'discard' o 'apply' primero." };
  }

  if (!fs.existsSync(SANDBOX_DIR)) {
    fs.mkdirSync(SANDBOX_DIR, { recursive: true });
  }

  const tracked = {};

  if (files.length === 0) {
    files = getAllProjectFiles();
  }

  for (const file of files) {
    const absolute = path.resolve(file);
    if (!fs.existsSync(absolute)) continue;

    const relative = path.relative(PROJECT_ROOT, absolute);
    const sandboxPath = path.join(SANDBOX_DIR, relative);

    const dir = path.dirname(sandboxPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    fs.copyFileSync(absolute, sandboxPath);
    tracked[relative] = { original: absolute, sandbox: sandboxPath, modified: false };
  }

  saveManifest({ files: Object.keys(tracked), started: Date.now() });

  return {
    success: true,
    files: Object.keys(tracked),
    sandboxDir: SANDBOX_DIR,
    message: `Sandbox iniciado con ${Object.keys(tracked).length} archivos`
  };
}

export async function applySandbox() {
  if (!isSandboxActive()) return { success: false, error: "No hay sandbox activo." };

  const manifest = loadManifest();
  if (!manifest) return { success: false, error: "Manifiesto del sandbox no encontrado." };

  let applied = 0;
  let errors = [];

  for (const relative of manifest.files) {
    try {
      const sandboxPath = path.join(SANDBOX_DIR, relative);
      const originalPath = path.join(PROJECT_ROOT, relative);
      if (fs.existsSync(sandboxPath)) {
        const sandboxContent = fs.readFileSync(sandboxPath, "utf-8");
        fs.writeFileSync(originalPath, sandboxContent);
        applied++;
      }
    } catch (e) {
      errors.push(`${relative}: ${e.message}`);
    }
  }

  await discardSandbox(false);

  return { success: true, applied, errors };
}

export async function discardSandbox(cleanup = true) {
  if (cleanup && fs.existsSync(SANDBOX_DIR)) {
    fs.rmSync(SANDBOX_DIR, { recursive: true, force: true });
  }
  return { success: true };
}

export function getSandboxStatus() {
  if (!isSandboxActive()) return { active: false, files: [] };

  const manifest = loadManifest();
  if (!manifest) return { active: false, files: [] };

  const results = [];
  for (const relative of manifest.files) {
    const sandboxPath = path.join(SANDBOX_DIR, relative);
    const originalPath = path.join(PROJECT_ROOT, relative);
    const sandboxContent = fs.readFileSync(sandboxPath, "utf-8");
    const originalContent = fs.readFileSync(originalPath, "utf-8");

    const changed = sandboxContent !== originalContent;
    const diff = changed ? diffLines(originalContent, sandboxContent) : [];

    results.push({
      file: relative,
      changed,
      originalLines: originalContent.split("\n").length,
      sandboxLines: sandboxContent.split("\n").length,
      diff: diff.filter(p => p.added || p.removed).length
    });
  }

  return {
    active: true,
    sandboxDir: SANDBOX_DIR,
    files: results,
    totalFiles: results.length,
    changedFiles: results.filter(r => r.changed).length
  };
}

export function getSandboxDiff(filePath) {
  if (!isSandboxActive()) return null;
  const manifest = loadManifest();
  if (!manifest) return null;

  const relative = path.relative(PROJECT_ROOT, path.resolve(filePath));
  if (!manifest.files.includes(relative)) return null;

  const originalPath = path.join(PROJECT_ROOT, relative);
  const sandboxPath = path.join(SANDBOX_DIR, relative);

  const original = fs.readFileSync(originalPath, "utf-8");
  const sandboxed = fs.readFileSync(sandboxPath, "utf-8");
  const diff = diffLines(original, sandboxed);

  let output = "";
  for (const part of diff) {
    if (part.added) {
      output += part.value.split("\n").map(l => l ? `\x1b[32m+ ${l}\x1b[0m` : "").join("\n") + "\n";
    } else if (part.removed) {
      output += part.value.split("\n").map(l => l ? `\x1b[31m- ${l}\x1b[0m` : "").join("\n") + "\n";
    }
  }

  return output || "(sin cambios)";
}

function getAllProjectFiles() {
  const result = [];
  function walk(dir) {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch(e) { return; }
    for (const entry of entries) {
      if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else {
        result.push(path.relative(PROJECT_ROOT, fullPath));
      }
    }
  }
  walk(PROJECT_ROOT);
  return result;
}
