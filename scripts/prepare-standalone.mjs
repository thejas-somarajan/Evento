import { cp, mkdir } from "node:fs/promises";

// Next traces the runtime; these browser assets must accompany server.js.
await mkdir(".next/standalone/.next", { recursive: true });
await cp("public", ".next/standalone/public", { recursive: true });
await cp(".next/static", ".next/standalone/.next/static", { recursive: true });
console.log(
  "Deployment bundle ready: .next/standalone (start with node server.js)",
);
