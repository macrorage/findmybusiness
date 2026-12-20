/** Uploaded photos and logos: checked, resized and re-encoded, so no location data or odd files get through. */
import { randomBytes } from "node:crypto";
import sharp from "sharp";

export interface MediaFile {
  src: string;
  width: number;
  height: number;
  data: Buffer;
}

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export async function processImage(input: Buffer, kind: "photo" | "logo"): Promise<MediaFile> {
  if (input.length > MAX_UPLOAD_BYTES) throw new Error("The image is larger than 15 MB");
  const box = kind === "photo" ? { width: 1600, height: 1600 } : { width: 480, height: 176 };
  try {
    const image = sharp(input, { density: kind === "logo" ? 300 : 72 })
      .rotate() // apply the phone's orientation; metadata (GPS too) is dropped on output
      .resize({ ...box, fit: "inside", withoutEnlargement: true });
    const { data, info } = await (kind === "logo" ? image.webp({ lossless: true }) : image.webp({ quality: 78 })).toBuffer({ resolveWithObject: true });
    return { src: `${randomBytes(8).toString("hex")}.webp`, width: info.width, height: info.height, data };
  } catch {
    throw new Error("The file isn't an image we can read (use JPG, PNG or WebP)");
  }
}
