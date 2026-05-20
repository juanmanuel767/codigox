import blessed from "blessed";
import fs from "node:fs";
import path from "node:path";
import { scanProject } from "../core/scanner.js";
import { getAllScratchpad } from "../core/working_memory.js";
import { loadIndex, scanProject as indexProject } from "../core/indexer.js";
import { APP_NAME, APP_VERSION, APP_TAGLINE } from "../core/config.js";
import { FileTree } from "./FileTree.js";
import { FilePreview } from "./FilePreview.js";
import { TerminalPanel } from "./TerminalPanel.js";
import { DualPreview } from "./DualPreview.js";

export class Dashboard {
  constructor(onInput) {
    this.onInput = onInput;
    this.screen = blessed.screen({
      smartCSR: true,
      title: APP_NAME
    });

    // ── File tree panel (left) ──
    this.fileTreeBox = blessed.box({
      parent: this.screen,
      top: 0,
      left: 0,
      width: "30%",
      height: "100%-3",
      label: " 📁 Proyecto ",
      border: "line",
      tags: true,
      scrollable: true,
      alwaysScroll: true,
      scrollbar: { ch: " ", inverse: true },
      style: { border: { fg: "cyan" } },
      keys: true,
      vi: true
    });

    // ── Chat panel (right, default) ──
    this.chatBox = blessed.box({
      parent: this.screen,
      top: 0,
      left: "30%",
      width: "70%",
      height: "100%-3",
      label: " 💬 Chat ",
      border: "line",
      scrollable: true,
      alwaysScroll: true,
      scrollbar: { ch: " ", inverse: true },
      tags: true,
      content: `{bold}🤖 ${APP_NAME} v${APP_VERSION}{/bold} — ${APP_TAGLINE}\nEscribe /help para comandos.`,
      style: { border: { fg: "blue" } }
    });

    // ── Preview panel (right, replaces chat when file selected) ──
    this.previewBox = blessed.box({
      parent: this.screen,
      top: 0,
      left: "30%",
      width: "70%",
      height: "100%-3",
      label: " 📄 Vista previa ",
      border: "line",
      scrollable: true,
      alwaysScroll: true,
      scrollbar: { ch: " ", inverse: true },
      tags: true,
      content: "",
      style: { border: { fg: "green" } },
      hidden: true
    });

    // ── Terminal panel (bottom, toggled with Ctrl+`) ──
    this.terminalBox = blessed.box({
      parent: this.screen,
      bottom: 3,
      left: 0,
      width: "100%",
      height: "40%",
      label: " 🖥️ Terminal ",
      border: "line",
      scrollable: true,
      alwaysScroll: true,
      scrollbar: { ch: " ", inverse: true },
      tags: true,
      content: "",
      style: { border: { fg: "yellow" } },
      hidden: true
    });

    this._terminalMode = false;
    this.terminalPanel = new TerminalPanel();
    this.terminalPanel.onUpdate = () => {
      this._renderTerminal();
    };

    // ── Dual Preview panel (toggled with Ctrl+P) ──
    this.previewPanel = new DualPreview();
    this.previewPanel.onUpdate = () => {
      this._renderPreviewPanel();
    };

    this.previewBox2 = blessed.box({
      parent: this.screen,
      top: 0,
      left: 0,
      width: "100%",
      height: "100%-3",
      label: " 👁️ Dual Preview ",
      border: "line",
      scrollable: true,
      alwaysScroll: true,
      scrollbar: { ch: " ", inverse: true },
      tags: true,
      content: "",
      style: { border: { fg: "magenta" } },
      hidden: true
    });

    this._previewMode = false;

    // ── Terminal status line (shown inside terminal) ──
    this.terminalStatus = blessed.box({
      parent: this.screen,
      bottom: 3,
      left: 0,
      width: "100%",
      height: 1,
      content: "",
      tags: true,
      style: { fg: "gray" },
      hidden: true
    });

    // ── Input ──
    this.inputBox = blessed.textbox({
      parent: this.screen,
      bottom: 0,
      left: 0,
      width: "100%",
      height: 3,
      label: " tú > ",
      border: "line",
      inputOnFocus: true,
      style: { border: { fg: "green" } }
    });

    this.screen.key(["escape", "C-c"], () => process.exit(0));
    this.screen.key(["C-t"], () => this._toggleTerminal());
    this.screen.key(["C-p"], () => this._togglePreview());
    this.screen.key(["pageup"], () => {
      if (!this.previewBox.hidden) { this.previewBox.scroll(-5); }
      else { this.chatBox.scroll(-5); }
      this.screen.render();
    });
    this.screen.key(["pagedown"], () => {
      if (!this.previewBox.hidden) { this.previewBox.scroll(5); }
      else { this.chatBox.scroll(5); }
      this.screen.render();
    });

    // ── File Tree state ──
    this.fileTree = new FileTree({
      root: ".",
      maxVisible: 40,
      onSelect: (entry) => this._openFilePreview(entry)
    });

    // ── File Preview state ──
    this.filePreview = new FilePreview();
    this._previewOpen = false;
    this._activeFocus = "input"; // "input" | "tree" | "preview"

    // ── Keybindings ──
    this._setupKeys();

    // ── Init ──
    this._renderTree();
    this.screen.render();
    this.inputBox.focus();
  }

  _setupKeys() {
    // Tab to switch focus
    this.screen.key(["tab"], () => {
      if (this._activeFocus === "input") {
        this._activeFocus = "tree";
        this.fileTreeBox.focus();
        this.inputBox.style.border = { fg: "gray" };
        this.fileTreeBox.style.border = { fg: "cyan" };
      } else if (this._activeFocus === "tree") {
        if (this._previewOpen) {
          this._activeFocus = "preview";
          this.previewBox.focus();
          this.fileTreeBox.style.border = { fg: "gray" };
          this.previewBox.style.border = { fg: "green" };
        } else {
          this._activeFocus = "input";
          this.inputBox.focus();
          this.fileTreeBox.style.border = { fg: "gray" };
          this.inputBox.style.border = { fg: "green" };
        }
      } else {
        this._activeFocus = "input";
        this.inputBox.focus();
        this.previewBox.style.border = { fg: "gray" };
        this.inputBox.style.border = { fg: "green" };
      }
      this.screen.render();
    });

    // File tree navigation (when tree has focus)
    this.fileTreeBox.key(["up"], () => {
      if (this._activeFocus !== "tree") return;
      this.fileTree.moveUp();
      this._renderTree();
    });

    this.fileTreeBox.key(["down"], () => {
      if (this._activeFocus !== "tree") return;
      this.fileTree.moveDown();
      this._renderTree();
    });

    this.fileTreeBox.key(["enter"], () => {
      if (this._activeFocus !== "tree") return;
      this.fileTree.select();
    });

    this.fileTreeBox.key(["left", "h"], () => {
      if (this._activeFocus !== "tree") return;
      const entry = this.fileTree.getSelected();
      if (entry && entry.isDir && !entry.collapsed) {
        this.fileTree.toggleCollapse();
        this._renderTree();
      }
    });

    this.fileTreeBox.key(["right", "l"], () => {
      if (this._activeFocus !== "tree") return;
      const entry = this.fileTree.getSelected();
      if (entry && entry.isDir && entry.collapsed) {
        this.fileTree.toggleCollapse();
        this._renderTree();
      } else if (entry && !entry.isDir) {
        this.fileTree.select();
      }
    });

    this.fileTreeBox.key(["/"], () => {
      if (this._activeFocus !== "tree") return;
      this._promptSearch();
    });

    this.fileTreeBox.key(["r"], () => {
      if (this._activeFocus !== "tree") return;
      this._renderTree();
    });

    this.fileTreeBox.key(["e"], () => {
      if (this._activeFocus !== "tree") return;
      const entry = this.fileTree.getSelected();
      if (entry && !entry.isDir) {
        this._editFile(entry);
      }
    });

    // Preview navigation
    this.previewBox.key(["up"], () => {
      if (this._activeFocus !== "preview") return;
      this.filePreview.scrollUp();
      this._renderPreview();
    });

    this.previewBox.key(["down"], () => {
      if (this._activeFocus !== "preview") return;
      this.filePreview.scrollDown();
      this._renderPreview();
    });

    this.previewBox.key(["q", "escape"], () => {
      if (this._activeFocus !== "preview") return;
      this._closePreview();
    });

    this.previewBox.key(["e"], () => {
      if (this._activeFocus !== "preview") return;
      if (this.filePreview.file) {
        this._editFile({ path: this.filePreview.file, name: this.filePreview.file.split("/").pop() });
      }
    });

    // Input
    this.inputBox.on("submit", (text) => {
      this.inputBox.clearValue();
      this.screen.render();
      const val = text.trim();
      if (!val) {
        this.inputBox.focus();
        return;
      }
      if (val === "/exit" || val === "/quit") {
        process.exit(0);
      }
      if (this._terminalMode) {
        this._executeTerminalCommand(val);
        return;
      }
      this.appendUserMessage(val);
      if (this.onInput) this.onInput(val);
    });

    // Terminal keybindings when focused
    this.terminalBox.key(["C-c"], () => {
      this.terminalPanel.killProcess();
      this._renderTerminal();
    });

    // Preview keybindings
    this.previewBox2.key(["enter"], () => {
      if (!this._previewMode) return;
      this.previewPanel.openBrowser();
    });

    this.previewBox2.key(["m"], () => {
      if (!this._previewMode) return;
      this.previewPanel.toggleMode();
      this._renderPreviewPanel();
    });

    this.previewBox2.key(["p"], () => {
      if (this._previewMode && !this.previewPanel.status.running) {
        this.previewPanel.start();
        this._renderPreviewPanel();
      }
    });

    this.previewBox2.key(["up"], () => {
      if (!this._previewMode) return;
      this.previewBox2.scroll(-1);
      this.screen.render();
    });

    this.previewBox2.key(["down"], () => {
      if (!this._previewMode) return;
      this.previewBox2.scroll(1);
      this.screen.render();
    });
  }

  _renderTree() {
    const content = this.fileTree.render();
    this.fileTreeBox.setContent(content);
    this.screen.render();
  }

  _renderPreview() {
    const content = this.filePreview.render();
    this.previewBox.setContent(content);
    this.screen.render();
  }

  _openFilePreview(entry) {
    loadIndex();
    const ok = this.filePreview.open(entry.path);
    if (ok) {
      this._previewOpen = true;
      this.chatBox.hide();
      this.previewBox.show();
      this.previewBox.setLabel(` 📄 ${entry.name} `);
      this._renderPreview();
      this._activeFocus = "preview";
      this.previewBox.focus();
      this.fileTreeBox.style.border = { fg: "gray" };
      this.previewBox.style.border = { fg: "green" };
      this.inputBox.style.border = { fg: "gray" };
      this.screen.render();
    }
  }

  _closePreview() {
    this._previewOpen = false;
    this.previewBox.hide();
    this.chatBox.show();
    this._activeFocus = "input";
    this.inputBox.focus();
    this.previewBox.style.border = { fg: "gray" };
    this.chatBox.style.border = { fg: "blue" };
    this.screen.render();
  }

  _promptSearch() {
    const prevLabel = this.inputBox.label;
    this.inputBox.setLabel(" /buscar > ");
    this.inputBox.clearValue();
    this.inputBox.focus();
    this._activeFocus = "input";
    this.screen.render();

    const handler = (text) => {
      this.inputBox.removeListener("submit", handler);
      this.inputBox.setLabel(prevLabel);
      if (text) {
        this.fileTree.search(text);
      } else {
        this.fileTree.clearSearch();
      }
      this._renderTree();
      this._activeFocus = "tree";
      this.fileTreeBox.focus();
      this.screen.render();
    };
    this.inputBox.on("submit", handler);
  }

  _editFile(entry) {
    const content = this.filePreview.content;
    if (!content && entry.path) {
      try {
        const c = fs.readFileSync(path.resolve(entry.path), "utf-8");
        this.appendSystemMessage(`Editando ${entry.path}... Usa /edit o codigox edit en terminal.`);
      } catch (e) {
        this.appendSystemMessage(`Error leyendo ${entry.path}`);
      }
    } else {
      this.appendSystemMessage(`Editando ${entry.path}... Usa /edit o codigox edit en terminal.`);
    }
  }

  // ── Preview methods ──

  async _togglePreview() {
    this._previewMode = !this._previewMode;
    if (this._previewMode) {
      if (this._terminalMode) this._toggleTerminal();
      this.previewBox2.show();
      this.fileTreeBox.hide();
      this.chatBox.hide();
      this.previewBox.hide();

      if (!this.previewPanel.status.running) {
        this.previewBox2.setContent("{yellow-fg}Iniciando servidor de preview...{/yellow-fg}");
        this.screen.render();
        await this.previewPanel.start();
      }
      this._renderPreviewPanel();
    } else {
      this.previewBox2.hide();
      this.fileTreeBox.show();
      this.chatBox.show();
    }
    this.inputBox.focus();
    this.screen.render();
  }

  _renderPreviewPanel() {
    const content = this.previewPanel.render();
    this.previewBox2.setContent(content);
    this.screen.render();
  }

  // ── Terminal methods ──

  _toggleTerminal() {
    this._terminalMode = !this._terminalMode;
    if (this._terminalMode) {
      this.terminalBox.show();
      this.terminalStatus.show();
      // Shrink top panels
      this.fileTreeBox.height = "60%-3";
      this.chatBox.height = "60%-3";
      this.previewBox.height = "60%-3";
      this.inputBox.setLabel(" terminal > ");
      this.inputBox.clearValue();
      this._renderTerminal();
    } else {
      this.terminalBox.hide();
      this.terminalStatus.hide();
      // Restore top panels
      this.fileTreeBox.height = "100%-3";
      this.chatBox.height = "100%-3";
      this.previewBox.height = "100%-3";
      this.inputBox.setLabel(" tú > ");
      this._closePreview();
    }
    this.inputBox.focus();
    this.screen.render();
  }

  _executeTerminalCommand(cmd) {
    this.terminalPanel.execute(cmd);
    this._renderTerminal();
    this.inputBox.clearValue();
    this.screen.render();
  }

  _renderTerminal() {
    const content = this.terminalPanel.render(25);
    this.terminalBox.setContent(content);
    this.terminalBox.setScrollPerc(100);
    const status = this.terminalPanel.getStatusLine();
    this.terminalStatus.setContent(` ${status}`);
    this.screen.render();
  }

  // ── Public API (same as before) ──

  initSidebar() {
    this._renderTree();
  }

  updateScratchpad() {
    // Included in tree footer now
  }

  appendUserMessage(text) {
    if (this._previewOpen) this._closePreview();
    this.chatBox.setContent(this.chatBox.getContent() + `\n\n{cyan-fg}tú >{/cyan-fg} ${blessed.escape(text)}`);
    this.chatBox.setScrollPerc(100);
    this.screen.render();
  }

  startAssistantMessage(role = "🤖") {
    if (this._previewOpen) this._closePreview();
    this.chatBox.setContent(this.chatBox.getContent() + `\n\n{magenta-fg}${role} >{/magenta-fg} `);
    this.chatBox.setScrollPerc(100);
    this.screen.render();
  }

  appendAssistantChunk(text) {
    this.chatBox.setContent(this.chatBox.getContent() + blessed.escape(text));
    this.chatBox.setScrollPerc(100);
    this.screen.render();
  }

  finishAssistantMessage() {
    this.inputBox.focus();
    this.screen.render();
  }

  appendSystemMessage(text) {
    if (this._previewOpen) this._closePreview();
    this.chatBox.setContent(this.chatBox.getContent() + `\n\n{yellow-fg}[System] ${blessed.escape(text)}{/yellow-fg}`);
    this.chatBox.setScrollPerc(100);
    this.screen.render();
  }
}
