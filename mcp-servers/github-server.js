#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { execSync } from "node:child_process";

const server = new Server({ name: "codigox-github", version: "0.1.0" }, {
  capabilities: { tools: {} }
});

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "git_status",
      description: "Muestra el estado actual del repositorio git",
      inputSchema: { type: "object", properties: {} }
    },
    {
      name: "git_diff",
      description: "Muestra los cambios no commiteados",
      inputSchema: { type: "object", properties: { staged: { type: "boolean" } } }
    },
    {
      name: "git_commit",
      description: "Crea un commit con los cambios staged",
      inputSchema: {
        type: "object",
        properties: { message: { type: "string" } },
        required: ["message"]
      }
    },
    {
      name: "git_log",
      description: "Muestra el historial de commits",
      inputSchema: {
        type: "object",
        properties: { count: { type: "number", description: "Número de commits a mostrar" } }
      }
    },
    {
      name: "git_branch",
      description: "Lista o crea ramas",
      inputSchema: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["list", "create", "delete"] },
          name: { type: "string" }
        },
        required: ["action"]
      }
    },
    {
      name: "github_issue",
      description: "Abre una issue en GitHub (requiere gh CLI)",
      inputSchema: {
        type: "object",
        properties: {
          title: { type: "string" },
          body: { type: "string" }
        },
        required: ["title"]
      }
    }
  ]
}));

function git(args) {
  return execSync(`git ${args}`, { encoding: "utf-8", cwd: process.cwd(), timeout: 10000 });
}

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  try {
    switch (name) {
      case "git_status":
        return { content: [{ type: "text", text: git("status") }] };
      case "git_diff": {
        const cmd = args?.staged ? "diff --cached" : "diff";
        return { content: [{ type: "text", text: git(cmd).substring(0, 5000) || "(sin cambios)" }] };
      }
      case "git_commit": {
        git(`add -A`);
        const out = git(`commit -m "${(args.message || "").replace(/"/g, '\\"')}"`);
        return { content: [{ type: "text", text: out }] };
      }
      case "git_log": {
        const count = args?.count || 10;
        const out = git(`log --oneline -${count}`);
        return { content: [{ type: "text", text: out || "(sin commits)" }] };
      }
      case "git_branch": {
        if (args.action === "list") {
          return { content: [{ type: "text", text: git("branch") }] };
        } else if (args.action === "create" && args.name) {
          return { content: [{ type: "text", text: git(`checkout -b ${args.name}`) }] };
        } else if (args.action === "delete" && args.name) {
          return { content: [{ type: "text", text: git(`branch -d ${args.name}`) }] };
        }
        throw new Error("Argumentos inválidos");
      }
      case "github_issue": {
        const body = args.body ? `--body "${args.body.replace(/"/g, '\\"')}"` : "";
        const out = execSync(`gh issue create --title "${args.title.replace(/"/g, '\\"')}" ${body}`, { encoding: "utf-8", timeout: 15000 });
        return { content: [{ type: "text", text: `✓ Issue creada: ${out.trim()}` }] };
      }
      default:
        throw new Error(`Tool desconocida: ${name}`);
    }
  } catch (e) {
        return { content: [{ type: "text", text: `Error: ${e.message.substring(0, 500)}` }], isError: true };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
