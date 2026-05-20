const ERROR_SUGGESTIONS = {
  "401": "API key inválida. Corre: codigox set-apikey <proveedor> <key>",
  "402": "La API key no tiene créditos. Agrega fondos o usa otro proveedor.",
  "403": "Acceso denegado. Verifica tu API key.",
  "429": "Demasiadas requests. Espera unos segundos e intenta de nuevo.",
  "500": "Error del servidor. Intenta de nuevo o cambia de proveedor.",
  "ECONNREFUSED": "Conexión rechazada. ¿Está Ollama corriendo? → ollama serve",
  "ETIMEDOUT": "Timeout de conexión. Revisa tu internet o endpoint.",
  "ENOTFOUND": "Endpoint no encontrado. Revisa la URL en .codigox.json",
  "fetch failed": "Error de red. Verifica tu conexión a internet.",
  "model": "Modelo no encontrado. Lista modelos con: codigox models",
  "Bad control character": "Error de parseo del LLM. Reintentando...",
  "Unexpected token": "Error de parseo del LLM. Reintentando..."
};

export function getErrorSuggestion(error) {
  const msg = error.message || String(error);

  for (const [pattern, suggestion] of Object.entries(ERROR_SUGGESTIONS)) {
    if (msg.includes(pattern)) {
      return suggestion;
    }
  }

  if (msg.includes("HTTP 4") || msg.includes("HTTP 5")) {
    const code = msg.match(/HTTP (\d+)/)?.[1];
    if (code) return `Error HTTP ${code}. Revisa tu conexión y API key.`;
  }

  return null;
}

export function formatErrorMessage(error) {
  const msg = error.message || String(error);
  const suggestion = getErrorSuggestion(error);
  let output = `❌ ${msg}`;
  if (suggestion) output += `\n\n💡 ${suggestion}`;
  return output;
}
