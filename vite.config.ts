import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./", // works from any folder or host
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1500 },
});
