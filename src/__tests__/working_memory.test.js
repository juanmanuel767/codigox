import { describe, it, beforeEach } from "node:test";
import assert from "node:assert";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe("working_memory.js", () => {
  beforeEach(async () => {
    const { clearScratchpad } = await import("../core/working_memory.js");
    clearScratchpad();
  });

  it("should set and get scratchpad values", async () => {
    const { setScratchpad, getScratchpad } = await import("../core/working_memory.js");
    setScratchpad("key1", "value1");
    assert.strictEqual(getScratchpad("key1"), "value1");
  });

  it("should return null for non-existent keys", async () => {
    const { getScratchpad } = await import("../core/working_memory.js");
    assert.strictEqual(getScratchpad("nonexistent"), null);
  });

  it("should get all scratchpad as object", async () => {
    const { setScratchpad, getAllScratchpad } = await import("../core/working_memory.js");
    setScratchpad("a", "1");
    setScratchpad("b", "2");
    const all = getAllScratchpad();
    assert.strictEqual(all.a, "1");
    assert.strictEqual(all.b, "2");
  });

  it("should clear scratchpad", async () => {
    const { setScratchpad, getAllScratchpad, clearScratchpad } = await import("../core/working_memory.js");
    setScratchpad("test", "value");
    clearScratchpad();
    const all = getAllScratchpad();
    assert.deepStrictEqual(all, {});
  });
});