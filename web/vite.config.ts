/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { staticPages } from "./build/static-pages";

// GitHub Pages serves the site from /fashionsouls/. Override with BASE_PATH for other hosts.
const base = process.env.BASE_PATH ?? "/fashionsouls/";
// Absolute address for link previews (og:image needs one).
const siteUrl = process.env.SITE_URL ?? `http://www.hellomusa.com${base}`;

export default defineConfig({
  base,
  plugins: [react(), staticPages(siteUrl)],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test-setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
