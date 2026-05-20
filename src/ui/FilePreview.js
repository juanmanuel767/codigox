import fs from "node:fs";
import path from "node:path";
import { loadIndex } from "../core/indexer.js";

export class FilePreview {
  constructor() {
    this.file = null;
    this.content = "";
    this.lines = [];
    this.scrollOffset = 0;
    this.maxVisible = 30;
    this.syntax = "text";
  }

  open(filePath) {
    try {
      const fullPath = path.resolve(filePath);
      if (!fs.existsSync(fullPath)) return false;

      this.file = filePath;
      this.content = fs.readFileSync(fullPath, "utf-8");
      this.lines = this.content.split("\n");
      this.scrollOffset = 0;

      const ext = path.extname(filePath);
      this.syntax = ext.replace(".", "") || "text";

      return true;
    } catch (e) {
      return false;
    }
  }

  scrollUp() {
    if (this.scrollOffset > 0) this.scrollOffset--;
  }

  scrollDown() {
    if (this.scrollOffset < this.lines.length - this.maxVisible) this.scrollOffset++;
  }

  scrollTo(line) {
    this.scrollOffset = Math.max(0, Math.min(line - 1, this.lines.length - this.maxVisible));
  }

  render() {
    if (!this.file) {
      return "{bold}🔍 Vista previa{/bold}\n\n{gray-fg}Selecciona un archivo en el árbol{/gray-fg}";
    }

    const visible = this.lines.slice(this.scrollOffset, this.scrollOffset + this.maxVisible);
    const lineNumWidth = String(this.lines.length).length;

    let output = "";
    output += `{bold}📄 ${this.file}{/bold}  {gray-fg}(${this.lines.length} líneas){/gray-fg}\n`;
    output += `{gray-fg}${"─".repeat(50)}{/gray-fg}\n`;

    for (let i = 0; i < visible.length; i++) {
      const lineNum = this.scrollOffset + i + 1;
      const lineNumStr = String(lineNum).padStart(lineNumWidth);
      const line = visible[i];
      output += `{gray-fg}${lineNumStr}{/gray-fg} ${line}\n`;
    }

    if (this.lines.length > this.scrollOffset + this.maxVisible) {
      const remaining = this.lines.length - this.scrollOffset - this.maxVisible;
      output += `{gray-fg}... ${remaining} líneas más{/gray-fg}\n`;
    }

    output += `\n{gray-fg}e: editar  ↑↓: navegar  q: cerrar{/gray-fg}`;

    return output;
  }
}
