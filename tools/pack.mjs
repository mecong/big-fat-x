import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const EXT_DIR = path.join(ROOT_DIR, "extension");
const DIST_DIR = path.join(ROOT_DIR, "dist");

function zipDir(sourceDir, outZipPath) {
  if (fs.existsSync(outZipPath)) {
    fs.unlinkSync(outZipPath);
  }
  execFileSync("zip", ["-r", "-q", outZipPath, ".", "-x", "*.DS_Store", "*/.DS_Store"], {
    cwd: sourceDir,
    stdio: "inherit"
  });
}

function formatSize(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function main() {
  const manifestPath = path.join(EXT_DIR, "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const version = manifest.version || "0.0.0";

  fs.mkdirSync(DIST_DIR, { recursive: true });

  // 1. Chrome Web Store & Microsoft Edge Add-ons package
  const chromeZip = path.join(DIST_DIR, `big-fat-x-chrome-edge-v${version}.zip`);
  zipDir(EXT_DIR, chromeZip);

  // 2. Firefox Add-ons (AMO) package with gecko metadata
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "bfx-firefox-"));
  const firefoxZip = path.join(DIST_DIR, `big-fat-x-firefox-v${version}.zip`);

  try {
    fs.cpSync(EXT_DIR, tmpDir, { recursive: true });
    const ffManifestPath = path.join(tmpDir, "manifest.json");
    const ffManifest = JSON.parse(fs.readFileSync(ffManifestPath, "utf8"));
    ffManifest.browser_specific_settings = {
      gecko: {
        id: "big-fat-x@bigfatx.app",
        strict_min_version: "109.0",
        data_collection_permissions: {
          required: ["none"]
        }
      }
    };
    fs.writeFileSync(ffManifestPath, JSON.stringify(ffManifest, null, 2) + "\n");
    zipDir(tmpDir, firefoxZip);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log("Built store packages:");
  console.log(`- Chrome / Edge: ${chromeZip} (${formatSize(fs.statSync(chromeZip).size)})`);
  console.log(`- Firefox AMO:   ${firefoxZip} (${formatSize(fs.statSync(firefoxZip).size)})`);
}

main();
