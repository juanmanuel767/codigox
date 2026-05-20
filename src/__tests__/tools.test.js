import { describe, it } from "node:test";
import assert from "node:assert";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe("tools.js", () => {
  const projectRoot = process.cwd();

  it("should list directory contents safely", async () => {
    const { tools } = await import("../core/tools.js");
    const result = tools.listDirectory("src");
    assert.ok(result.includes("commands/"));
    assert.ok(!result.includes("node_modules"));
  });

  it("should reject unsafe paths outside project", async () => {
    const { tools } = await import("../core/tools.js");
    const result = tools.listDirectory("/tmp");
    assert.ok(result.includes("Error"));
  });

  it("should read file safely", async () => {
    const { tools } = await import("../core/tools.js");
    const result = tools.readFile("package.json");
    assert.ok(result.length > 0);
    assert.ok(result.includes("name"));
  });

  it("should reject reading unsafe paths", async () => {
    const { tools } = await import("../core/tools.js");
    const result = tools.readFile("/etc/passwd");
    assert.ok(result.includes("Error"));
  });

  it("should write and read file within project", async () => {
    const { tools } = await import("../core/tools.js");
    const testPath = "test-temp-file.txt";
    const content = "test content";
    const writeResult = tools.writeFile(testPath, content);
    assert.ok(writeResult.includes("exitosamente"));

    const readResult = tools.readFile(testPath);
    assert.strictEqual(readResult, content);

    fs.unlinkSync(testPath);
  });

  it("should patch file correctly", async () => {
    const { tools } = await import("../core/tools.js");
    const testPath = "test-patch-file.txt";
    fs.writeFileSync(testPath, "hello world");

    const result = tools.patchFile(testPath, "world", "codigox");

    const newContent = fs.readFileSync(testPath, "utf-8");
    assert.strictEqual(newContent, "hello codigox");

    fs.unlinkSync(testPath);
  });

  it("should handle failed patch gracefully", async () => {
    const { tools } = await import("../core/tools.js");
    const testPath = "test-patch-fail.txt";
    fs.writeFileSync(testPath, "original");

    const result = tools.patchFile(testPath, "nonexistent", "new");
    assert.ok(result.includes("Error"));

    fs.unlinkSync(testPath);
  });
});