import { PreviewServer } from "../core/preview_server.js";

export class DualPreview {
  constructor(options = {}) {
    this.server = new PreviewServer({ root: options.root || "." });
    this.onUpdate = null;

    this.status = { running: false, url: null, port: 0 };
    this.lastContent = { mobile: "", desktop: "" };
    this.mode = "browser"; // "browser" | "source"

    this.server.onStatusChange = (status) => {
      this.status = status;
      if (this.onUpdate) this.onUpdate();
    };

    this._started = false;
  }

  async start() {
    if (this._started) return;
    this._started = true;
    try {
      await this.server.start();
      return true;
    } catch (e) {
      this.status = { running: false, url: null, port: 0, error: e.message };
      return false;
    }
  }

  stop() {
    this.server.stop();
    this._started = false;
  }

  openBrowser() {
    return this.server.openBrowser();
  }

  toggleMode() {
    this.mode = this.mode === "browser" ? "source" : "browser";
    if (this.onUpdate) this.onUpdate();
  }

  render() {
    const s = this.status;
    let output = "";

    // Header
    if (s.running) {
      output += `{green-fg}●{/green-fg} Servidor activo: {underline}${s.url}{/underline}\n`;
      output += `{gray-fg}  Ctrl+B: abrir navegador · M: cambiar modo · PgUp/Dn: scroll{/gray-fg}\n\n`;
    } else {
      output += `{red-fg}○{/red-fg} Servidor detenido. Presiona {yellow-fg}P{/yellow-fg} para iniciar.\n\n`;
      return output;
    }

    if (s.error) {
      output += `{red-fg}Error: ${s.error}{/red-fg}\n\n`;
      return output;
    }

    // Dual view: Mobile | Desktop
    const panelW = 38;
    const sep = ` {gray-fg}│{/gray-fg} `;

    if (this.mode === "browser") {
      output += `{bold}{cyan-fg}📱 Móvil (375px){/cyan-fg}{/bold}${sep}{bold}{cyan-fg}🖥️ Desktop (1280px){/cyan-fg}{/bold}\n`;
      output += `{gray-fg}${"─".repeat(panelW)}${sep.replace(/\|/g, "─")}${"─".repeat(panelW)}{/gray-fg}\n`;

      const left = "   Preview en navegador web";
      const right = "   Abre la URL para ver el";
      output += `${left.padEnd(panelW)}${sep}${right.padEnd(panelW)}\n`;
      output += `${"".padEnd(panelW)}${sep}${"   resultado en tiempo real.".padEnd(panelW)}\n`;
      output += `\n`;
      output += `{green-fg}  Presiona Enter para abrir el navegador{/green-fg}\n`;
      output += `{gray-fg}  Los cambios se recargan automáticamente{/gray-fg}\n`;

    } else {
      output += `{bold}{cyan-fg}Código fuente del index.html{/cyan-fg}{/bold}\n`;
      output += `{gray-fg}${"─".repeat(80)}{/gray-fg}\n`;
      output += `{gray-fg}Vista previa en modo texto del HTML servido.{/gray-fg}\n\n`;
      output += `{yellow-fg}💡{/yellow-fg} {bold}Abré la URL en tu navegador para verlo en vivo.{/bold}\n`;
    }

    output += `\n{gray-fg}Hot reload: ${s.running ? "✓ activo" : "✗ inactivo"} · Archivos: .html, .css, .js, .jsx, .ts{/gray-fg}`;

    return output;
  }
}
