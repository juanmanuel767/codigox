import fs from "node:fs";
import path from "node:path";

const SESSION_FILE = ".codigox-session.json";

export function saveSession(state) {
  try {
    const data = {
      messages: (state.messages || []).slice(-50), // last 50
      currentAgent: state.currentAgent || null,
      timestamp: Date.now(),
      version: "0.1.0"
    };
    fs.writeFileSync(SESSION_FILE, JSON.stringify(data), "utf-8");
  } catch (e) {}
}

export function loadSession() {
  try {
    if (!fs.existsSync(SESSION_FILE)) return null;
    const data = JSON.parse(fs.readFileSync(SESSION_FILE, "utf-8"));
    if (!data.messages || data.messages.length === 0) return null;

    const age = Date.now() - (data.timestamp || 0);
    if (age > 24 * 60 * 60 * 1000) { // expire after 24h
      fs.unlinkSync(SESSION_FILE);
      return null;
    }

    return data;
  } catch (e) {
    return null;
  }
}

export function clearSession() {
  try {
    if (fs.existsSync(SESSION_FILE)) fs.unlinkSync(SESSION_FILE);
  } catch (e) {}
}
