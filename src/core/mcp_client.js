import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import fs from "node:fs";
import { resolveConfig, APP_NAME } from "./config.js";

let mcpClients = {};
let mcpToolsCache = [];
let mcpInitialized = false;
let mcpServerConfigs = {};

export async function initMcpServers() {
  if (mcpInitialized) return;
  const cfgPath = resolveConfig();
  if (!fs.existsSync(cfgPath)) return;
  
  try {
    const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf-8"));
    mcpServerConfigs = cfg.mcpServers || {};
    mcpInitialized = true;
    // Don't connect yet — lazy connect on first tool call
  } catch (e) {
  }
}

async function connectServers() {
  for (const [serverName, config] of Object.entries(mcpServerConfigs)) {
    if (mcpClients[serverName]) continue;
    try {
      const transport = new StdioClientTransport({
        command: config.command,
        args: config.args || [],
        env: { ...process.env, ...(config.env || {}) }
      });
      
      const client = new Client({
        name: APP_NAME.toLowerCase(),
        version: "0.1.0"
      }, {
        capabilities: { tools: {} }
      });
      
      await client.connect(transport);
      
      const toolsResponse = await client.listTools();
      const tools = toolsResponse.tools || [];
      
      mcpClients[serverName] = { client, tools };
      
      for (const t of tools) {
        mcpToolsCache.push({
          server: serverName,
          name: t.name,
          description: t.description,
          inputSchema: t.inputSchema
        });
      }
    } catch (e) {}
  }
}

export function getMcpToolsPrompt() {
  if (mcpToolsCache.length === 0) return "";
  
  let prompt = `\nAdemás, tienes acceso a herramientas externas a través de MCP (Model Context Protocol). Puedes usarlas igual que las herramientas nativas:\n`;
  for (const t of mcpToolsCache) {
    prompt += `- "${t.name}": ${t.description}\n`;
    try {
       prompt += `  Esquema de argumentos: ${JSON.stringify(t.inputSchema.properties)}\n`;
    } catch(e) {}
  }
  return prompt;
}

export function isMcpTool(toolName) {
  return mcpToolsCache.some(t => t.name === toolName);
}

export async function callMcpTool(toolName, args) {
  // Lazy connect all servers
  await connectServers();
  
  const toolMeta = mcpToolsCache.find(t => t.name === toolName);
  if (!toolMeta) throw new Error(`Herramienta MCP no encontrada: ${toolName}`);
  
  const server = mcpClients[toolMeta.server];
  if (!server) throw new Error(`Servidor MCP desconectado: ${toolMeta.server}`);
  
  try {
    const result = await server.client.callTool({
      name: toolName,
      arguments: args
    });
    
    let output = "";
    if (result && result.content) {
      for (const content of result.content) {
        if (content.type === "text") {
          output += content.text + "\n";
        } else {
          output += `[Contenido no textual: ${content.type}]\n`;
        }
      }
    }
    return output.trim();
  } catch (e) {
    return `Error ejecutando herramienta MCP ${toolName}: ${e.message}`;
  }
}
