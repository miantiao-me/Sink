const fs = require("node:fs");
const path = require("node:path");
const { withXcodeProject, withFinalizedMod } = require("expo/config-plugins");

const SHARE_PRIVACY_MANIFEST = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
  <dict>
    <key>NSPrivacyAccessedAPITypes</key>
    <array>
      <dict>
        <key>NSPrivacyAccessedAPIType</key>
        <string>NSPrivacyAccessedAPICategoryUserDefaults</string>
        <key>NSPrivacyAccessedAPITypeReasons</key>
        <array>
          <string>CA92.1</string>
          <string>1C8F.1</string>
        </array>
      </dict>
      <dict>
        <key>NSPrivacyAccessedAPIType</key>
        <string>NSPrivacyAccessedAPICategoryFileTimestamp</string>
        <key>NSPrivacyAccessedAPITypeReasons</key>
        <array>
          <string>C617.1</string>
        </array>
      </dict>
    </array>
    <key>NSPrivacyCollectedDataTypes</key>
    <array/>
    <key>NSPrivacyTracking</key>
    <false/>
  </dict>
</plist>
`;

function resolveShareIntentOptions(config) {
  const entry = (config.plugins || []).find(
    (plugin) => Array.isArray(plugin) && plugin[0] === "expo-share-intent"
  );
  return entry && typeof entry[1] === "object" && entry[1] ? entry[1] : {};
}

/**
 * Ensures the main app target and Share Extension target stay compliant for
 * App Store Connect:
 * 1. Lockstep MARKETING_VERSION, CURRENT_PROJECT_VERSION, and DEVELOPMENT_TEAM
 *    (prevents ITMS-90473/90474).
 * 2. Complete PrivacyInfo.xcprivacy declarations for both targets (1C8F.1 for
 *    App Group UserDefaults, C617.1 for FileTimestamp in ShareViewController).
 * 3. Separate PBXFileReference entries so Sink.app bundles Sink/PrivacyInfo.xcprivacy
 *    instead of colliding with SinkShare/PrivacyInfo.xcprivacy (prevents ITMS-91053).
 */
module.exports = function withSyncIosExtension(config) {
  const version = config.version || "1.0.0";
  const buildNumber = config.ios?.buildNumber || "1";
  const teamId = config.ios?.appleTeamId;
  const mainBundleId = config.ios?.bundleIdentifier || "cool.sink";
  const shareOptions = resolveShareIntentOptions(config);
  const shareBundleId =
    shareOptions.iosShareExtensionBundleIdentifier || `${mainBundleId}.share`;
  const shareTargetName =
    String(shareOptions.iosShareExtensionName || "SinkShare").replace(
      /\s+/g,
      ""
    ) || "SinkShare";

  config = withXcodeProject(config, (cfg) => {
    const project = cfg.modResults;
    const configs = project.pbxXCBuildConfigurationSection();
    for (const [key, item] of Object.entries(configs)) {
      if (key.endsWith("_comment") || !item?.buildSettings) continue;
      const settings = item.buildSettings;
      const bundleId = String(settings.PRODUCT_BUNDLE_IDENTIFIER || "").replace(
        /^"|"$/g,
        ""
      );
      if (bundleId === mainBundleId || bundleId === shareBundleId) {
        settings.MARKETING_VERSION = `"${version}"`;
        settings.CURRENT_PROJECT_VERSION = `"${buildNumber}"`;
        settings.CODE_SIGN_STYLE = "Automatic";
        if (teamId) {
          settings.DEVELOPMENT_TEAM = teamId;
        }
      }
    }

    if (teamId) {
      const shareTarget = project.pbxTargetByName(shareTargetName);
      if (shareTarget) {
        project.addTargetAttribute("DevelopmentTeam", teamId, shareTarget);
      }
    }

    return cfg;
  });

  config = withFinalizedMod(config, [
    "ios",
    async (cfg) => {
      const iosRoot = cfg.modRequest.platformProjectRoot;

      // 1. Ensure ShareExtension-Info.plist exposes version/build keys.
      const sharePlistPath = path.join(
        iosRoot,
        shareTargetName,
        "ShareExtension-Info.plist"
      );
      if (fs.existsSync(sharePlistPath)) {
        let plist = fs.readFileSync(sharePlistPath, "utf8");
        if (!plist.includes("CFBundleShortVersionString")) {
          plist = plist.replace(
            "<key>CFBundleInfoDictionaryVersion</key>",
            "<key>CFBundleShortVersionString</key>\n    <string>$(MARKETING_VERSION)</string>\n    <key>CFBundleVersion</key>\n    <string>$(CURRENT_PROJECT_VERSION)</string>\n    <key>CFBundleInfoDictionaryVersion</key>"
          );
          fs.writeFileSync(sharePlistPath, plist);
        }
      }

      // 2. Write complete PrivacyInfo.xcprivacy for Share Extension (App Group + FileTimestamp).
      const sharePrivacyPath = path.join(
        iosRoot,
        shareTargetName,
        "PrivacyInfo.xcprivacy"
      );
      if (fs.existsSync(path.dirname(sharePrivacyPath))) {
        fs.writeFileSync(sharePrivacyPath, SHARE_PRIVACY_MANIFEST);
      }

      // 3. Ensure main app PrivacyInfo.xcprivacy includes 1C8F.1 alongside CA92.1.
      const mainPrivacyPath = path.join(
        iosRoot,
        "Sink",
        "PrivacyInfo.xcprivacy"
      );
      if (fs.existsSync(mainPrivacyPath)) {
        let mainPrivacy = fs.readFileSync(mainPrivacyPath, "utf8");
        if (!mainPrivacy.includes("1C8F.1") && mainPrivacy.includes("CA92.1")) {
          mainPrivacy = mainPrivacy.replace(
            "<string>CA92.1</string>",
            "<string>CA92.1</string>\n\t\t\t\t<string>1C8F.1</string>"
          );
          fs.writeFileSync(mainPrivacyPath, mainPrivacy);
        }
      }

      // 4. Separate main app's PrivacyInfo.xcprivacy PBXFileReference from SinkShare's
      //    (expo-share-intent + xcode npm package collide by basename).
      const pbxPath = path.join(iosRoot, "Sink.xcodeproj", "project.pbxproj");
      if (fs.existsSync(pbxPath) && fs.existsSync(mainPrivacyPath)) {
        const xcode = require("xcode");
        const proj = xcode.project(pbxPath);
        proj.parseSync();

        const objects = proj.hash.project.objects;
        const fileRefs = objects.PBXFileReference || {};
        const buildFiles = objects.PBXBuildFile || {};
        const resourcesPhases = objects.PBXResourcesBuildPhase || {};
        const nativeTargets = objects.PBXNativeTarget || {};
        const groups = objects.PBXGroup || {};

        const findTargetByName = (targetName) =>
          Object.entries(nativeTargets).find(
            ([k, v]) =>
              !k.endsWith("_comment") &&
              v &&
              String(v.name || "").replace(/^"|"$/g, "") === targetName
          );

        const mainTargetEntry = findTargetByName("Sink");
        if (mainTargetEntry) {
          const [, mainTarget] = mainTargetEntry;
          const mainResPhaseRef = (mainTarget.buildPhases || []).find(
            (bp) => resourcesPhases[bp.value]
          );
          const mainResPhase = mainResPhaseRef
            ? resourcesPhases[mainResPhaseRef.value]
            : null;

          // Find or create a dedicated PBXFileReference pointing to Sink/PrivacyInfo.xcprivacy.
          let mainPrivacyFileRefKey = Object.entries(fileRefs).find(
            ([k, v]) =>
              !k.endsWith("_comment") &&
              v &&
              String(v.path || "").replace(/^"|"$/g, "") ===
                "Sink/PrivacyInfo.xcprivacy"
          )?.[0];

          if (!mainPrivacyFileRefKey) {
            mainPrivacyFileRefKey = proj.generateUuid();
            fileRefs[mainPrivacyFileRefKey] = {
              isa: "PBXFileReference",
              lastKnownFileType: "text.plist.xml",
              name: "PrivacyInfo.xcprivacy",
              path: '"Sink/PrivacyInfo.xcprivacy"',
              sourceTree: '"<group>"',
            };
            fileRefs[`${mainPrivacyFileRefKey}_comment`] =
              "PrivacyInfo.xcprivacy";

            // Attach the fileRef to the inner "Sink" PBXGroup (the one holding Info.plist).
            const sinkGroupEntry = Object.entries(groups).find(
              ([k, v]) =>
                !k.endsWith("_comment") &&
                v &&
                String(v.name || "").replace(/^"|"$/g, "") === "Sink" &&
                Array.isArray(v.children) &&
                v.children.some((c) => c.comment === "Info.plist")
            );
            if (sinkGroupEntry) {
              sinkGroupEntry[1].children = sinkGroupEntry[1].children || [];
              sinkGroupEntry[1].children.push({
                value: mainPrivacyFileRefKey,
                comment: "PrivacyInfo.xcprivacy",
              });
            }
          }

          if (mainResPhase && Array.isArray(mainResPhase.files)) {
            const existingBuildFileEntry = mainResPhase.files.find((f) => {
              const bf = buildFiles[f.value];
              const ref = bf ? fileRefs[bf.fileRef] : null;
              const name = String(ref?.name || ref?.path || "").replace(
                /^"|"$/g,
                ""
              );
              return name.endsWith("PrivacyInfo.xcprivacy");
            });

            if (existingBuildFileEntry) {
              const bf = buildFiles[existingBuildFileEntry.value];
              if (bf) {
                bf.fileRef = mainPrivacyFileRefKey;
                bf.fileRef_comment = "PrivacyInfo.xcprivacy";
              }
            } else {
              const newBfKey = proj.generateUuid();
              buildFiles[newBfKey] = {
                isa: "PBXBuildFile",
                fileRef: mainPrivacyFileRefKey,
                fileRef_comment: "PrivacyInfo.xcprivacy",
              };
              buildFiles[`${newBfKey}_comment`] =
                "PrivacyInfo.xcprivacy in Resources";
              mainResPhase.files.push({
                value: newBfKey,
                comment: "PrivacyInfo.xcprivacy in Resources",
              });
            }
          }

          fs.writeFileSync(pbxPath, proj.writeSync());
        }
      }

      return cfg;
    },
  ]);

  return config;
};
