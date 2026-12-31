import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig({
  files: ["src/**/*.{ts,mts}", "tests/**/*.{ts,mts}"],
  extends: [js.configs.recommended, tseslint.configs.recommended],
});
