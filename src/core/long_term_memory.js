import fs from "node:fs";
import { resolveMemory, APP_NAME } from "./config.js";

const MEMORY_FILE = resolveMemory();

export class MemoryStore {
  constructor() {
    this.data = this._load();
  }

  _load() {
    let data = {
      chunks: [],
      diary: [],
      profile: { languages: [], conventions: [], frequentErrors: [], patterns: [] },
      decisions: []
    };
    try {
      if (fs.existsSync(MEMORY_FILE)) {
        const loaded = JSON.parse(fs.readFileSync(MEMORY_FILE, "utf-8"));
        data = { ...data, ...loaded };
        if (!data.chunks) data.chunks = [];
        if (!data.diary) data.diary = [];
        if (!data.decisions) data.decisions = [];
        if (!data.profile) data.profile = { languages: [], conventions: [], frequentErrors: [], patterns: [] };
      }
    } catch (e) {}
    return data;
  }

  _save() {
    try {
      fs.writeFileSync(MEMORY_FILE, JSON.stringify(this.data, null, 2));
    } catch (e) {}
  }

  _extractKeywords(text, maxWords = 20) {
    const words = text.toLowerCase()
      .replace(/[{}().,;:!?@#$%^&*_=\[\]`~'"\n\r]/g, " ")
      .split(/\s+/)
      .filter(w => w.length > 3 && !/^\d+$/.test(w) && !["this","that","with","from","have","been","were","their","there","which","would","about","could","should","after","before","being","while","where","those","these","java","script","const","async","await","function","return","import","export","class","final","static","void","null","undef"].includes(w));

    const freq = {};
    for (const w of words) {
      freq[w] = (freq[w] || 0) + 1;
    }

    return Object.entries(freq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, maxWords)
      .map(([w]) => w);
  }

  _cosineSimilarity(vecA, vecB) {
    const setA = new Set(vecA);
    const setB = new Set(vecB);
    const intersection = [...setA].filter(w => setB.has(w)).length;
    if (intersection === 0) return 0;
    const mag = Math.sqrt(setA.size) * Math.sqrt(setB.size);
    return intersection / mag;
  }

  remember(text, context = {}) {
    const chunk = {
      id: this.data.chunks.length + 1,
      text: text.substring(0, 2000),
      keywords: this._extractKeywords(text + " " + (context.title || "")),
      type: context.type || "general",
      file: context.file || "",
      timestamp: Date.now(),
      title: context.title || ""
    };

    this.data.chunks.push(chunk);
    if (this.data.chunks.length > 500) {
      this.data.chunks = this.data.chunks.slice(-500);
    }
    this._save();
    return chunk;
  }

  recall(query, limit = 5) {
    if (this.data.chunks.length === 0) return [];

    const queryKeywords = this._extractKeywords(query);

    const scored = this.data.chunks.map(chunk => ({
      chunk,
      score: this._cosineSimilarity(queryKeywords, chunk.keywords)
    }));

    return scored
      .sort((a, b) => b.score - a.score)
      .filter(s => s.score > 0.05)
      .slice(0, limit)
      .map(s => s.chunk);
  }

  addDecision(title, description, details = "") {
    const decision = {
      id: this.data.decisions.length + 1,
      title,
      description,
      details,
      timestamp: Date.now(),
      date: new Date().toISOString().split("T")[0]
    };
    this.data.decisions.push(decision);
    if (this.data.decisions.length > 100) {
      this.data.decisions = this.data.decisions.slice(-100);
    }
    this._save();
    this._updateDiary(decision);
    return decision;
  }

  _updateDiary(decision) {
    if (!this.data.diary.find(d => d.title === decision.title && d.date === decision.date)) {
      const entry = {
        title: decision.title,
        description: decision.description,
        date: decision.date,
        timestamp: decision.timestamp
      };
      this.data.diary.push(entry);
      if (this.data.diary.length > 200) {
        this.data.diary = this.data.diary.slice(-200);
      }
      this._save();
    }
  }

  getDecisions(limit = 10) {
    return this.data.decisions.slice(-limit).reverse();
  }

  getDiary(limit = 20) {
    return this.data.diary.slice(-limit).reverse().map(e =>
      `- ${e.date}: ${e.title} — ${e.description}`
    ).join("\n");
  }

  updateProfile(key, value) {
    if (key === "language" && !this.data.profile.languages.includes(value)) {
      this.data.profile.languages.push(value);
    }
    if (key === "convention" && !this.data.profile.conventions.includes(value)) {
      this.data.profile.conventions.push(value);
    }
    if (key === "pattern" && !this.data.profile.patterns.includes(value)) {
      this.data.profile.patterns.push(value);
    }
    this._save();
  }

  getProfile() {
    return this.data.profile;
  }

  getContextSummary() {
    const recent = this.data.chunks.slice(-3);
    const decisions = this.data.decisions.slice(-3);
    let ctx = "";

    if (recent.length > 0) {
      ctx += "# Contexto Reciente\n";
      for (const r of recent) {
        ctx += `- ${r.title || r.type}: ${r.text.substring(0, 100)}...\n`;
      }
    }

    if (decisions.length > 0) {
      ctx += "\n# Decisiones Recientes\n";
      for (const d of decisions) {
        ctx += `- ${d.title}: ${d.description}\n`;
      }
    }

    const profile = this.data.profile;
    if (profile.languages.length > 0) {
      ctx += `\n# Perfil del Programador\n`;
      ctx += `- Lenguajes: ${profile.languages.join(", ")}\n`;
      if (profile.conventions.length > 0) ctx += `- Convenciones: ${profile.conventions.join(", ")}\n`;
      if (profile.patterns.length > 0) ctx += `- Patrones preferidos: ${profile.patterns.join(", ")}\n`;
    }

    return ctx;
  }
}

export const memoryStore = new MemoryStore();
