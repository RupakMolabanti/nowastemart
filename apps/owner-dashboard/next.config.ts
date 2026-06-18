import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@imgly/background-removal", "onnxruntime-web"],
  outputFileTracingExcludes: {
    "*": [
      "node_modules/@imgly/**",
      "node_modules/onnxruntime-web/**",
      "node_modules/onnxruntime-common/**",
      "**/ort*.mjs",
      "**/ort-wasm/**",
    ],
  },
};

export default nextConfig;
