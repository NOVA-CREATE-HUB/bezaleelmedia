import type { Config } from "@react-router/dev/config";
import { vercelPreset } from "@vercel/react-router/vite";

export default {
  // Server-side render every page. Loaders call the Django API server to server.
  ssr: true,
  // Vercel sets VERCEL=1 during its builds. The preset splits the server build
  // into Vercel functions, so local builds (npm start, e2e) skip it and keep
  // build/server/index.js where react-router-serve expects it.
  presets: process.env.VERCEL ? [vercelPreset()] : [],
} satisfies Config;
