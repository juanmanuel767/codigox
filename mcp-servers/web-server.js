#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import * as cheerio from "cheerio";

const server = new Server({ name: "codigox-web", version: "0.1.0" }, {
  capabilities: { tools: {} }
});

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "search_web",
      description: "Busca información en internet",
      inputSchema: {
        type: "object",
        properties: { query: { type: "string", description: "Término de búsqueda" } },
        required: ["query"]
      }
    },
    {
      name: "fetch_url",
      description: "Obtiene y extrae texto de una página web",
      inputSchema: {
        type: "object",
        properties: { url: { type: "string" } },
        required: ["url"]
      }
    },
    {
      name: "search_docs",
      description: "Busca en documentación oficial (npm, MDN, Python, etc.)",
      inputSchema: {
        type: "object",
        properties: {
          library: { type: "string", description: "Librería/lenguaje" },
          topic: { type: "string", description: "Tema a buscar" }
        },
        required: ["library", "topic"]
      }
    }
  ]
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case "search_web": {
        const q = encodeURIComponent(args.query);
        const res = await fetch(`https://html.duckduckgo.com/html/?q=${q}`, {
          headers: { "User-Agent": "Mozilla/5.0" }
        });
        const html = await res.text();
        const $ = cheerio.load(html);
        let results = [];
        $(".result").each((i, el) => {
          if (i >= 5) return;
          const title = $(el).find(".result__title").text().trim();
          const snippet = $(el).find(".result__snippet").text().trim();
          let link = $(el).find(".result__url").attr("href");
          if (link?.startsWith("//duckduckgo.com/l/?uddg=")) {
            link = decodeURIComponent(link.split("uddg=")[1].split("&")[0]);
          }
          if (title) results.push(`${i + 1}. ${title}\n   ${link}\n   ${snippet}`);
        });
        return { content: [{ type: "text", text: results.join("\n\n") || "Sin resultados" }] };
      }
      case "fetch_url": {
        const res = await fetch(args.url, {
          headers: { "User-Agent": "Mozilla/5.0" }
        });
        const html = await res.text();
        const $ = cheerio.load(html);
        $("script, style, nav, footer, header, noscript").remove();
        const text = $("body").text().replace(/\s+/g, " ").trim();
        return { content: [{ type: "text", text: text.substring(0, 8000) }] };
      }
      case "search_docs": {
        const q = encodeURIComponent(`${args.library} ${args.topic}`);
        const sources = [
          `https://developer.mozilla.org/en-US/search?q=${q}`,
          `https://www.npmjs.com/search?q=${q}`,
          `https://docs.python.org/3/search.html?q=${q}`
        ];
        const res = await fetch(sources[0], { headers: { "User-Agent": "Mozilla/5.0" } });
        const html = await res.text();
        const $ = cheerio.load(html);
        let results = [];
        $("a").each((i, el) => {
          if (i >= 5) return;
          const text = $(el).text().trim();
          const href = $(el).attr("href");
          if (text && href && !href.startsWith("#")) {
            results.push(`${text}\n   https://developer.mozilla.org${href}`);
          }
        });
        return { content: [{ type: "text", text: results.join("\n\n") || `Buscar "${args.topic}" en documentación de ${args.library}\nhttps://www.google.com/search?q=${q}` }] };
      }
      default:
        throw new Error(`Tool desconocida: ${name}`);
    }
  } catch (e) {
    return { content: [{ type: "text", text: `Error: ${e.message.substring(0, 300)}` }], isError: true };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
