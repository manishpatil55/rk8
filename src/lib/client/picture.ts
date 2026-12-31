"use client";

/** small copy of a screenshot or cover, for shelves and save slots */
export async function shrink(blob: Blob, width = 480): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, width / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve) =>
    canvas.toBlob((b) => resolve(b ?? blob), "image/webp", 0.9),
  );
}

/** true for a frame that is one flat colour: a boot screen, not a picture */
export async function isBlank(blob: Blob): Promise<boolean> {
  const bitmap = await createImageBitmap(blob, { resizeWidth: 16, resizeHeight: 12 });
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 12;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(bitmap, 0, 0);
  bitmap.close();
  const { data } = g.getImageData(0, 0, 16, 12);
  for (let i = 4; i < data.length; i++)
    if (i % 4 !== 3 && Math.abs(data[i]! - data[i % 4]!) > 12) return false;
  return true;
}

export function download(blob: Blob, name: string): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
