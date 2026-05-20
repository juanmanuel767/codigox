import fs from "node:fs";
import crypto from "node:crypto";
import { resolveConfig } from "./config.js";
import { chatStream } from "./llm.js";

const CACHE_FILE = ".codigox-cache.json";

let cache = {};
try {
  if (fs.existsSync(CACHE_FILE)) {
    cache = JSON.parse(fs.readFileSync(CACHE_FILE, "utf-8"));
  }
} catch (e) { cache = {}; }

function saveCache() {
  try {
    const limited = {};
    const keys = Object.keys(cache);
    const recent = keys.slice(-200);
    for (const k of recent) limited[k] = cache[k];
    fs.writeFileSync(CACHE_FILE, JSON.stringify(limited), "utf-8");
  } catch (e) {}
}

const TIERS = {
  architect: { model: "llama-3.3-70b-versatile", maxTokens: 2048, desc: "Poderoso (diseño)" },
  coder:     { model: "llama-3.3-70b-versatile", maxTokens: 4096, desc: "Poderoso (código)" },
  reviewer:  { model: "mixtral-8x7b-32768",      maxTokens: 1024, desc: "Rápido (revisión)" },
  tester:    { model: null,  desc: "Sin LLM (local)" },
  debugger:  { model: "llama-3.3-70b-versatile", maxTokens: 4096, desc: "Poderoso (debug)" },
  chat:      { model: "llama-3.3-70b-versatile", maxTokens: 4096, desc: "Chat (default)" }
};

const FAST_MODELS = {
  groq:    { model: "mixtral-8x7b-32768", label: "Mixtral 8x7B" },
  ollama:  { model: "llama3.2:3b",        label: "Llama 3.2 3B" },
  openai:  { model: "gpt-4o-mini",        label: "GPT-4o-mini" },
  openrouter: { model: "gryphe/mythomax-l2-13b", label: "MythoMax 13B" },
  anthropic: { model: "claude-3-haiku-20240307", label: "Claude 3 Haiku" }
};

export function getTierConfig(role) {
  const tier = TIERS[role] || TIERS.chat;
  const cfg = JSON.parse(fs.readFileSync(resolveConfig(), "utf-8"));
  const fast = FAST_MODELS[cfg.provider] || FAST_MODELS.groq;

  if (!tier.model) return null;

  return {
    model: tier.model || fast.model,
    provider: cfg.provider,
    endpoint: cfg.endpoint,
    apiKey: cfg.apiKey,
    maxTokens: tier.maxTokens || 2048,
    temperature: cfg.temperature || 0.7
  };
}

export function getTierSummary() {
  let out = "🧠 Tier de modelos:\n";
  for (const [role, t] of Object.entries(TIERS)) {
    const m = t.model ? `${t.model}` : "—";
    out += `  ${role.padEnd(12)} ${m.padEnd(32)} ${t.desc}\n`;
  }
  return out;
}

export function compressContext(text, maxLen = 1500) {
  if (!text || text.length <= maxLen) return text;
  const lines = text.split("\n");
  const important = lines.filter(l => {
    const t = l.trim();
    return t && (t.startsWith("#") || t.startsWith("- ") || t.startsWith(/^\d+\./) || t.startsWith("*") || t.includes("```"));
  });
  if (important.join("\n").length < maxLen) return important.join("\n");
  return text.substring(0, maxLen) + `\n\n[… ${text.length - maxLen} chars omitidos …]`;
}

export function cacheKey(role, content) {
  const hash = crypto.createHash("md5").update(content).digest("hex");
  return `${role}_${hash}`;
}

export function getCached(role, content) {
  const key = cacheKey(role, content);
  return cache[key]?.result || null;
}

export function setCached(role, content, result) {
  const key = cacheKey(role, content);
  cache[key] = { result, ts: Date.now() };
  saveCache();
}

export async function chatStreamForRole(messages, onChunk, role = "chat") {
  const tierCfg = getTierConfig(role);
  if (!tierCfg) {
    throw new Error(`El rol "${role}" no usa LLM`);
  }
  return chatStream(messages, onChunk, {
    model: tierCfg.model,
    endpoint: tierCfg.endpoint,
    apiKey: tierCfg.apiKey,
    provider: tierCfg.provider,
    maxTokens: tierCfg.maxTokens,
    temperature: tierCfg.temperature
  });
}
