const fs = require("fs");
const path = require("path");

const file = path.join(
  __dirname,
  "..",
  "node_modules",
  "expo-modules-core",
  "android",
  "src",
  "main",
  "java",
  "expo",
  "modules",
  "adapters",
  "react",
  "permissions",
  "PermissionsService.kt"
);

if (!fs.existsSync(file)) {
  console.log("PermissionsService.kt not found, skipping API 36 patch");
  process.exit(0);
}

const source = fs.readFileSync(file, "utf8");
const from = "return requestedPermissions.contains(permission)";
const to = "return requestedPermissions?.contains(permission) == true";

if (source.includes(to)) {
  console.log("expo-modules-core already patched for API 36");
  process.exit(0);
}
if (!source.includes(from)) {
  console.error("PermissionsService.kt did not match the expected permission check");
  process.exit(1);
}

fs.writeFileSync(file, source.replace(from, to));
console.log("Patched expo-modules-core for API 36");