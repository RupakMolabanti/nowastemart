const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

const rnWeb = (...parts) =>
  path.resolve(__dirname, "node_modules/react-native-web", ...parts);
const rn = (...parts) => path.resolve(__dirname, "node_modules/react-native", ...parts);
const stub = (...parts) => path.resolve(__dirname, "web-stubs", ...parts);

const WEB_ALIASES = {
  "../../Utilities/Platform": rnWeb("dist/exports/Platform/index.js"),
  "../Utilities/Platform": rnWeb("dist/exports/Platform/index.js"),
  "./Platform": rnWeb("dist/exports/Platform/index.js"),
  "./PlatformColorValueTypes": rn("Libraries/StyleSheet/PlatformColorValueTypesIOS.js"),
  "../Components/AccessibilityInfo/legacySendAccessibilityEvent": stub("empty.js"),
  "../Components/TextInput/TextInputState": stub("empty.js"),
  "@stripe/stripe-react-native": stub("stripe-react-native.js"),
};

const defaultResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === "web") {
    if (WEB_ALIASES[moduleName]) {
      return { type: "sourceFile", filePath: WEB_ALIASES[moduleName] };
    }
    if (moduleName.endsWith("/Utilities/Platform")) {
      return { type: "sourceFile", filePath: WEB_ALIASES["../Utilities/Platform"] };
    }
  }

  if (typeof defaultResolveRequest === "function") {
    return defaultResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;