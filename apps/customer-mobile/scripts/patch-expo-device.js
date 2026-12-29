const fs = require("fs");
const path = require("path");

const file = path.join(__dirname, "..", "node_modules", "expo-device", "ios", "UIDevice.swift");
if (!fs.existsSync(file)) {
  console.log("expo-device UIDevice.swift not found, skipping patch");
  process.exit(0);
}

const source = fs.readFileSync(file, "utf8");
const from = `  var isSimulator: Bool {
    return TARGET_OS_SIMULATOR != 0
  }`;
const to = `  var isSimulator: Bool {
    #if targetEnvironment(simulator)
    return true
    #else
    return false
    #endif
  }`;

if (source.includes(to) || source.includes("#if targetEnvironment(simulator)")) {
  console.log("expo-device already handles the simulator check");
  process.exit(0);
}
if (!source.includes(from)) {
  console.error("expo-device UIDevice.swift did not match the expected simulator check");
  process.exit(1);
}

fs.writeFileSync(file, source.replace(from, to));
console.log("Patched expo-device for Xcode 26");
