import path from "node:path";

export const APP_NAME = "CódigoX";
export const APP_VERSION = "0.1.0";
export const APP_TAGLINE = "Build the future";
export const APP_COLORS = { black: "#0a0a0a", yellow: "#F5C300" };

export const CONFIG_FILE = ".codigox.json";
export const HISTORY_FILE = ".codigox-history.json";
export const MEMORY_FILE = ".codigox-memory.json";

export function resolveConfig() {
  return path.resolve(CONFIG_FILE);
}

export function resolveHistory() {
  return path.resolve(HISTORY_FILE);
}

export function resolveMemory() {
  return path.resolve(MEMORY_FILE);
}
