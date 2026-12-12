const fs = require("fs");
const path = require("path");

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === "node_modules" || ent.name === ".expo" || ent.name === "scripts") continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, out);
    else if (/\.(tsx|ts)$/.test(ent.name) && ent.name !== "theme.ts") out.push(p);
  }
  return out;
}

const root = path.join(__dirname, "..");
const files = walk(root);
let changed = 0;

for (const file of files) {
  let src = fs.readFileSync(file, "utf8");
  if (!/fontWeight\s*:/.test(src)) continue;
  const before = src;

  src = src.replace(/fontWeight:\s*"(?:800|900|bold)"/g, "fontFamily: fonts.bold");
  src = src.replace(/fontWeight:\s*"700"/g, "fontFamily: fonts.bold");
  src = src.replace(/fontWeight:\s*"600"/g, "fontFamily: fonts.semibold");
  src = src.replace(/fontWeight:\s*"500"/g, "fontFamily: fonts.medium");
  src = src.replace(/fontWeight:\s*"(?:400|normal)"/g, "fontFamily: fonts.regular");
  src = src.replace(/fontWeight:\s*"semibold"/gi, "fontFamily: fonts.semibold");

  if (src === before) continue;

  const needsFontsImport = /fonts\.(bold|semibold|medium|regular)/.test(src);
  const hasFontsNamedImport = /import\s*\{[^}]*\bfonts\b[^}]*\}\s*from\s*["'][^"']*theme["']/.test(src);

  if (needsFontsImport && !hasFontsNamedImport) {
    if (/import\s*\{[^}]+\}\s*from\s*["'][^"']*theme["']/.test(src)) {
      src = src.replace(/import\s*\{([^}]+)\}\s*from\s*(["'][^"']*theme["'])/, (m, names, q) => {
        if (/\bfonts\b/.test(names)) return m;
        return "import {" + names.replace(/\s+$/, "") + ", fonts } from " + q;
      });
    } else {
      const rel = path.relative(path.dirname(file), path.join(root, "theme")).replace(/\\/g, "/");
      const imp = rel.startsWith(".") ? rel : "./" + rel;
      src = src.replace(/^(import .+;\r?\n)/m, (m) => m + 'import { fonts } from "' + imp + '";\n');
    }
  }

  fs.writeFileSync(file, src);
  changed += 1;
  console.log("updated", path.relative(root, file));
}

console.log("files changed", changed);