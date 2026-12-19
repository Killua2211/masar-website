import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The two big files (map library, 3D model) are loaded only on the pages that use them.
  build: { chunkSizeWarningLimit: 1100 },
  server: { host: "127.0.0.1", port: 5173 },
});
