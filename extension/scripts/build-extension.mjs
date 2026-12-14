import { build } from "vite";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, "..");

async function runBuild() {
  // Pass 1: Build Popup + Options HTML/React pages + copy public/ (manifest.json + icons)
  await build({
    configFile: resolve(rootDir, "vite.config.ts"),
  });

  // Pass 2: Build Background Service Worker as a single self-contained ES module
  await build({
    configFile: false,
    envDir: resolve(rootDir, ".."),
    publicDir: false,
    build: {
      outDir: resolve(rootDir, "dist/background"),
      emptyOutDir: false,
      lib: {
        entry: resolve(rootDir, "src/background/service-worker.ts"),
        formats: ["es"],
        fileName: () => "service-worker.js",
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  // Pass 3: Build Content Script as a self-contained IIFE (required for MV3 classic content_scripts)
  await build({
    configFile: false,
    envDir: resolve(rootDir, ".."),
    publicDir: false,
    build: {
      outDir: resolve(rootDir, "dist/content"),
      emptyOutDir: false,
      lib: {
        entry: resolve(rootDir, "src/content/content.ts"),
        name: "AntiSpoilixContent",
        formats: ["iife"],
        fileName: () => "content.js",
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  console.log("Anti-Spoilix MV3 extension build completed cleanly.");
}

runBuild().catch((err) => {
  console.error(err);
  process.exit(1);
});
