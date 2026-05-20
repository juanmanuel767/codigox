import fs from "node:fs";
import path from "node:path";
import * as babelParser from "@babel/parser";
import { memoryStore } from "./long_term_memory.js";

const SNAPSHOT_DIR = path.resolve(".codigox-snapshots");

function ensureSnapshotDir() {
  if (!fs.existsSync(SNAPSHOT_DIR)) {
    fs.mkdirSync(SNAPSHOT_DIR, { recursive: true });
  }
}

export function createSnapshot(filePath) {
  ensureSnapshotDir();
  const absolute = path.resolve(filePath);
  if (!fs.existsSync(absolute)) return null;

  const content = fs.readFileSync(absolute, "utf-8");
  const timestamp = Date.now();
  const snapshotFile = path.join(SNAPSHOT_DIR, `${path.basename(filePath)}.${timestamp}.snap`);
  fs.writeFileSync(snapshotFile, content);

  return { file: filePath, timestamp, backup: snapshotFile };
}

export function listSnapshots(filePath) {
  ensureSnapshotDir();
  const base = path.basename(filePath);
  const snaps = fs.readdirSync(SNAPSHOT_DIR)
    .filter(f => f.startsWith(base + ".") && f.endsWith(".snap"))
    .map(f => {
      const ts = parseInt(f.split(".")[1], 10);
      return { file: f, timestamp: ts, date: new Date(ts).toISOString() };
    })
    .sort((a, b) => b.timestamp - a.timestamp);
  return snaps;
}

export function restoreSnapshot(snapshotFile) {
  const snapPath = path.join(SNAPSHOT_DIR, snapshotFile);
  if (!fs.existsSync(snapPath)) return null;

  const content = fs.readFileSync(snapPath, "utf-8");
  return content;
}

export class Surgeon {
  constructor(filePath) {
    this.filePath = path.resolve(filePath);
    this.source = fs.readFileSync(this.filePath, "utf-8");
    this.lines = this.source.split("\n");
    this.ast = null;
    this.ext = path.extname(filePath).toLowerCase();
  }

  parse() {
    if (![".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs"].includes(this.ext)) {
      return null;
    }
    try {
      this.ast = babelParser.parse(this.source, {
        sourceType: "module",
        plugins: ["jsx", "typescript", "decorators-legacy", "classProperties", "optionalChaining", "nullishCoalescingOperator"]
      });
      return this.ast;
    } catch (e) {
      return null;
    }
  }

  findNode(name, type = "any") {
    if (!this.ast && !this.parse()) {
      return this._findByRegex(name);
    }

    const results = [];
    const self = this;
    const targetTypes = {
      function: ["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"],
      class: ["ClassDeclaration", "ClassExpression"],
      method: ["ClassMethod", "ObjectMethod", "ClassPrivateMethod"],
      variable: ["VariableDeclaration"],
      any: ["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression", "ClassDeclaration", "ClassExpression", "ClassMethod", "VariableDeclaration", "ExportNamedDeclaration", "ExportDefaultDeclaration"]
    };

    const types = targetTypes[type] || targetTypes.any;

    function walk(node) {
      if (!node || typeof node !== "object") return;

      if (node.type && types.includes(node.type)) {
        let nodeName = "";
        if (node.id) nodeName = node.id.name;
        else if (node.key && node.key.name) nodeName = node.key.name;
        else if (node.declarations && node.declarations[0]?.id?.name) nodeName = node.declarations[0].id.name;

        if (nodeName === name || !name) {
          if (node.loc && self.lines) {
            results.push({
              name: nodeName,
              type: node.type,
              startLine: node.loc.start.line,
              endLine: node.loc.end.line,
              startCol: node.loc.start.column,
              endCol: node.loc.end.column,
              code: self.lines.slice(node.loc.start.line - 1, node.loc.end.line).join("\n")
            });
          }
        }
      }

      for (const key in node) {
        if (!node[key] || typeof node[key] !== "object") continue;
        if (key === "leadingComments" || key === "trailingComments") continue;
        if (Array.isArray(node[key])) {
          node[key].forEach(child => walk(child));
        } else {
          walk(node[key]);
        }
      }
    }

    walk(this.ast.program);
    return results;
  }

  _findByRegex(name) {
    const results = [];
    const patterns = [
      new RegExp(`(?:function|async\\s+function)\\s+${name}\\s*\\(`, "g"),
      new RegExp(`(?:class|interface)\\s+${name}\\s*(?:extends|implements|\\{)`, "g"),
      new RegExp(`(?:const|let|var)\\s+${name}\\s*[:=]\\s*(?:async\\s+)?\\(`, "g"),
      new RegExp(`${name}\\s*[:=]\\s*(?:function|\\()`, "g")
    ];

    for (const pattern of patterns) {
      let match;
      while ((match = pattern.exec(this.source)) !== null) {
        const startPos = match.index;
        const startLine = this.source.substring(0, startPos).split("\n").length;

        let depth = 0;
        let inString = false;
        let char;
        let pos = startPos;
        let endLine = startLine;

        while (pos < this.source.length) {
          char = this.source[pos];
          if (char === '"' || char === "'" || char === "`") {
            const quote = char;
            pos++;
            while (pos < this.source.length && this.source[pos] !== quote) {
              if (this.source[pos] === "\\") pos++;
              pos++;
            }
          } else if (char === "{" || char === "(" || char === "[") {
            depth++;
          } else if (char === "}" || char === ")" || char === "]") {
            depth--;
            if (depth <= 0 && (char === "}" || char === ")")) {
              endLine = this.source.substring(startPos, pos + 1).split("\n").length + startLine - 1;
              break;
            }
          }
          pos++;
        }

        const code = this.lines.slice(startLine - 1, endLine).join("\n");
        if (code.length < 2000) {
          results.push({
            name,
            type: "function",
            startLine,
            endLine,
            code
          });
          break;
        }
      }
    }

    return results;
  }

  getLineRange(nodeInfo) {
    return {
      start: nodeInfo.startLine,
      end: nodeInfo.endLine,
      code: nodeInfo.code
    };
  }

  replace(fullMatch, replacement) {
    const range = typeof fullMatch === "object" && fullMatch.startLine
      ? fullMatch
      : { startLine: 1, endLine: this.lines.length };

    const before = this.lines.slice(0, range.startLine - 1).join("\n");
    const after = this.lines.slice(range.endLine).join("\n");
    const newContent = before + (before ? "\n" : "") + replacement + (after ? "\n" : "") + after;

    const snapshot = createSnapshot(this.filePath);
    fs.writeFileSync(this.filePath, newContent, "utf-8");

    memoryStore.remember(`Editó ${path.basename(this.filePath)}: reemplazó líneas ${range.startLine}-${range.endLine}`, {
      type: "surgical_edit",
      file: this.filePath,
      title: `Editó ${path.basename(this.filePath)}`
    });

    return {
      success: true,
      range,
      snapshot,
      oldLines: range.code || "",
      newLines: replacement
    };
  }

  insertAfter(targetName, code, type = "any") {
    const nodes = this.findNode(targetName, type);
    if (nodes.length === 0) return { success: false, error: `No se encontró "${targetName}"` };

    const target = nodes[0];
    const insertLine = target.endLine;
    this.lines.splice(insertLine, 0, code);
    const newContent = this.lines.join("\n");

    const snapshot = createSnapshot(this.filePath);
    fs.writeFileSync(this.filePath, newContent, "utf-8");

    return { success: true, insertLine, snapshot };
  }

  generateDiff(nodeInfo, newCode) {
    const oldLines = nodeInfo.code || "";
    const oldArr = oldLines.split("\n");
    const newArr = newCode.split("\n");

    let diff = "";
    const maxLen = Math.max(oldArr.length, newArr.length);

    for (let i = 0; i < maxLen; i++) {
      const lineNum = nodeInfo.startLine + i;
      if (i >= oldArr.length) {
        diff += `\x1b[32m+ ${lineNum}: ${newArr[i]}\x1b[0m\n`;
      } else if (i >= newArr.length) {
        diff += `\x1b[31m- ${lineNum}: ${oldArr[i]}\x1b[0m\n`;
      } else if (oldArr[i] !== newArr[i]) {
        diff += `\x1b[31m- ${lineNum}: ${oldArr[i]}\x1b[0m\n`;
        diff += `\x1b[32m+ ${lineNum}: ${newArr[i]}\x1b[0m\n`;
      }
    }

    return diff || "  (sin cambios)";
  }
}

export function getSupportedLanguages() {
  return {
    ".js": "JavaScript",
    ".jsx": "React JSX",
    ".ts": "TypeScript",
    ".tsx": "React TSX",
    ".mjs": "ES Module",
    ".cjs": "CommonJS",
    ".py": "Python",
    ".rs": "Rust",
    ".go": "Go"
  };
}
