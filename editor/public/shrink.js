// 入れた画像を、リポジトリに置く形に縮める（ブラウザの中で）。手元のエディタでも、ネットに置いたエディタでも、ここを通る。
// 大きさと質は scripts/sync-diary.mjs（vault から写すスクリプト）と同じにしてある。あちらを変えたら、ここも変える。
const IMAGE_MAX = { width: 1600, height: 2400 };
const IMAGE_QUALITY = 0.88;

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const toBlob = (canvas, type) => new Promise((resolve) => canvas.toBlob(resolve, type, IMAGE_QUALITY));

// 写真の向き（EXIF）は、ブラウザが読むときに直す
function load(file) {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  return img
    .decode()
    .then(() => img)
    .finally(() => URL.revokeObjectURL(url));
}

// 画像は WebP に直す。GIF は動くものがあるので、中身をそのまま置く。{ blob, name } を返す。
// 名前は元の中身から作る。同じ画像をもう一度入れても、ファイルは増えない
export async function shrink(file) {
  const input = await file.arrayBuffer();
  const id = hex(await crypto.subtle.digest("SHA-1", input)).slice(0, 12);
  if (String.fromCharCode(...new Uint8Array(input.slice(0, 4))) === "GIF8") {
    return { blob: new Blob([input], { type: "image/gif" }), name: `${id}.gif` };
  }
  const img = await load(file).catch(() => null);
  if (!img?.naturalWidth || !img.naturalHeight) throw new Error("画像として読めなかった");
  // 幅 1600・高さ 2400 に収める。小さい画像は引き伸ばさない
  const scale = Math.min(1, IMAGE_MAX.width / img.naturalWidth, IMAGE_MAX.height / img.naturalHeight);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  let blob = await toBlob(canvas, "image/webp");
  if (blob?.type === "image/webp") return { blob, name: `${id}.webp` };
  // WebP を書き出せないブラウザ（iPhone の Safari など）では JPEG にする。透けているところは白で埋める
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  blob = await toBlob(canvas, "image/jpeg");
  if (blob?.type !== "image/jpeg") throw new Error("画像として読めなかった");
  return { blob, name: `${id}.jpg` };
}
