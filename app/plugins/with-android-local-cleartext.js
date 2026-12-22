const fs = require("node:fs");
const path = require("node:path");
const {
  withAndroidManifest,
  withDangerousMod,
  withGradleProperties,
} = require("expo/config-plugins");

const NETWORK_SECURITY_CONFIG_XML = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false" />
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="true">localhost</domain>
    <domain includeSubdomains="false">127.0.0.1</domain>
    <domain includeSubdomains="false">10.0.2.2</domain>
    <domain includeSubdomains="true">local</domain>
    <domain includeSubdomains="true">lan</domain>
  </domain-config>
</network-security-config>
`;

/**
 * Mirrors iOS NSAllowsLocalNetworking on Android: keeps cleartext HTTP disabled
 * globally while allowing self-hosted local/LAN Slite instances (e.g. localhost:5483),
 * and trims unused Fresco codecs / enables resource shrinking for Release builds.
 */
module.exports = function withAndroidLocalCleartext(config) {
  config = withDangerousMod(config, [
    "android",
    async (cfg) => {
      const xmlDir = path.join(
        cfg.modRequest.platformProjectRoot,
        "app",
        "src",
        "main",
        "res",
        "xml"
      );
      fs.mkdirSync(xmlDir, { recursive: true });
      fs.writeFileSync(
        path.join(xmlDir, "network_security_config.xml"),
        NETWORK_SECURITY_CONFIG_XML
      );
      return cfg;
    },
  ]);

  config = withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    if (app) {
      app.$["android:networkSecurityConfig"] = "@xml/network_security_config";
    }
    return cfg;
  });

  config = withGradleProperties(config, (cfg) => {
    const overrides = {
      "android.enableShrinkResourcesInReleaseBuilds": "true",
      "expo.gif.enabled": "false",
      "expo.webp.enabled": "false",
      "expo.webp.animated": "false",
    };
    for (const [key, value] of Object.entries(overrides)) {
      const existing = cfg.modResults.find(
        (item) => item.type === "property" && item.key === key
      );
      if (existing) {
        existing.value = value;
      } else {
        cfg.modResults.push({ type: "property", key, value });
      }
    }
    return cfg;
  });

  return config;
};
