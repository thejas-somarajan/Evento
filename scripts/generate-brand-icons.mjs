import sharp from "sharp";
import { fileURLToPath } from "node:url";

// The transparent logo is the source of truth; icon resizing never redraws it.
const asset = (name) =>
  fileURLToPath(new URL(`../public/${name}`, import.meta.url));
const source = asset("golden-leaf-logo.png");
for (const [filename, size, inset, background] of [
  ["golden-leaf-192.png", 192, 16, "#ffffff"],
  ["golden-leaf-512.png", 512, 44, "#ffffff"],
  ["golden-leaf-apple.png", 180, 15, "#ffffff"],
  ["golden-leaf-favicon.png", 48, 0, { r: 0, g: 0, b: 0, alpha: 0 }],
]) {
  const mark = await sharp(source)
    .resize(size - 2 * inset)
    .png()
    .toBuffer();
  await sharp({
    create: { width: size, height: size, channels: 4, background },
  })
    .composite([{ input: mark, gravity: "centre" }])
    .png({ compressionLevel: 9 })
    .toFile(asset(filename));
}
