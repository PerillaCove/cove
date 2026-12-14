import react from "@vitejs/plugin-react-swc";
import autoprefixer from "autoprefixer";
import tailwindcss from "tailwindcss";
import { defineConfig } from "vitest/config";

export default defineConfig({
  root: "demo",
  publicDir: "../public",
  plugins: [react()],
  server: { port: 5174, strictPort: true },
  css: {
    postcss: {
      plugins: [
        tailwindcss({
          content: ["./demo/**/*.{html,tsx}", "./src/**/*.{ts,tsx}"],
          darkMode: "selector",
        }),
        autoprefixer(),
      ],
    },
  },
  build: { outDir: "../dist", emptyOutDir: true },
  test: {
    root: process.cwd(),
    projects: [
      { extends: true, test: { name: "node", include: ["src/**/*.test.ts"] } },
      {
        extends: true,
        test: {
          name: "dom",
          environment: "happy-dom",
          include: ["src/**/*.test.tsx"],
        },
      },
    ],
  },
});
