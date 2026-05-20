import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8"
};

const RELOAD_SCRIPT = `
<script>(function(){
  var es = new EventSource('/__reload');
  es.onmessage = function(e) {
    if (e.data === 'reload') location.reload();
  };
  es.onerror = function() { es.close(); };
})();</script>`;

export class PreviewServer {
  constructor(options = {}) {
    this.root = path.resolve(options.root || ".");
    this.host = options.host || "127.0.0.1";
    this.port = options.port || 0;
    this.indexFile = options.index || "index.html";

    this.server = null;
    this.sseClients = new Set();
    this.watcher = null;
    this.url = null;

    this.onStatusChange = null;
    this._started = false;
  }

  async start() {
    if (this._started) return;
    this._started = true;

    this.server = http.createServer((req, res) => {
      const url = new URL(req.url, `http://${this.host}:${this.port}`);

      if (url.pathname === "/__reload") {
        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
          "Access-Control-Allow-Origin": "*"
        });
        res.write("data: connected\n\n");
        this.sseClients.add(res);
        req.on("close", () => this.sseClients.delete(res));
        return;
      }

      this._serveFile(url.pathname, res);
    });

    await new Promise((resolve) => {
      this.server.listen(this.port, this.host, () => {
        this.port = this.server.address().port;
        this.url = `http://${this.host}:${this.port}`;

        this._startWatching();

        if (this.onStatusChange) {
          this.onStatusChange({ running: true, url: this.url, port: this.port });
        }
        resolve();
      });
    });

    return this.url;
  }

  stop() {
    for (const client of this.sseClients) {
      try { client.end(); } catch (e) {}
    }
    this.sseClients.clear();
    if (this.watcher) { try { this.watcher.close(); } catch (e) {} }
    if (this.server) { try { this.server.close(); } catch (e) {} }
    this._started = false;
    if (this.onStatusChange) {
      this.onStatusChange({ running: false, url: null, port: 0 });
    }
  }

  reload() {
    for (const client of this.sseClients) {
      try {
        client.write("data: reload\n\n");
      } catch (e) {
        this.sseClients.delete(client);
      }
    }
  }

  openBrowser() {
    const url = `${this.url}/${this.indexFile}`;
    try {
      const cmd = process.platform === "darwin" ? "open" :
                  process.platform === "win32" ? "start" : "xdg-open";
      execSync(`${cmd} "${url}"`, { timeout: 3000, stdio: "ignore" });
      return true;
    } catch (e) {
      return false;
    }
  }

  _serveFile(relPath, res) {
    if (relPath === "/") relPath = `/${this.indexFile}`;

    const filePath = path.join(this.root, relPath);
    const safe = filePath.startsWith(this.root) && !relPath.includes("..");

    if (!safe) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }

    fs.stat(filePath, (err, stat) => {
      if (err || !stat.isFile()) {
        if (relPath === `/${this.indexFile}`) {
          this._serveIndexHtml(res);
          return;
        }
        res.writeHead(404);
        res.end(`Not Found: ${relPath}`);
        return;
      }

      const ext = path.extname(filePath);
      const mime = MIME_TYPES[ext] || "application/octet-stream";
      const isHtml = ext === ".html";

      res.writeHead(200, {
        "Content-Type": mime,
        "Cache-Control": "no-cache",
        "Access-Control-Allow-Origin": "*"
      });

      if (isHtml) {
        const stream = fs.createReadStream(filePath);
        let content = "";
        stream.on("data", chunk => content += chunk);
        stream.on("end", () => {
          const injected = content.replace("</body>", `${RELOAD_SCRIPT}</body>`);
          res.end(injected);
        });
      } else {
        fs.createReadStream(filePath).pipe(res);
      }
    });
  }

  _serveIndexHtml(res) {
    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>CódigoX Preview</title>
<style>
body{font-family:sans-serif;max-width:800px;margin:40px auto;padding:0 20px;color:#333;line-height:1.6}
h1{color:#2563eb;border-bottom:2px solid #e5e7eb;padding-bottom:10px}
.file-list{list-style:none;padding:0}
.file-list li{padding:8px 12px;margin:4px 0;background:#f9fafb;border-radius:6px;border:1px solid #e5e7eb}
.file-list a{color:#2563eb;text-decoration:none}
.file-list a:hover{text-decoration:underline}
.info{color:#6b7280;font-size:14px}
</style></head><body>
<h1>CódigoX Preview</h1>
<p class="info">Servidor de previsualización en vivo</p>
<ul class="file-list" id="files"></ul>
<script>fetch('/__files').then(r=>r.json()).then(files=>{
  const ul=document.getElementById('files');
  files.forEach(f=>{const li=document.createElement('li');
  const a=document.createElement('a');a.href=f;a.textContent=f;
  li.appendChild(a);ul.appendChild(li)})
})</script>
${RELOAD_SCRIPT}</body></html>`;
    res.end(html);
  }

  _startWatching() {
    try {
      const watchedDirs = new Set();

      function walkWatch(dir) {
        if (dir.includes("node_modules") || dir.includes(".git")) return;
        if (!fs.existsSync(dir)) return;

        watchedDirs.add(dir);
        try {
          fs.watch(dir, (eventType, filename) => {
            if (!filename) return;
            const ext = path.extname(filename);
            if ([".html", ".css", ".js", ".jsx", ".ts", ".tsx", ".json"].includes(ext)) {
              this.reload();
            }
          });
        } catch (e) {}

        try {
          const entries = fs.readdirSync(dir, { withFileTypes: true });
          for (const entry of entries) {
            if (entry.isDirectory() && !entry.name.startsWith(".") && entry.name !== "node_modules") {
              walkWatch(path.join(dir, entry.name));
            }
          }
        } catch (e) {}
      }

      walkWatch(this.root);
    } catch (e) {
      // Fallback: periodic check
      this._pollInterval = setInterval(() => this.reload(), 3000);
    }
  }
}
