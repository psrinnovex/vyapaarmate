const { withMainApplication } = require("expo/config-plugins");

/**
 * Records Android crashes for the team. React Native's own error handling only sees JavaScript;
 * a crash in Android code, the app freezing until Android closes it (ANR), or Android closing it
 * for memory while it was open, left no trace. This adds to MainApplication.onCreate:
 *
 * - a last-chance handler that writes the crash and its stack to files/vm-crash.txt before the app
 *   closes (a fatal JavaScript error before the first screen also ends here);
 * - on Android 11 and up, the reasons Android gives for each close since the last start, written to
 *   files/vm-exit.txt.
 *
 * The app sends both to System health on its next start and then removes them
 * (src/sync/report.ts, src/sync/crash-guard.ts). Nothing leaves the phone from here.
 */

const KOTLIN = `
// VyapaarMate crash capture (plugins/with-crash-capture.js): the app sends these files to the team
// on its next start (src/sync/report.ts).
private fun installVmCrashCapture(app: Application) {
  val dir = app.filesDir
  val previous = Thread.getDefaultUncaughtExceptionHandler()
  Thread.setDefaultUncaughtExceptionHandler { thread, error ->
    try {
      val saved = org.json.JSONObject()
        .put("kind", "java")
        .put("at", System.currentTimeMillis())
        .put("thread", thread.name)
        .put("trace", android.util.Log.getStackTraceString(error).take(8000))
      java.io.File(dir, "vm-crash.txt").writeText(saved.toString())
    } catch (_: Throwable) {
    }
    previous?.uncaughtException(thread, error)
  }
  if (android.os.Build.VERSION.SDK_INT >= 30) {
    Thread { noteVmExits(app) }.start()
  }
}

@androidx.annotation.RequiresApi(30)
private fun noteVmExits(app: Application) {
  try {
    val prefs = app.getSharedPreferences("vm-exit", android.content.Context.MODE_PRIVATE)
    // First start with this recorder: only remember where things stand.
    if (!prefs.contains("at")) {
      prefs.edit().putLong("at", System.currentTimeMillis()).apply()
      return
    }
    val last = prefs.getLong("at", 0L)
    val manager = app.getSystemService(android.app.ActivityManager::class.java) ?: return
    val fresh = manager.getHistoricalProcessExitReasons(null, 0, 5).filter { it.timestamp > last }
    if (fresh.isEmpty()) return
    prefs.edit().putLong("at", fresh.maxOf { it.timestamp }).apply()
    val dir = app.filesDir
    val javaSaved = java.io.File(dir, "vm-crash.txt").exists()
    val file = java.io.File(dir, "vm-exit.txt")
    val list = try { org.json.JSONArray(file.readText()) } catch (_: Throwable) { org.json.JSONArray() }
    for (exit in fresh) {
      val kind = when (exit.reason) {
        android.app.ApplicationExitInfo.REASON_ANR -> "anr"
        android.app.ApplicationExitInfo.REASON_CRASH_NATIVE -> "native"
        android.app.ApplicationExitInfo.REASON_CRASH -> if (javaSaved) null else "crash"
        android.app.ApplicationExitInfo.REASON_LOW_MEMORY ->
          if (exit.importance <= android.app.ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND) "memory" else null
        else -> null
      } ?: continue
      val trace = if (kind == "anr") {
        try { exit.traceInputStream?.bufferedReader()?.use { it.readText().take(3000) } ?: "" } catch (_: Throwable) { "" }
      } else ""
      list.put(org.json.JSONObject().put("kind", kind).put("at", exit.timestamp).put("description", exit.description ?: "").put("trace", trace))
    }
    if (list.length() == 0) return
    while (list.length() > 5) list.remove(0)
    val tmp = java.io.File(dir, "vm-exit.txt.tmp")
    tmp.writeText(list.toString())
    if (!tmp.renameTo(file)) tmp.delete()
  } catch (_: Throwable) {
  }
}
`;

const ANCHOR = "super.onCreate()";

/** Adds the recorder to MainApplication.kt; running it again changes nothing. */
function addCrashCapture(contents) {
  if (contents.includes("installVmCrashCapture(this)")) return contents;
  if (!contents.includes(ANCHOR)) throw new Error("VyapaarMate crash capture: MainApplication.onCreate was not found.");
  return `${contents.replace(ANCHOR, `${ANCHOR}\n    installVmCrashCapture(this)`).trimEnd()}\n${KOTLIN}`;
}

module.exports = function withCrashCapture(config) {
  return withMainApplication(config, (next) => {
    if (next.modResults.language !== "kt") throw new Error("VyapaarMate crash capture expects a Kotlin MainApplication.");
    next.modResults.contents = addCrashCapture(next.modResults.contents);
    return next;
  });
};
module.exports.addCrashCapture = addCrashCapture;
