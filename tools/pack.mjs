import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import yazl from "yazl";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const EXT_DIR = path.join(ROOT_DIR, "extension");
const DIST_DIR = path.join(ROOT_DIR, "dist");

function collectFiles(dir, baseDir = dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.name === ".DS_Store") continue;
    const absPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFiles(absPath, baseDir));
    } else if (entry.isFile()) {
      const relPath = path.relative(baseDir, absPath).split(path.sep).join("/");
      files.push({ absPath, relPath });
    }
  }
  return files;
}

function zipDir(sourceDir, outZipPath) {
  if (fs.existsSync(outZipPath)) {
    fs.unlinkSync(outZipPath);
  }

  return new Promise((resolve, reject) => {
    const zipfile = new yazl.ZipFile();
    const outStream = fs.createWriteStream(outZipPath);

    outStream.on("close", resolve);
    outStream.on("error", reject);
    zipfile.outputStream.on("error", reject);
    zipfile.outputStream.pipe(outStream);

    const files = collectFiles(sourceDir);
    for (const file of files) {
      zipfile.addFile(file.absPath, file.relPath);
    }
    zipfile.end();
  });
}

function formatSize(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

async function main() {
  const manifestPath = path.join(EXT_DIR, "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const version = manifest.version || "0.0.0";

  fs.mkdirSync(DIST_DIR, { recursive: true });

  // 1. Chrome Web Store & Microsoft Edge Add-ons package
  const chromeZip = path.join(DIST_DIR, `big-fat-x-chrome-edge-v${version}.zip`);
  await zipDir(EXT_DIR, chromeZip);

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
    await zipDir(tmpDir, firefoxZip);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log("Built store packages:");
  console.log(`- Chrome / Edge: ${chromeZip} (${formatSize(fs.statSync(chromeZip).size)})`);
  console.log(`- Firefox AMO:   ${firefoxZip} (${formatSize(fs.statSync(firefoxZip).size)})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
