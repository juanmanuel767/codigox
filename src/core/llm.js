import fs from "node:fs";
import { resolveConfig, APP_NAME } from "./config.js";

let lastRequestTime = 0;
const MIN_REQUEST_INTERVAL = 500;

export async function chatStream(messages, onChunk, modelOverride) {
  const cfgPath = resolveConfig();
  if (!fs.existsSync(cfgPath)) {
    throw new Error(`Configuración no encontrada. Ejecuta '${APP_NAME.toLowerCase()} init' primero.`);
  }

  let cfg;
  try {
    cfg = JSON.parse(fs.readFileSync(cfgPath, "utf-8"));
  } catch (e) {
    throw new Error(`Error parseando ${cfgPath.split("/").pop()}: ${e.message}`);
  }

  if (modelOverride) {
    cfg = { ...cfg, ...modelOverride };
  }

  if (!cfg.model) {
    throw new Error("Configuración inválida: falta el campo 'model'");
  }
  if (!cfg.endpoint) {
    throw new Error("Configuración inválida: falta el campo 'endpoint'");
  }

  const now = Date.now();
  const timeSinceLastRequest = now - lastRequestTime;
  if (timeSinceLastRequest < MIN_REQUEST_INTERVAL) {
    await new Promise(r => setTimeout(r, MIN_REQUEST_INTERVAL - timeSinceLastRequest));
  }
  lastRequestTime = Date.now();

  const isOllama = cfg.provider === "ollama" || !cfg.provider;
  const isOpenAICompatible = ["openai", "openrouter", "anthropic", "groq"].includes(cfg.provider);
  const isAnthropic = cfg.provider === "anthropic";
  const isOpenRouter = cfg.provider === "openrouter";
  let endpoint = cfg.endpoint;

  if (isOllama && endpoint.endsWith("/api/generate")) {
    endpoint = endpoint.replace("/api/generate", "/api/chat");
  } else if (isOllama && !endpoint.endsWith("/api/chat")) {
    endpoint = `${endpoint.replace(/\/$/, "")}/api/chat`;
  }

  const headers = { "Content-Type": "application/json" };

  if (isOpenAICompatible && cfg.apiKey) {
    if (cfg.provider === "anthropic") {
      headers["x-api-key"] = cfg.apiKey;
      headers["anthropic-version"] = "2023-06-01";
    } else if (isOpenRouter) {
      headers["Authorization"] = `Bearer ${cfg.apiKey}`;
      headers["HTTP-Referer"] = "https://devassist.local";
      headers["X-Title"] = APP_NAME;
    } else {
      headers["Authorization"] = `Bearer ${cfg.apiKey}`;
    }
  }

  let payload;
  if (cfg.provider === "anthropic") {
    payload = {
      model: cfg.model,
      messages: messages.map(m => ({ role: m.role === "assistant" ? "assistant" : m.role, content: m.content })),
      max_tokens: cfg.maxTokens ?? 4096,
      stream: true
    };
  } else {
    payload = {
      model: cfg.model,
      messages: messages,
      stream: true,
      ...(isOllama ? { options: { temperature: cfg.temperature ?? 0.7 } } : { temperature: cfg.temperature ?? 0.7 })
    };
  }

  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(payload)
    });
  } catch (e) {
    throw new Error(`Error de conexión: ${e.message}. ¿Está el servidor LLM ejecutándose?`);
  }

  if (!response.ok) {
    let errorDetail = "";
    try {
      const errBody = await response.text();
      errorDetail = errBody.substring(0, 200);
    } catch (e) {}
    throw new Error(`HTTP ${response.status}: ${response.statusText}${errorDetail ? ` - ${errorDetail}` : ""}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let done = false;
  let fullResponse = "";
  let hasContent = false;

  while (!done) {
    const { value, done: doneReading } = await reader.read();
    done = doneReading;
    if (value) {
      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split('\n').filter(l => l.trim().length > 0);
      for (const line of lines) {
        try {
          let lineContent = line;
          if (lineContent.startsWith("data: ")) {
            lineContent = lineContent.slice(6);
          }
          if (lineContent === "[DONE]") {
            done = true;
            break;
          }
          const data = JSON.parse(lineContent);

          let text = "";
          if (isOllama && data.message && data.message.content) {
            text = data.message.content;
          } else if (isOpenAICompatible && data.choices && data.choices[0]?.delta?.content) {
            text = data.choices[0].delta.content;
          } else if (isAnthropic && data.type === "content_block_delta" && data.delta?.text) {
            text = data.delta.text;
          }

          if (text) {
            hasContent = true;
            fullResponse += text;
            if (onChunk) onChunk(text);
          }
        } catch(e) {
        }
      }
    }
  }

  if (!hasContent) {
    throw new Error("El modelo no devolvió contenido. Verifica que el modelo esté instalado y funcionando.");
  }

  return fullResponse;
}
