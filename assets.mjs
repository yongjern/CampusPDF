import { cpSync, mkdirSync } from "node:fs";
import { join, basename } from "node:path";
const out = join("public", "pdfjs");
mkdirSync(out, { recursive: true });
for (const name of [
  "cmaps",
  "standard_fonts",
  "wasm",
  join("build", "pdf.worker.min.mjs"),
  "LICENSE",
]) {
  cpSync(join("node_modules", "pdfjs-dist", name), join(out, basename(name)), {
    recursive: true,
  });
}
