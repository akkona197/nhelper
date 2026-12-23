// Cấu hình riêng cho test: không dùng vite.config.ts (có plugin Cloudflare và TanStack Start,
// không cần cho test logic thuần).
import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["src/**/*.test.ts"], environment: "node" },
});
