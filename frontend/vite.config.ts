import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // En GitHub Pages el sitio vive en /<repo>/; el workflow pasa BASE_PATH.
  base: process.env.BASE_PATH ?? "/",
  plugins: [react()],
  define: { global: "globalThis" },
});
