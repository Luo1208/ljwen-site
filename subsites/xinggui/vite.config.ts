import path from "path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "/xinggui/",
  plugins: [react(), tailwindcss(), {
    name: "orbit-entry-hints",
    apply: "build",
    transformIndexHtml(html, { bundle }) {
      if (!bundle) return html;
      // Include the static helpers a page imports, never the other lazy pages.
      function paths(name: string) {
        const page = Object.values(bundle!).find(
          item => item.type === "chunk" && item.name === name
        );
        if (!page || page.type !== "chunk") throw new Error(`Missing page chunk: ${name}`);
        return [page.fileName, ...page.imports]
          .filter(file => !file.startsWith("assets/index-"))
          .map(file => `/xinggui/${file}`).join(",");
      }
      return html.replace("<head>", `<head>
    <meta name="orbit-chunks" data-atlas="${paths("AtlasOrreryPage")}" data-signal="${paths("SignalLabPage")}">`);
    },
  }],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  server: {
    fs: {
      allow: [path.resolve(import.meta.dirname, "../..")],
    },
  },
  build: {
    target: "es2022",
    sourcemap: false,
  },
});
