import { defineConfig, type Plugin } from "vite";
import { dataVersion } from "./tools/data_version.mjs";

/** Puts the script and styles inside index.html, so the page opens anywhere with only its data files beside it. */
const singlePage = (): Plugin => ({
  name: "single-page",
  enforce: "post",
  generateBundle: (_, bundle) => {
    const page = bundle["index.html"];
    if (page?.type !== "asset") return;
    let html = String(page.source);
    for (const [name, file] of Object.entries(bundle)) {
      const tag = file.type === "chunk"
        ? new RegExp(`<script[^>]*src="\\./${name}"[^>]*></script>`)
        : name.endsWith(".css") ? new RegExp(`<link[^>]*href="\\./${name}"[^>]*>`) : null;
      if (!tag?.test(html)) continue;
      // The script moves to the end of the page, after the elements it needs. "</script" inside code would end it early.
      if (file.type === "chunk") {
        const code = file.code.replaceAll("</script", "<\\/script");
        html = html.replace(tag, "").replace("</body>", () => `<script type="module">${code}</script>\n</body>`);
      } else {
        html = html.replace(tag, () => `<style>${String(file.source)}</style>`);
      }
      delete bundle[name];
    }
    page.source = html;
  },
});

// Relative paths, so the built folder works from any address.
export default defineConfig({ base: "./", plugins: [singlePage()], define: { __DATA_VERSION__: JSON.stringify(dataVersion()) }, build: { target: "es2022", chunkSizeWarningLimit: 900 } });
