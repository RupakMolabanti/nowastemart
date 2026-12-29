const fs = require("fs");
const path = require("path");

const permissionFile = path.join(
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
const file = [
  path.join(__dirname, "..", "node_modules", "expo-modules-core", permissionFile),
  path.join(__dirname, "..", "node_modules", "expo", "node_modules", "expo-modules-core", permissionFile),
].find((candidate) => fs.existsSync(candidate));

if (!file) {
  console.log("PermissionsService.kt not found, skipping API 36 patch");
  process.exit(0);
}

const source = fs.readFileSync(file, "utf8");
const replacements = [
  ["return requestedPermissions.contains(permission)", "return requestedPermissions?.contains(permission) == true"],
  ["return requestedPermissions!!.contains(permission)", "return requestedPermissions?.contains(permission) == true"],
];
const to = "return requestedPermissions?.contains(permission) == true";

if (source.includes(to)) {
  console.log("expo-modules-core already patched for API 36");
  process.exit(0);
}
const match = replacements.find(([from]) => source.includes(from));
if (!match) {
  console.log("PermissionsService.kt no longer needs the API 36 patch");
  process.exit(0);
}

fs.writeFileSync(file, source.replace(match[0], match[1]));
console.log("Patched expo-modules-core for API 36");