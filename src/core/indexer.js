import fs from "node:fs";
import path from "node:path";

const INDEX_FILE = ".codigox-index.json";
const WATCH_DELAY = 1000;

let index = {
  files: {},
  exports: {},
  imports: {},
  functions: {},
  classes: {},
  lastScan: 0
};

let watcher = null;
let dirtyDirs = new Set();
let reindexTimer = null;

function isRelevantDir(dir) {
  const base = path.basename(dir);
  return !base.startsWith(".") && base !== "node_modules";
}

function isRelevantFile(file) {
  const ext = path.extname(file);
  return [".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".json", ".html", ".css"].includes(ext);
}

function parseExports(content, filePath) {
  const results = [];
  const ext = path.extname(filePath);

  if (ext === ".json") return results;

  const exportRegex = /export\s+(?:default\s+)?(?:function\s+(\w+)|class\s+(\w+)|const\s+(\w+)|let\s+(\w+)|var\s+(\w+)|interface\s+(\w+)|type\s+(\w+))/g;
  let m;
  while ((m = exportRegex.exec(content)) !== null) {
    const name = m.slice(1).find(Boolean);
    if (name) results.push(name);
  }

  const funcRegex = /(?:function|const|let|var)\s+(\w+)\s*[=:(]/g;
  while ((m = funcRegex.exec(content)) !== null) {
    if (!results.includes(m[1])) results.push(m[1]);
  }

  const classRegex = /class\s+(\w+)/g;
  while ((m = classRegex.exec(content)) !== null) {
    if (!results.includes(m[1])) results.push(m[1]);
  }

  return results;
}

function parseImports(content) {
  const results = [];
  const importRegex = /(?:import\s+(?:\{[^}]*\}|\*\s+as\s+\w+|\w+(?:,\s*(?:\{[^}]*\}|\*\s+as\s+\w+))?)\s+from\s+['"]([^'"]+)['"]|require\(['"]([^'"]+)['"]\))/g;
  let m;
  while ((m = importRegex.exec(content)) !== null) {
    results.push(m[1] || m[2]);
  }
  return results;
}

function parseFunctions(content) {
  const results = [];
  const funcRegex = /(?:^|\n)\s*(?:export\s+)?(?:async\s+)?function\s+(\w+)\s*\(/g;
  let m;
  while ((m = funcRegex.exec(content)) !== null) {
    results.push({ name: m[1], line: content.substring(0, m.index).split("\n").length });
  }

  const arrowRegex = /(?:^|\n)\s*(?:export\s+)?(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s+)?\(?[^)]*\)?\s*=>/g;
  while ((m = arrowRegex.exec(content)) !== null) {
    results.push({ name: m[1], line: content.substring(0, m.index).split("\n").length });
  }

  const classRegex = /(?:^|\n)\s*(?:export\s+)?(?:default\s+)?class\s+(\w+)/g;
  while ((m = classRegex.exec(content)) !== null) {
    results.push({ name: m[1], line: content.substring(0, m.index).split("\n").length });
  }

  return results;
}

function parseClasses(content) {
  const results = [];
  const classRegex = /(?:^|\n)\s*(?:export\s+)?(?:default\s+)?class\s+(\w+)(?:\s+extends\s+(\w+))?/g;
  let m;
  while ((m = classRegex.exec(content)) !== null) {
    results.push({ name: m[1], extends: m[2] || null, line: content.substring(0, m.index).split("\n").length });
  }
  return results;
}

function scanFile(filePath, relativePath) {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return;

    const existing = index.files[relativePath];
    if (existing && existing.mtime === stat.mtimeMs) return;

    const content = fs.readFileSync(filePath, "utf-8");
    const exports_ = parseExports(content, filePath);
    const imports_ = parseImports(content);
    const functions_ = parseFunctions(content);
    const classes_ = parseClasses(content);

    index.files[relativePath] = {
      size: stat.size,
      mtime: stat.mtimeMs,
      ext: path.extname(filePath),
      exports: exports_,
      imports: imports_
    };

    for (const f of functions_) {
      index.functions[f.name] = { file: relativePath, line: f.line };
    }
    for (const c of classes_) {
      index.classes[c.name] = { file: relativePath, line: c.line, extends: c.extends };
    }
    for (const e of exports_) {
      if (!index.exports[e]) index.exports[e] = [];
      if (!index.exports[e].some(x => x.file === relativePath)) {
        index.exports[e].push({ file: relativePath });
      }
    }
  } catch (e) {
    delete index.files[relativePath];
  }
}

export function scanProject(projectRoot) {
  const start = Date.now();
  const root = path.resolve(projectRoot || ".");
  let scanned = 0;

  function walk(dir) {
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (!isRelevantDir(entry.name) && entry.isDirectory()) continue;
        const fullPath = path.join(dir, entry.name);
        const relative = path.relative(root, fullPath);
        if (entry.isDirectory()) {
          walk(fullPath);
        } else if (isRelevantFile(entry.name)) {
          scanFile(fullPath, relative);
          scanned++;
        }
      }
    } catch (e) {}
  }

  walk(root);
  index.lastScan = Date.now();
  saveIndex();
  return { files: Object.keys(index.files).length, scanned, time: Date.now() - start };
}

export function saveIndex() {
  try {
    fs.writeFileSync(INDEX_FILE, JSON.stringify(index), "utf-8");
  } catch (e) {}
}

export function loadIndex() {
  try {
    if (fs.existsSync(INDEX_FILE)) {
      const data = JSON.parse(fs.readFileSync(INDEX_FILE, "utf-8"));
      index = data;
      return true;
    }
  } catch (e) {}
  return false;
}

export function startFileWatcher(projectRoot) {
  const root = path.resolve(projectRoot || ".");
  loadIndex();

  function scheduleReindex(filePath) {
    const relative = path.relative(root, filePath);
    if (!relative || relative.startsWith("..")) return;
    dirtyDirs.add(path.dirname(relative));

    clearTimeout(reindexTimer);
    reindexTimer = setTimeout(() => {
      for (const dir of dirtyDirs) {
        const fullDir = path.join(root, dir);
        try {
          const entries = fs.readdirSync(fullDir, { withFileTypes: true });
          for (const entry of entries) {
            const full = path.join(fullDir, entry.name);
            const rel = path.relative(root, full);
            if (entry.isFile() && isRelevantFile(entry.name)) {
              scanFile(full, rel);
            }
          }
        } catch (e) {}
      }
      dirtyDirs.clear();
      saveIndex();
    }, WATCH_DELAY);
  }

  try {
    if (fs.watch && fs.watch.toString().includes("recursive")) {
      watcher = fs.watch(root, { recursive: true }, (eventType, filename) => {
        if (filename) scheduleReindex(path.join(root, filename));
      });
    } else {
      watcher = fs.watch(root, (eventType, filename) => {
        if (filename) scheduleReindex(path.join(root, filename));
      });
    }
  } catch (e) {
    scanProject(root);
  }
}

export function stopFileWatcher() {
  if (watcher) {
    watcher.close();
    watcher = null;
  }
}

export function getIndex() {
  return index;
}

export function findInIndex(query) {
  const q = query.toLowerCase();
  const results = { files: [], functions: [], classes: [], exports: [] };

  for (const [file, data] of Object.entries(index.files)) {
    if (file.toLowerCase().includes(q)) {
      results.files.push({ file, ...data });
    }
  }

  for (const [name, data] of Object.entries(index.functions)) {
    if (name.toLowerCase().includes(q)) {
      results.functions.push({ name, ...data });
    }
  }

  for (const [name, data] of Object.entries(index.classes)) {
    if (name.toLowerCase().includes(q)) {
      results.classes.push({ name, ...data });
    }
  }

  for (const [name, files] of Object.entries(index.exports)) {
    if (name.toLowerCase().includes(q)) {
      results.exports.push({ name, files });
    }
  }

  return results;
}

export function getRelevantContext(query, maxFiles = 5) {
  const results = findInIndex(query);
  const matched = new Set();

  for (const f of results.files) matched.add(f.file);
  for (const f of results.functions) matched.add(f.file);
  for (const f of results.classes) matched.add(f.file);
  for (const f of results.exports) {
    for (const file of f.files) matched.add(file.file);
  }

  const entries = [];
  for (const file of matched) {
    try {
      const content = fs.readFileSync(path.resolve(file), "utf-8");
      entries.push({ file, content: content.substring(0, 3000) });
    } catch (e) {}
    if (entries.length >= maxFiles) break;
  }

  return entries;
}

export function getIndexSummary() {
  const f = Object.keys(index.files);
  const funcs = Object.keys(index.functions);
  const cls = Object.keys(index.classes);
  return {
    totalFiles: f.length,
    totalFunctions: funcs.length,
    totalClasses: cls.length,
    lastScan: index.lastScan ? new Date(index.lastScan).toISOString() : "never"
  };
}
