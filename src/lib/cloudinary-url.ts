/** Cloudinary delivery URLs with responsive transformations (SRS 9.2). Safe on server and client. */

const CLOUDINARY_UPLOAD = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/;

export function cloudinaryUrl(src: string, width: number, quality?: number): string | null {
  const match = CLOUDINARY_UPLOAD.exec(src);
  if (!match) return null;
  const [, prefix, rest] = match;
  const transform = ["f_auto", `q_${quality ?? "auto"}`, `w_${width}`, "c_limit"].join(",");
  return `${prefix}${transform}/${rest}`;
}
