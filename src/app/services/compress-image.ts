/** The API stores pictures that fit in 800×800, so nothing larger is worth uploading. */
const MAX_SIDE = 800;
/** High, as the API compresses the picture again. */
const QUALITY = 0.9;

/**
 * Shrinks a photo to fit in 800×800 before it is uploaded, upright, as WebP (or JPEG
 * where the browser can't encode WebP). A 5 MB phone photo becomes about 100 KB.
 * Returns the original file when the browser can't decode it, or when that is smaller:
 * the API then checks and compresses it itself.
 */
export async function compressImage(file: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return file;
  }

  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return file;

    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    // A browser that can't encode WebP hands back a PNG instead.
    let blob = await toBlob(canvas, "image/webp");
    if (blob?.type !== "image/webp") {
      // JPEG has no transparency: put a white background behind the picture.
      context.globalCompositeOperation = "destination-over";
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      blob = await toBlob(canvas, "image/jpeg");
    }
    return blob && blob.size < file.size ? blob : file;
  } finally {
    bitmap.close();
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY));
}
