import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      // Shows in the build log (never the value) whether the API address reached this build.
      name: "masar-env-check",
      configResolved(config) {
        config.logger.info(`[masar] VITE_API_URL is ${config.env.VITE_API_URL ? "set" : "NOT set"} for this build`);
      },
    },
  ],
  // The two big files (map library, 3D model) are loaded only on the pages that use them.
  build: { chunkSizeWarningLimit: 1100 },
  server: { host: "127.0.0.1", port: 5173 },
});
