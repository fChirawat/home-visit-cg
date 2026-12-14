// Owner request: pictures are made smaller in the browser before they are uploaded (keeps the free storage
// quota and mobile data low; a 3–5 MB phone photo becomes a few hundred KB).

/** Shrinks a picture to at most `max` px on its long side, as JPEG 85 %. Throws if the browser cannot read it. */
export async function shrinkImage(f: Blob, max: number): Promise<Blob> {
  const bmp = await createImageBitmap(f);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('encode'))), 'image/jpeg', 0.85));
}

/** Visit photo: shrunk to 2000 px JPEG (name keeps its base, ends in .jpg); the original if it cannot be read. */
export async function shrinkVisitPhoto(f: File): Promise<File> {
  if (!f.type.startsWith('image/')) return f;
  try {
    const b = await shrinkImage(f, 2000);
    if (b.size >= f.size) return f; // already small
    return new File([b], f.name.replace(/\.[^.]*$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return f;
  }
}
