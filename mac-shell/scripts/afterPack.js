// Ad-hoc sign the app after electron-builder assembles it. macOS 13/14 on
// Apple Silicon refuses to launch an unsigned arm64 app, and ad-hoc signing is
// enough for a GitHub-distributed build that users open with right-click.
const { execFileSync } = require("child_process");
const path = require("path");

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== "darwin") return;
  // Universal builds pack each arch into a temporary directory first. Signing
  // those copies changes their CodeResources and makes the universal merge fail.
  // Wait for the merged app in dist/mac-universal.
  if (context.appOutDir.includes("-temp")) return;
  const appPath = path.join(
    context.appOutDir,
    `${context.packager.appInfo.productFilename}.app`,
  );
  console.log(`Ad-hoc signing ${appPath}`);
  execFileSync("codesign", ["--force", "--deep", "--sign", "-", appPath], {
    stdio: "inherit",
  });
  execFileSync("codesign", ["--verify", "--deep", "--strict", appPath], {
    stdio: "inherit",
  });
};
