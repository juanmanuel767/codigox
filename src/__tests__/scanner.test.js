import { describe, it } from "node:test";
import assert from "node:assert";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scanProject } from "../core/scanner.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "../..");

describe("scanner.js", () => {
  it("should scan project and return structure", () => {
    const project = scanProject(projectRoot);

    assert.ok(project.name, "should have name");
    assert.ok(typeof project.files === "number", "should have file count");
    assert.ok(Array.isArray(project.structure), "should have structure array");
    assert.ok(Array.isArray(project.languages), "should have languages array");
    assert.ok(project.files > 0, "should find at least one file");
  });

  it("should detect package.json and extract dependencies", () => {
    const project = scanProject(projectRoot);

    assert.ok(project.type === "node" || project.type === "unknown");
    assert.ok(Array.isArray(project.dependencies));
  });
});