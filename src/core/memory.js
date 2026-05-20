import fs from "node:fs";
import { resolveHistory, resolveMemory } from "./config.js";

const HISTORY_FILE = resolveHistory();
const MEMORY_FILE = resolveMemory();
const MAX_MESSAGES = 10; // Keep only last 10 messages (5 pairs) to save tokens

export function loadHistory() {
  if (!fs.existsSync(HISTORY_FILE)) return [];
  try {
    const data = JSON.parse(fs.readFileSync(HISTORY_FILE, "utf-8"));
    return data.messages || [];
  } catch (e) {
    return [];
  }
}

export function saveHistory(messages) {
  let toSave = messages;
  let summaryUpdateNeeded = false;
  let evicted = [];
  
  if (messages.length > 0) {
    const chatMessages = messages.slice(1); // Exclude system prompt
    if (chatMessages.length > MAX_MESSAGES) {
      const keep = chatMessages.slice(-MAX_MESSAGES);
      evicted = chatMessages.slice(0, chatMessages.length - MAX_MESSAGES);
      toSave = [messages[0], ...keep];
      summaryUpdateNeeded = true;
    }
  }
    
  fs.writeFileSync(HISTORY_FILE, JSON.stringify({ messages: toSave }, null, 2));
  return { summaryUpdateNeeded, evicted, newMessages: toSave };
}

export function loadLongTermMemory() {
  if (!fs.existsSync(MEMORY_FILE)) return "";
  try {
    const data = JSON.parse(fs.readFileSync(MEMORY_FILE, "utf-8"));
    return data.summary || "";
  } catch (e) {
    return "";
  }
}

export function saveLongTermMemory(summary) {
  let data = {};
  try {
    if (fs.existsSync(MEMORY_FILE)) {
      data = JSON.parse(fs.readFileSync(MEMORY_FILE, "utf-8"));
    }
  } catch(e) {}
  data.summary = summary;
  fs.writeFileSync(MEMORY_FILE, JSON.stringify(data, null, 2));
}

export function clearHistory() {
  if (fs.existsSync(HISTORY_FILE)) fs.unlinkSync(HISTORY_FILE);
  if (fs.existsSync(MEMORY_FILE)) fs.unlinkSync(MEMORY_FILE);
}
