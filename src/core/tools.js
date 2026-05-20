import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import os from "node:os";
import * as cheerio from "cheerio";
import { setScratchpad, getScratchpad } from "./working_memory.js";
import { memoryStore } from "./long_term_memory.js";
import { isSandboxActive, getSandboxPath } from "./sandbox.js";

const PROJECT_ROOT = process.cwd();

/** Rastrea archivos modificados durante la ejecución actual */
const modifiedFiles = new Set();

export function getModifiedFiles() {
  return [...modifiedFiles];
}

export function clearModifiedFiles() {
  modifiedFiles.clear();
}

function isSafePath(targetPath) {
  const absolute = path.resolve(targetPath);
  return absolute.startsWith(PROJECT_ROOT);
}

export const tools = {
  listDirectory: (dirPath = ".") => {
    try {
      const absolute = path.resolve(dirPath);
      if (!isSafePath(absolute)) return "Error: Acceso denegado. Fuera del directorio del proyecto.";
      let entries;
      try {
        entries = fs.readdirSync(absolute, { withFileTypes: true });
      } catch(e) {
        return `Error leyendo directorio: ${e.message}`;
      }
      let result = `Contenido de ${dirPath}:\n`;
      for (const entry of entries) {
        if (entry.name === "node_modules" || entry.name === ".git") continue;
        result += `- ${entry.name}${entry.isDirectory() ? '/' : ''}\n`;
      }
      return result || "Directorio vacío.";
    } catch (e) {
      return `Error: ${e.message}`;
    }
  },

  searchFiles: (query) => {
    try {
      const cmd = `grep -rnI --exclude-dir=node_modules --exclude-dir=.git "${query.replace(/"/g, '\\"')}" .`;
      const stdout = execSync(cmd, { encoding: "utf-8", timeout: 15000, cwd: PROJECT_ROOT });
      return stdout.substring(0, 3000); 
    } catch (e) {
      if (e.status === 1) return "No se encontraron coincidencias.";
      return `Error buscando en archivos: ${e.message}`;
    }
  },

  readFile: (filePath) => {
    try {
      const targetPath = isSandboxActive() ? getSandboxPath(filePath) : filePath;
      const absolute = path.resolve(targetPath);
      if (!isSafePath(absolute)) return "Error: Acceso denegado. Fuera del directorio del proyecto.";
      const content = fs.readFileSync(absolute, "utf-8");
      return content.substring(0, 8000); 
    } catch (e) {
      return `Error leyendo archivo: ${e.message}`;
    }
  },

  writeFile: (filePath, content) => {
    try {
      const targetPath = isSandboxActive() ? getSandboxPath(filePath) : filePath;
      const absolute = path.resolve(targetPath);
      if (!isSafePath(absolute)) return "Error: Acceso denegado. Fuera del directorio del proyecto.";
      
      const dir = path.dirname(absolute);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      
      fs.writeFileSync(absolute, content, "utf-8");
      modifiedFiles.add(filePath);

      memoryStore.remember(content, {
        type: "file_write",
        file: filePath,
        title: `Escribió ${filePath}${isSandboxActive() ? " (sandbox)" : ""}`
      });

      const prefix = isSandboxActive() ? "[Sandbox] " : "";
      return `${prefix}Archivo creado/sobrescrito exitosamente: ${filePath}`;
    } catch (e) {
      return `Error escribiendo archivo: ${e.message}`;
    }
  },

  patchFile: (filePath, searchBlock, replaceBlock) => {
    try {
      const targetPath = isSandboxActive() ? getSandboxPath(filePath) : filePath;
      const absolute = path.resolve(targetPath);
      if (!isSafePath(absolute)) return "Error: Acceso denegado. Fuera del directorio del proyecto.";
      if (!fs.existsSync(absolute)) return "Error: Archivo no encontrado.";

      let content = fs.readFileSync(absolute, "utf-8");
      if (content.includes(searchBlock)) {
        content = content.replace(searchBlock, replaceBlock);
        fs.writeFileSync(absolute, content, "utf-8");
        modifiedFiles.add(filePath);

        memoryStore.remember(`Modificó ${filePath}: reemplazó "${searchBlock.substring(0, 50)}" con "${replaceBlock.substring(0, 50)}"`, {
          type: "file_patch",
          file: filePath,
          title: `Parcheó ${filePath}`
        });

        const prefix = isSandboxActive() ? "[Sandbox] " : "";
        return `${prefix}Archivo parchado exitosamente: ${filePath}`;
      } else {
        return "Error: El bloque de búsqueda (searchBlock) no coincide exactamente con ninguna parte del archivo.";
      }
    } catch (e) {
      return `Error parchando archivo: ${e.message}`;
    }
  },

  runCommand: (cmd) => {
    try {
      const stdout = execSync(cmd, { encoding: "utf-8", timeout: 15000, cwd: PROJECT_ROOT });
      return stdout.substring(0, 3000);
    } catch (e) {
      return `Error ejecutando comando: ${e.message}\nSalida: ${e.stdout || ""}\nError: ${e.stderr || ""}`;
    }
  },
  
  executeScript: (language, code) => {
    try {
      const extMap = { python: ".py", node: ".js", javascript: ".js", bash: ".sh", rust: ".rs" };
      const ext = extMap[language.toLowerCase()] || ".txt";
      const tmpFile = path.join(os.tmpdir(), `codigox_script_${Date.now()}${ext}`);
      fs.writeFileSync(tmpFile, code);
      
      let cmd = "";
      if (ext === ".py") cmd = `python3 ${tmpFile}`;
      else if (ext === ".js") cmd = `node ${tmpFile}`;
      else if (ext === ".sh") {
        fs.chmodSync(tmpFile, "755");
        cmd = `bash ${tmpFile}`;
      } else {
        return "Lenguaje no soportado para ejecución rápida.";
      }
      
      const stdout = execSync(cmd, { encoding: "utf-8", timeout: 15000 });
      try { fs.unlinkSync(tmpFile); } catch(e){}
      return stdout.substring(0, 3000);
    } catch (e) {
      return `Error ejecutando script en ${language}: ${e.message}\nSalida: ${e.stdout || ""}\nError: ${e.stderr || ""}`;
    }
  },
  
  writeScratchpad: (key, value) => {
    setScratchpad(key, value);
    return `Guardado en memoria de corto plazo bajo la clave '${key}'`;
  },
  
  readScratchpad: (key) => {
    const val = getScratchpad(key);
    if (val === null) return `Clave '${key}' no encontrada en el scratchpad.`;
    return val;
  },

  searchWeb: async (query) => {
    try {
      const q = encodeURIComponent(query);
      const res = await fetch(`https://html.duckduckgo.com/html/?q=${q}`, {
        headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36" }
      });
      if (!res.ok) return `Error HTTP buscando en la web: ${res.status}`;
      const html = await res.text();
      const $ = cheerio.load(html);
      let results = [];
      $(".result").each((i, el) => {
        if (i >= 5) return;
        const title = $(el).find(".result__title").text().trim();
        const snippet = $(el).find(".result__snippet").text().trim();
        let link = $(el).find(".result__url").attr("href");
        if (link && link.startsWith("//duckduckgo.com/l/?uddg=")) {
           link = decodeURIComponent(link.split("uddg=")[1].split("&")[0]);
        }
        if (title && link) {
          results.push(`- Título: ${title}\n  URL: ${link}\n  Resumen: ${snippet}`);
        }
      });
      if (results.length === 0) return "No se encontraron resultados en internet.";
      return `Resultados de búsqueda web para "${query}":\n\n` + results.join("\n\n");
    } catch (e) {
      return `Error en búsqueda web: ${e.message}`;
    }
  },

  fetchUrl: async (url) => {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36" },
        redirect: 'follow'
      });
      if (!res.ok) return `Error HTTP accediendo a URL: ${res.status}`;
      const html = await res.text();
      const $ = cheerio.load(html);
      
      $("script, style, nav, footer, header, noscript, iframe, svg, img").remove();
      
      let text = $("body").text();
      text = text.replace(/\s+/g, ' ').trim();
      
      return text.substring(0, 10000); 
    } catch (e) {
      return `Error leyendo URL: ${e.message}`;
    }
  }
};

export const toolsPrompt = `
Puedes usar herramientas (tools) emitiendo una llamada en formato JSON estricto dentro de tu respuesta. Si quieres ejecutar un comando, leer/escribir archivos, buscar en internet o anotar algo, debes incluir EXACTAMENTE esta estructura y detener tu respuesta ahí:

<tool_call>
{"tool": "searchWeb", "args": {"query": "Node.js 22 features"}}
</tool_call>

IMPORTANTE: 
1. El JSON debe ser 100% válido (usa comillas dobles para claves y valores).
2. DEBES envolver el JSON exactamente con las etiquetas <tool_call> y </tool_call>.

Herramientas disponibles:
- "listDirectory": ve el contenido de una carpeta. args: { "dirPath": "." }
- "searchFiles": busca texto en el proyecto. args: { "query": "texto a buscar" }
- "readFile": lee el contenido de un archivo. args: { "filePath": "ruta/al/archivo" }
- "writeFile": crea o sobrescribe un archivo completo. args: { "filePath": "ruta", "content": "contenido completo" }
- "patchFile": reemplaza un bloque exacto en un archivo. args: { "filePath": "ruta", "searchBlock": "texto viejo", "replaceBlock": "texto nuevo" }
- "runCommand": ejecuta un comando bash en el proyecto. args: { "cmd": "comando" }
- "executeScript": ejecuta script temporal (python|node|bash|rust). args: { "language": "python", "code": "codigo" }
- "writeScratchpad": anota variable temporal. args: { "key": "nombre", "value": "valor" }
- "readScratchpad": lee variable temporal. args: { "key": "nombre" }
- "searchWeb": busca información en internet (DuckDuckGo). args: { "query": "tu busqueda" }
- "fetchUrl": extrae el texto limpio de una página web (ideal para leer documentación). args: { "url": "https://..." }

TÚ eres el que debe usar estas herramientas de forma PROACTIVA para construir el proyecto paso a paso o investigar dudas. No le pidas al usuario que busque en internet o cree archivos por ti.
Yo te devolveré el resultado de la herramienta y podrás continuar.
`;
