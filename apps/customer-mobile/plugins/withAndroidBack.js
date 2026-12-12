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
    const classAnchor = src.match(/class\s+MainActivity\s*:\s*ReactActivity\(\)\s*\{/);
    if (!classAnchor) throw new Error("MainActivity class declaration not found");
    src = src.replace(
      classAnchor[0],
      classAnchor[0] + "\n  private var backCallback: OnBackPressedCallback? = null"
    );
    const anchor = ["super.onCreate(null)", "super.onCreate(savedInstanceState)"].find((item) =>
      src.includes(item)
    );
    if (!anchor) throw new Error("MainActivity onCreate anchor not found");
    src = src.replace(
      anchor,
      anchor + `
    val callback = object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        // Hand off to ReactActivity so JS BackHandler can decide.
        // Keep this callback disabled during the call so we do not recurse.
        isEnabled = false
        try {
          this@MainActivity.onBackPressed()
        } finally {
          if (!isFinishing && !isDestroyed) {
            isEnabled = true
          }
        }
      }
    }
    backCallback = callback
    onBackPressedDispatcher.addCallback(this, callback)`
    );
    // React Native's exitApp() / unhandled back calls invokeDefaultOnBackPressed().
    // Calling super.onBackPressed() here re-enters the dispatcher and can bounce into
    // JS again (Alert dismisses, app stays open). Finish the task instead.
    if (src.includes("super.invokeDefaultOnBackPressed()")) {
      src = src.replace(
        "super.invokeDefaultOnBackPressed()",
        `backCallback?.isEnabled = false
    backCallback?.remove()
    backCallback = null
    if (!isFinishing) {
      finishAndRemoveTask()
    }`
      );
    } else {
      const lastBrace = src.lastIndexOf("}");
      if (lastBrace < 0) throw new Error("MainActivity closing brace not found");
      src =
        src.slice(0, lastBrace) +
        `
  override fun invokeDefaultOnBackPressed() {
    backCallback?.isEnabled = false
    backCallback?.remove()
    backCallback = null
    if (!isFinishing) {
      finishAndRemoveTask()
    }
  }
` +
        src.slice(lastBrace);
    }
    config.modResults.contents = src;
    return config;
  });
}

module.exports = function withAndroidBack(config) {
  return withAndroidBackCallback(withPredictiveBackDisabled(config));
};
