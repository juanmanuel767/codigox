import { spawn } from "node:child_process";
import path from "node:path";

export class TerminalPanel {
  constructor(options = {}) {
    this.maxLines = options.maxLines || 500;
    this.cwd = options.cwd || process.cwd();
    this.shell = options.shell || process.env.SHELL || "/bin/bash";

    this.lines = ["{green-fg}Bienvenido a la terminal de CódigoX{/green-fg}", "{gray-fg}Ejecuta comandos, npm, git, etc.{/gray-fg}", ""];
    this.commands = [];
    this.historyIndex = -1;
    this.currentInput = "";
    this.currentDir = this.cwd;
    this.process = null;
    this.onUpdate = null;
    this.mode = "idle"; // "idle" | "running"

    this._startSession();
  }

  _startSession() {
    this._appendOutput(`{cyan-fg}${this.currentDir}{/cyan-fg}{green-fg}$ {/green-fg}`);
  }

  _appendOutput(text) {
    this.lines.push(text);
    if (this.lines.length > this.maxLines) {
      this.lines = this.lines.slice(-this.maxLines);
    }
  }

  execute(input) {
    const trimmed = input.trim();
    if (!trimmed) {
      this._appendOutput(`{cyan-fg}${this.currentDir}{/cyan-fg}{green-fg}$ {/green-fg}`);
      return;
    }

    this.commands.push(trimmed);
    this.historyIndex = this.commands.length;
    this._appendOutput(`{cyan-fg}${this.currentDir}{/cyan-fg}{green-fg}$ {/green-fg}${input}`);

    if (trimmed === "clear") {
      this.lines = [];
      this._startSession();
      if (this.onUpdate) this.onUpdate();
      return;
    }

    if (trimmed.startsWith("cd ")) {
      const target = trimmed.slice(3).trim();
      const newDir = path.resolve(this.currentDir, target);
      try {
        process.chdir(newDir);
        this.currentDir = process.cwd();
        this._appendOutput(`{cyan-fg}${this.currentDir}{/cyan-fg}{green-fg}$ {/green-fg}`);
      } catch (e) {
        this._appendOutput(`{red-fg}cd: ${e.message}{/red-fg}`);
        this._appendOutput(`{cyan-fg}${this.currentDir}{/cyan-fg}{green-fg}$ {/green-fg}`);
      }
      if (this.onUpdate) this.onUpdate();
      return;
    }

    this.mode = "running";
    const child = spawn(this.shell, ["-c", trimmed], {
      cwd: this.currentDir,
      env: { ...process.env, TERM: "xterm-256color" },
      stdio: ["pipe", "pipe", "pipe"]
    });

    let output = "";

    child.stdout.on("data", (data) => {
      const text = data.toString();
      output += text;
      const lines = text.split("\n");
      for (const line of lines) {
        if (line) this._appendOutput(`  ${line}`);
      }
      if (this.onUpdate) this.onUpdate();
    });

    child.stderr.on("data", (data) => {
      const text = data.toString();
      output += text;
      const lines = text.split("\n");
      for (const line of lines) {
        if (line) this._appendOutput(`  {red-fg}${line}{/red-fg}`);
      }
      if (this.onUpdate) this.onUpdate();
    });

    child.on("close", (code) => {
      this.mode = "idle";
      const status = code === 0 ? "{green-fg}✓{/green-fg}" : `{red-fg}✗ código ${code}{/red-fg}`;
      this._appendOutput(`{gray-fg}${status} (${(output.length / 1024).toFixed(1)}KB){/gray-fg}`);
      this._appendOutput(`{cyan-fg}${this.currentDir}{/cyan-fg}{green-fg}$ {/green-fg}`);
      if (this.onUpdate) this.onUpdate();
    });

    child.on("error", (err) => {
      this.mode = "idle";
      this._appendOutput(`{red-fg}Error: ${err.message}{/red-fg}`);
      this._appendOutput(`{cyan-fg}${this.currentDir}{/cyan-fg}{green-fg}$ {/green-fg}`);
      if (this.onUpdate) this.onUpdate();
    });

    this.process = child;
  }

  killProcess() {
    if (this.process && !this.process.killed) {
      this.process.kill("SIGTERM");
      this.mode = "idle";
      this._appendOutput(`{yellow-fg}^C{/yellow-fg}`);
      this._appendOutput(`{cyan-fg}${this.currentDir}{/cyan-fg}{green-fg}$ {/green-fg}`);
      if (this.onUpdate) this.onUpdate();
    }
  }

  navigateHistory(direction) {
    if (this.commands.length === 0) return "";
    if (direction === "up") {
      this.historyIndex = Math.max(0, this.historyIndex - 1);
    } else {
      this.historyIndex = Math.min(this.commands.length, this.historyIndex + 1);
    }
    if (this.historyIndex >= this.commands.length) return "";
    return this.commands[this.historyIndex];
  }

  render(maxVisible = 30) {
    const visible = this.lines.slice(-maxVisible);
    return visible.join("\n");
  }

  getStatusLine() {
    const mode = this.mode === "running" ? "{red-fg}● corriendo{/red-fg}" : "{green-fg}● listo{/green-fg}";
    return `${mode}  {gray-fg}${this.currentDir}{/gray-fg}`;
  }
}
