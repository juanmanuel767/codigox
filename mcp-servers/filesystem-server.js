#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const PROJECT_ROOT = process.cwd();
const server = new Server({ name: "codigox-filesystem", version: "0.1.0" }, {
  capabilities: { tools: {} }
});

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "read_file",
      description: "Lee el contenido de un archivo del proyecto",
      inputSchema: {
        type: "object",
        properties: { path: { type: "string", description: "Ruta del archivo" } },
        required: ["path"]
      }
    },
    {
      name: "write_file",
      description: "Escribe contenido en un archivo del proyecto",
      inputSchema: {
        type: "object",
        properties: {
          path: { type: "string" },
          content: { type: "string" }
        },
        required: ["path", "content"]
      }
    },
    {
      name: "list_directory",
      description: "Lista el contenido de un directorio",
      inputSchema: {
        type: "object",
        properties: { path: { type: "string", description: "Ruta del directorio" } },
        required: ["path"]
      }
    },
    {
      name: "search_files",
      description: "Busca texto en archivos del proyecto",
      inputSchema: {
        type: "object",
        properties: { pattern: { type: "string", description: "Texto a buscar" } },
        required: ["pattern"]
      }
    },
    {
      name: "file_info",
      description: "Obtiene información de un archivo",
      inputSchema: {
        type: "object",
        properties: { path: { type: "string" } },
        required: ["path"]
      }
    }
  ]
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case "read_file": {
        const abs = path.resolve(PROJECT_ROOT, args.path);
        if (!abs.startsWith(PROJECT_ROOT)) throw new Error("Acceso denegado");
        const content = fs.readFileSync(abs, "utf-8");
        return { content: [{ type: "text", text: content.substring(0, 10000) }] };
      }
      case "write_file": {
        const abs = path.resolve(PROJECT_ROOT, args.path);
        if (!abs.startsWith(PROJECT_ROOT)) throw new Error("Acceso denegado");
        const dir = path.dirname(abs);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(abs, args.content, "utf-8");
        return { content: [{ type: "text", text: `✓ Escrito: ${args.path}` }] };
      }
      case "list_directory": {
        const abs = path.resolve(PROJECT_ROOT, args.path);
        if (!abs.startsWith(PROJECT_ROOT)) throw new Error("Acceso denegado");
        const entries = fs.readdirSync(abs, { withFileTypes: true });
        const listing = entries
          .filter(e => !e.name.startsWith(".") && e.name !== "node_modules")
          .map(e => `${e.isDirectory() ? "📁" : "📄"} ${e.name}`)
          .join("\n");
        return { content: [{ type: "text", text: listing }] };
      }
      case "search_files": {
        const cmd = `grep -rnI --exclude-dir=node_modules --exclude-dir=.git "${args.pattern.replace(/"/g, '\\"')}" ${PROJECT_ROOT} 2>/dev/null | head -50`;
        const output = execSync(cmd, { encoding: "utf-8", timeout: 10000 });
        return { content: [{ type: "text", text: output || "Sin resultados" }] };
      }
      case "file_info": {
        const abs = path.resolve(PROJECT_ROOT, args.path);
        if (!abs.startsWith(PROJECT_ROOT)) throw new Error("Acceso denegado");
        const stat = fs.statSync(abs);
        const info = {
          size: stat.size,
          created: stat.birthtime,
          modified: stat.mtime,
          isDirectory: stat.isDirectory(),
          isFile: stat.isFile(),
          extension: path.extname(abs)
        };
        return { content: [{ type: "text", text: JSON.stringify(info, null, 2) }] };
      }
      default:
        throw new Error(`Tool desconocida: ${name}`);
    }
  } catch (e) {
    return { content: [{ type: "text", text: `Error: ${e.message}` }], isError: true };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
