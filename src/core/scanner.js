import fs from "node:fs";
import path from "node:path";

export function scanProject(dir = process.cwd()) {
  const result = {
    name: path.basename(dir),
    type: "unknown",
    files: 0,
    structure: [],
    dependencies: [],
    languages: new Set(),
    hasGit: fs.existsSync(path.join(dir, ".git"))
  };

  if (fs.existsSync(path.join(dir, "package.json"))) {
    result.type = "node";
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf-8"));
      if (pkg.dependencies) {
        result.dependencies.push(...Object.keys(pkg.dependencies));
      }
      if (pkg.devDependencies) {
        result.dependencies.push(...Object.keys(pkg.devDependencies));
      }
    } catch (e) {}
  }

  function walk(currentDir, currentPath = "") {
    let entries = [];
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch(e) {
      return;
    }
    
    for (const entry of entries) {
      if (entry.name === "node_modules" || entry.name === ".git") continue;
      
      const fullPath = path.join(currentDir, entry.name);
      const relPath = path.join(currentPath, entry.name);

      if (entry.isDirectory()) {
        walk(fullPath, relPath);
      } else {
        result.files++;
        if (result.structure.length < 100) {
          result.structure.push(relPath);
        } else if (result.structure.length === 100) {
          result.structure.push("... (más archivos truncados)");
        }
        
        const ext = path.extname(entry.name).toLowerCase();
        if (ext === ".js" || ext === ".ts" || ext === ".jsx" || ext === ".tsx") result.languages.add("javascript/typescript");
        else if (ext === ".py") result.languages.add("python");
        else if (ext === ".html") result.languages.add("html");
        else if (ext === ".css") result.languages.add("css");
        else if (ext === ".rs") result.languages.add("rust");
        else if (ext === ".go") result.languages.add("go");
        else if (ext === ".md") result.languages.add("markdown");
      }
    }
  }

  walk(dir);
  result.languages = Array.from(result.languages);
  return result;
}
