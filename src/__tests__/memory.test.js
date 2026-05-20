import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe("memory.js", () => {
  const testHistoryPath = path.join(__dirname, ".test-history.json");
  const testMemoryPath = path.join(__dirname, ".test-memory.json");

  before(() => {
    process.env.HISTORY_FILE = testHistoryPath;
    process.env.MEMORY_FILE = testMemoryPath;
  });

  after(() => {
    if (fs.existsSync(testHistoryPath)) fs.unlinkSync(testHistoryPath);
    if (fs.existsSync(testMemoryPath)) fs.unlinkSync(testMemoryPath);
  });

  it("should return empty array when no history exists", async () => {
    const { loadHistory } = await import("../core/memory.js");
    const history = loadHistory();
    assert.deepStrictEqual(history, []);
  });

  it("should save and load history", async () => {
    const { saveHistory, loadHistory } = await import("../core/memory.js");
    const messages = [
      { role: "system", content: "test" },
      { role: "user", content: "hello" },
      { role: "assistant", content: "hi" }
    ];
    saveHistory(messages);
    const loaded = loadHistory();
    assert.strictEqual(loaded.length, 3);
  });

  it("should evict old messages when exceeding max", async () => {
    const { saveHistory } = await import("../core/memory.js");
    const messages = [
      { role: "system", content: "sys" },
      ...Array.from({ length: 15 }, (_, i) => ({ role: i % 2 === 0 ? "user" : "assistant", content: `msg${i}` }))
    ];
    const result = saveHistory(messages);
    assert.strictEqual(result.summaryUpdateNeeded, true);
    assert.ok(result.evicted.length > 0);
  });

  it("should save and load long term memory", async () => {
    const { saveLongTermMemory, loadLongTermMemory } = await import("../core/memory.js");
    const summary = "Test summary: important facts";
    saveLongTermMemory(summary);
    const loaded = loadLongTermMemory();
    assert.strictEqual(loaded, summary);
  });

  it("should clear history and memory", async () => {
    const { saveHistory, loadHistory, clearHistory, saveLongTermMemory, loadLongTermMemory } = await import("../core/memory.js");
    saveHistory([{ role: "user", content: "test" }]);
    saveLongTermMemory("memory");
    clearHistory();
    assert.strictEqual(loadHistory().length, 0);
    assert.strictEqual(loadLongTermMemory(), "");
  });
});