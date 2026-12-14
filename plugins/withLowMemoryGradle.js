// plugins/withLowMemoryGradle.js
const { withGradleProperties } = require("@expo/config-plugins");

/**
 * The release build compiles a lot of native C++ (Skia, Nitro modules). With
 * Gradle's parallel mode on, the EAS worker ran out of memory and the Gradle
 * daemon was killed. Build serially with two workers and a bounded heap, and
 * compile Kotlin inside the Gradle process instead of a separate Kotlin daemon
 * that keeps its own multi-GB heap alive while the C++ links. (EAS also passes
 * GRADLE_OPTS, which wins over gradle.properties; eas.json sets it to match.)
 */
const PROPS = {
  "org.gradle.parallel": "false",
  "org.gradle.workers.max": "2",
  "org.gradle.jvmargs": "-Xmx4g -XX:MaxMetaspaceSize=1g -Dfile.encoding=UTF-8",
  "kotlin.compiler.execution.strategy": "in-process",
};

module.exports = function withLowMemoryGradle(config) {
  return withGradleProperties(config, (mod) => {
    for (const [key, value] of Object.entries(PROPS)) {
      const existing = mod.modResults.find((p) => p.type === "property" && p.key === key);
      if (existing) existing.value = value;
      else mod.modResults.push({ type: "property", key, value });
    }
    return mod;
  });
};
