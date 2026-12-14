import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

const config = [
  { ignores: [".next/**", "next-env.d.ts", "out/**", ".open-next/**", ".wrangler/**", "cloudflare-env.d.ts", "cloudflare/worker.ts"] },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
];

export default config;
