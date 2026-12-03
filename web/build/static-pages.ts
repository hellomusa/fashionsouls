/**
 * Writes one HTML file per route (index.html, about.html, ds3.html, ...) from
 * the built index.html, each with its own title and description. GitHub Pages
 * serves them as they are, so old links, share links and link previews keep
 * working without server rewrites.
 */
import type { Plugin } from "vite";
import { STATIC_PAGES, metaFor } from "../src/app/meta";

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

function withMeta(html: string, title: string, description: string): string {
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${escape(title)}</title>`)
    .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*(")/g, `$1${escape(description)}$2`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${escape(title)}$2`);
}

export function staticPages(siteUrl: string): Plugin {
  return {
    name: "fashionsouls:static-pages",
    enforce: "post",
    transformIndexHtml: (html) => html.replaceAll("%SITE_URL%", siteUrl),
    generateBundle(_, bundle) {
      const index = bundle["index.html"];
      if (!index || index.type !== "asset") return;
      const template = String(index.source);
      for (const [file, route] of STATIC_PAGES) {
        const { title, description } = metaFor(route);
        const html = withMeta(template, title, description);
        if (file === "index.html") index.source = html;
        else this.emitFile({ type: "asset", fileName: file, source: html });
      }
    },
  };
}
