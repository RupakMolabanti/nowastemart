const { withAndroidManifest, withMainActivity } = require("@expo/config-plugins");

function withPredictiveBackDisabled(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest ?? config.modResults;
    const application = manifest.application?.[0];
    if (!application?.$) {
      throw new Error("AndroidManifest is missing the application tag");
    }
    application.$["android:enableOnBackInvokedCallback"] = "false";
    for (const activity of application.activity ?? []) {
      if (activity.$) activity.$["android:enableOnBackInvokedCallback"] = "false";
    }
    return config;
  });
}

function withAndroidBackCallback(config) {
  return withMainActivity(config, (config) => {
    let src = config.modResults.contents;
    if (src.includes("OnBackPressedCallback")) return config;
    const importAnchor = src.includes("import android.os.Bundle")
      ? "import android.os.Bundle"
      : "import android.os.Build";
    if (!src.includes(importAnchor)) {
      throw new Error("MainActivity import anchor not found");
    }
    src = src.replace(
      importAnchor,
      importAnchor + "\nimport androidx.activity.OnBackPressedCallback"
    );
    const anchor = ["super.onCreate(null)", "super.onCreate(savedInstanceState)"].find((item) =>
      src.includes(item)
    );
    if (!anchor) throw new Error("MainActivity onCreate anchor not found");
    src = src.replace(
      anchor,
      anchor + `
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        isEnabled = false
        this@MainActivity.onBackPressed()
        isEnabled = true
      }
    })`
    );
    config.modResults.contents = src;
    return config;
  });
}

module.exports = function withAndroidBack(config) {
  return withAndroidBackCallback(withPredictiveBackDisabled(config));
};