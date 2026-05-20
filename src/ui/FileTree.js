import fs from "node:fs";
import path from "node:path";
import { loadIndex, getIndexSummary } from "../core/indexer.js";

const ICONS = {
  ".js": "⬡",
  ".jsx": "⚛",
  ".ts": "𝚻",
  ".tsx": "⚛",
  ".json": "{}",
  ".html": "🌐",
  ".css": "#",
  ".md": "📝",
  ".png": "🖼",
  ".jpg": "🖼",
  ".svg": "🎨",
  default: "📄"
};

const DIR_ICON = "📁";
const DIR_OPEN = "📂";

export class FileTree {
  constructor(options = {}) {
    this.root = options.root || ".";
    this.onSelect = options.onSelect || (() => {});
    this.onError = options.onError || (() => {});

    this.tree = [];
    this.filtered = [];
    this.selectedIndex = 0;
    this.scrollOffset = 0;
    this.maxVisible = options.maxVisible || 30;
    this.searchQuery = "";
    this.collapsed = new Set();

    this._build();
  }

  _build() {
    this.tree = [];
    this._buildRecursive(path.resolve(this.root), "", 0);
    this._applyFilter();
  }

  _buildRecursive(absPath, relPath, depth) {
    try {
      const entries = fs.readdirSync(absPath, { withFileTypes: true });
      const dirs = entries.filter(e => e.isDirectory() && !e.name.startsWith(".") && e.name !== "node_modules");
      const files = entries.filter(e => e.isFile() && !e.name.startsWith("."));

      dirs.sort((a, b) => a.name.localeCompare(b.name));
      files.sort((a, b) => a.name.localeCompare(b.name));

      for (const entry of [...dirs, ...files]) {
        const fullPath = path.join(absPath, entry.name);
        const entryRelPath = relPath ? `${relPath}/${entry.name}` : entry.name;
        const isDir = entry.isDirectory();

        this.tree.push({
          name: entry.name,
          path: entryRelPath,
          fullPath,
          isDir,
          depth,
          collapsed: this.collapsed.has(entryRelPath),
          icon: isDir ? DIR_ICON : (ICONS[path.extname(entry.name)] || ICONS.default)
        });

        if (isDir && !this.collapsed.has(entryRelPath)) {
          this._buildRecursive(fullPath, entryRelPath, depth + 1);
        }
      }
    } catch (e) {}
  }

  _applyFilter() {
    if (!this.searchQuery) {
      this.filtered = [...this.tree];
      return;
    }
    const q = this.searchQuery.toLowerCase();
    this.filtered = this.tree.filter(e => e.name.toLowerCase().includes(q) || e.path.toLowerCase().includes(q));
  }

  refresh() {
    const prevPath = this.filtered[this.selectedIndex]?.path;
    this._build();
    if (prevPath) {
      const idx = this.filtered.findIndex(e => e.path === prevPath);
      if (idx >= 0) this.selectedIndex = idx;
    }
    this.selectedIndex = Math.min(this.selectedIndex, this.filtered.length - 1);
    if (this.selectedIndex < 0) this.selectedIndex = 0;
    return this.render();
  }

  search(query) {
    this.searchQuery = query;
    this._applyFilter();
    this.selectedIndex = 0;
    this.scrollOffset = 0;
  }

  clearSearch() {
    this.searchQuery = "";
    this._applyFilter();
  }

  moveUp() {
    if (this.selectedIndex > 0) {
      this.selectedIndex--;
      this._ensureVisible();
    }
  }

  moveDown() {
    if (this.selectedIndex < this.filtered.length - 1) {
      this.selectedIndex++;
      this._ensureVisible();
    }
  }

  _ensureVisible() {
    if (this.selectedIndex < this.scrollOffset) {
      this.scrollOffset = this.selectedIndex;
    } else if (this.selectedIndex >= this.scrollOffset + this.maxVisible) {
      this.scrollOffset = this.selectedIndex - this.maxVisible + 1;
    }
  }

  toggleCollapse() {
    const entry = this.filtered[this.selectedIndex];
    if (!entry || !entry.isDir) return;

    if (this.collapsed.has(entry.path)) {
      this.collapsed.delete(entry.path);
    } else {
      this.collapsed.add(entry.path);
    }
    this._build();
    this._applyFilter();
  }

  select() {
    const entry = this.filtered[this.selectedIndex];
    if (!entry) return;

    if (entry.isDir) {
      this.toggleCollapse();
    } else {
      this.onSelect(entry);
    }
  }

  getSelected() {
    return this.filtered[this.selectedIndex] || null;
  }

  render() {
    loadIndex();
    const summary = getIndexSummary();
    const visible = this.filtered.slice(this.scrollOffset, this.scrollOffset + this.maxVisible);

    let output = "";
    output += `{bold}📁 Proyecto{/bold}`;
    if (this.searchQuery) {
      output += ` {yellow-fg}/${this.searchQuery}/{/yellow-fg}`;
    }
    output += "\n";

    if (this.filtered.length === 0) {
      output += "{gray-fg}  (vacío){/gray-fg}\n";
      return output;
    }

    for (let i = 0; i < visible.length; i++) {
      const entry = visible[i];
      const isSelected = (i + this.scrollOffset) === this.selectedIndex;
      const prefix = "  ".repeat(entry.depth);
      const indent = isSelected ? "{blue-bg}{white-fg} " : " ";
      const suffix = isSelected ? " {/white-fg}{/blue-bg}" : " ";
      const collapseIcon = entry.isDir ? (entry.collapsed ? " [+]" : " [-]") : "";

      output += `${indent}${prefix}${entry.icon} ${entry.name}${collapseIcon}${suffix}\n`;
    }

    if (this.filtered.length > this.scrollOffset + this.maxVisible) {
      output += `{gray-fg}  ... ${this.filtered.length - this.scrollOffset - this.maxVisible} más{/gray-fg}\n`;
    }

    const entry = this.filtered[this.selectedIndex];
    if (entry && !entry.isDir) {
      output += `\n{gray-fg}${entry.path}{/gray-fg}`;
    }

    output += `\n{gray-fg}${summary.totalFiles} archivos · ${summary.totalFunctions} funciones{/gray-fg}`;

    return output;
  }
}
