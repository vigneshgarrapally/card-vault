// Dev builds install beside the real app as "Tijori Dev" (own package, own vault), so trying
// a feature never touches real data. Release builds are signed with the owner's key, read from
// ~/.gradle/gradle.properties (never the repo); without it the release build stops instead of
// signing with the template's debug key, which could not update the installed app anyway.
const { withAppBuildGradle, withDangerousMod } = require('expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

const DEV_SUFFIX = '.dev';

const RELEASE_SIGNING = `signingConfigs {
        release {
            if (findProperty('CARDVAULT_STORE_FILE')) {
                storeFile file(findProperty('CARDVAULT_STORE_FILE'))
                storePassword findProperty('CARDVAULT_STORE_PASSWORD')
                keyAlias findProperty('CARDVAULT_KEY_ALIAS')
                keyPassword findProperty('CARDVAULT_KEY_PASSWORD')
            }
        }`;

const MISSING_KEY_CHECK = `
gradle.taskGraph.whenReady { graph ->
    if (graph.allTasks.any { it.name == 'packageRelease' } && !findProperty('CARDVAULT_STORE_FILE')) {
        throw new GradleException('Release signing key not set: add CARDVAULT_STORE_FILE and the other CARDVAULT_* lines to ~/.gradle/gradle.properties (see README).')
    }
}
`;

/** Replace exactly one occurrence, or fail the prebuild: a silent miss would sign with the wrong key. */
function replaceOnce(src, find, repl) {
  const at = src.indexOf(find);
  if (at === -1 || src.indexOf(find, at + 1) !== -1)
    throw new Error(`android-variants: expected one "${find.split('\n')[0]}" in app/build.gradle`);
  return src.slice(0, at) + repl + src.slice(at + find.length);
}

function editGradle(src) {
  let out = replaceOnce(src, 'signingConfigs {', RELEASE_SIGNING);
  out = replaceOnce(
    out,
    `        debug {
            signingConfig signingConfigs.debug
        }`,
    `        debug {
            signingConfig signingConfigs.debug
            applicationIdSuffix '${DEV_SUFFIX}'
        }`,
  );
  out = replaceOnce(
    out,
    `            // see https://reactnative.dev/docs/signed-apk-android.
            signingConfig signingConfigs.debug`,
    `            signingConfig signingConfigs.release`,
  );
  return out + MISSING_KEY_CHECK;
}

const DEV_STRINGS = `<resources>
  <string name="app_name">Tijori Dev</string>
</resources>
`;

module.exports = (config) => {
  config = withAppBuildGradle(config, (cfg) => {
    cfg.modResults.contents = editGradle(cfg.modResults.contents);
    return cfg;
  });
  return withDangerousMod(config, [
    'android',
    (cfg) => {
      const dir = path.join(cfg.modRequest.platformProjectRoot, 'app/src/debug/res/values');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'strings.xml'), DEV_STRINGS);
      return cfg;
    },
  ]);
};
