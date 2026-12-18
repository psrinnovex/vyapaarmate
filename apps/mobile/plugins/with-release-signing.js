const { withAppBuildGradle } = require("expo/config-plugins");

/**
 * Signs release builds with VyapaarMate's own key instead of the template's public test key, which
 * anyone can use to sign an app that installs over ours.
 *
 * The key never enters the repository: the build reads it from these settings, given when it runs
 *   VM_ANDROID_KEYSTORE           absolute path to the key file
 *   VM_ANDROID_KEYSTORE_PASSWORD  its password (the key and the file share one)
 *   VM_ANDROID_KEY_ALIAS          the key's name in the file
 * Without them a release build stays on the test key and says so; debug builds always use it.
 */

const MARK = 'System.getenv("VM_ANDROID_KEYSTORE")';

const RELEASE_CONFIG = `    signingConfigs {
        release {
            // VyapaarMate's own key (plugins/with-release-signing.js), given to the build, never stored here.
            if (${MARK}) {
                storeFile file(${MARK})
                storePassword System.getenv("VM_ANDROID_KEYSTORE_PASSWORD")
                keyAlias System.getenv("VM_ANDROID_KEY_ALIAS")
                keyPassword System.getenv("VM_ANDROID_KEYSTORE_PASSWORD")
            } else {
                println "VyapaarMate: no release key given, so this release build is signed with the test key"
            }
        }
`;

const RELEASE_TYPE = /(buildTypes \{[\s\S]*?\n        release \{[\s\S]*?)signingConfig signingConfigs\.debug\n/;

/** Adds the release key to android/app/build.gradle; running it again changes nothing. */
function addReleaseSigning(contents) {
  if (contents.includes(MARK)) return contents;
  if (!contents.includes("    signingConfigs {\n") || !RELEASE_TYPE.test(contents)) {
    throw new Error("VyapaarMate release signing: signingConfigs or the release build type was not found in build.gradle.");
  }
  return contents
    .replace("    signingConfigs {\n", RELEASE_CONFIG)
    .replace(RELEASE_TYPE, `$1signingConfig ${MARK} ? signingConfigs.release : signingConfigs.debug\n`);
}

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (next) => {
    if (next.modResults.language !== "groovy") throw new Error("VyapaarMate release signing expects a Groovy build.gradle.");
    next.modResults.contents = addReleaseSigning(next.modResults.contents);
    return next;
  });
};
module.exports.addReleaseSigning = addReleaseSigning;
