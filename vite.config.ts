import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
export default defineConfig({
  optimizeDeps: { include: ["jsqr"] },
  server: { watch: { ignored: ["**/src-tauri/**"] } },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "temporary-local-preview",
      configureServer(server) {
        let child;
        const pending = [];
        server.httpServer?.on("close", () => child?.kill());
        server.middlewares.use("/preview", async (req, res) => {
          if (
            req.method !== "POST" ||
            req.headers.origin !== "http://" + req.headers.host ||
            !/^localhost:5173$|^127\.0\.0\.1:5173$/.test(req.headers.host)
          ) {
            res.writeHead(403);
            res.end();
            return;
          }
          if (!child) {
            child = spawn(
              "cargo",
              [
                "run",
                "--quiet",
                "--manifest-path",
                "src-tauri/Cargo.toml",
                "--",
                "--sandbox",
              ],
              { stdio: ["pipe", "pipe", "inherit"] },
            );
            createInterface({ input: child.stdout }).on("line", (line) =>
              pending.shift()?.end(line),
            );
            child.on("exit", () => {
              child = null;
              while (pending.length)
                pending.shift().end('{"error":"No se pudo iniciar Rust"}');
            });
          }
          let body = "";
          for await (const chunk of req.setEncoding("utf8")) body += chunk;
          pending.push(res);
          child.stdin.write(JSON.stringify(JSON.parse(body)) + "\n");
        });
      },
    },
  ],
});
