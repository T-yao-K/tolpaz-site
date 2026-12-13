// 入れた画像を、リポジトリに置く形に縮める。設定は scripts/sync-diary.mjs（vault から写すスクリプト）と同じにしてある。
// あちらを変えたら、ここも変える。
import sharp from "sharp";

const IMAGE_MAX = { width: 1600, height: 2400 };
const IMAGE_QUALITY = 88;

// 画像は WebP に直す。GIF は動くものがあるので、中身をそのまま置く。{ bytes, ext } を返す
export async function shrink(input) {
  const meta = await sharp(input).metadata();
  if (meta.format === "gif") return { bytes: input, ext: "gif" };
  const bytes = await sharp(input)
    .rotate()
    .resize({ ...IMAGE_MAX, fit: "inside", withoutEnlargement: true })
    .webp({ quality: IMAGE_QUALITY })
    .toBuffer();
  return { bytes, ext: "webp" };
}
