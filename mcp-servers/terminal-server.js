#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { execSync, spawn } from "node:child_process";

const PROJECT_ROOT = process.cwd();
const server = new Server({ name: "codigox-terminal", version: "0.1.0" }, {
  capabilities: { tools: {} }
});

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "run_command",
      description: "Ejecuta un comando bash en el proyecto",
      inputSchema: {
        type: "object",
        properties: { command: { type: "string", description: "Comando a ejecutar" } },
        required: ["command"]
      }
    },
    {
      name: "npm_install",
      description: "Instala dependencias npm",
      inputSchema: {
        type: "object",
        properties: { packages: { type: "string", description: "Paquetes a instalar (opcional)" } }
      }
    },
    {
      name: "run_script",
      description: "Ejecuta un script (node, python, bash)",
      inputSchema: {
        type: "object",
        properties: {
          language: { type: "string", enum: ["node", "python", "bash"] },
          code: { type: "string" }
        },
        required: ["language", "code"]
      }
    },
    {
      name: "check_dependency",
      description: "Verifica si un comando existe en el sistema",
      inputSchema: {
        type: "object",
        properties: { command: { type: "string" } },
        required: ["command"]
      }
    }
  ]
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case "run_command": {
        const output = execSync(args.command, {
          encoding: "utf-8",
          timeout: 30000,
          cwd: PROJECT_ROOT
        });
        return { content: [{ type: "text", text: output.substring(0, 5000) || "(sin salida)" }] };
      }
      case "npm_install": {
        const cmd = args.packages ? `npm install ${args.packages}` : "npm install";
        const output = execSync(cmd, { encoding: "utf-8", timeout: 60000, cwd: PROJECT_ROOT });
        return { content: [{ type: "text", text: output.substring(0, 2000) }] };
      }
      case "run_script": {
        const tmpFile = `/tmp/codigox-script-${Date.now()}`;
        fs.writeFileSync(tmpFile, args.code);
        let cmd = "";
        if (args.language === "node") cmd = `node ${tmpFile}`;
        else if (args.language === "python") cmd = `python3 ${tmpFile}`;
        else if (args.language === "bash") { fs.chmodSync(tmpFile, "755"); cmd = `bash ${tmpFile}`; }
        const output = execSync(cmd, { encoding: "utf-8", timeout: 15000 });
        try { fs.unlinkSync(tmpFile); } catch(e) {}
        return { content: [{ type: "text", text: output.substring(0, 3000) || "(sin salida)" }] };
      }
      case "check_dependency": {
        try {
          execSync(`which ${args.command}`, { encoding: "utf-8" });
          return { content: [{ type: "text", text: `✓ ${args.command} está instalado` }] };
        } catch {
          return { content: [{ type: "text", text: `✗ ${args.command} no encontrado` }] };
        }
      }
      default:
        throw new Error(`Tool desconocida: ${name}`);
    }
  } catch (e) {
    return { content: [{ type: "text", text: `Error: ${e.message.substring(0, 500)}` }], isError: true };
  }
});

import fs from "node:fs";
const transport = new StdioServerTransport();
await server.connect(transport);
