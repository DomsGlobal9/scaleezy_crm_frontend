/**
 * A photo made small enough to send, in the browser (the owner's rule 12, 9 Dec): big photos are shrunk, never
 * refused, unless absurd (over 80 MB). The server then makes it ready for WhatsApp as before.
 *   - over 4 MB, or longer than 3000 px on a side: redrawn at 2560 px on its longest side as a JPEG, turned upright
 *     first (a phone's sideways photo is stored the right way up)
 *   - an iPhone HEIC photo: always redrawn as a JPEG (the server cannot read HEIC); if this browser cannot open it
 *     either, that is said in words at once, with what to do
 * Returns a data: URL, or throws an Error whose message is for the person.
 */
export const MAX_PHOTO_BYTES = 80 * 1024 * 1024;
const SEND_AS_IS_BYTES = 4 * 1024 * 1024;
const LONGEST = 2560;

const isHeic = (file) => /image\/hei[cf]/i.test(file.type) || /\.(heic|heif)$/i.test(file.name ?? '');
const readAsDataUrl = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result));
  r.onerror = () => reject(new Error('The picture could not be read. Choose it again.'));
  r.readAsDataURL(blob);
});

async function decode(file) {
  if (typeof createImageBitmap !== 'function') return null;
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { return null; }
}

export async function shrinkPhoto(file) {
  const heic = isHeic(file);
  if (!heic && !/^image\//.test(file.type)) throw new Error('That is not a picture. Choose a photo (JPG or PNG).');
  if (file.size > MAX_PHOTO_BYTES) throw new Error('That file is over 80 MB, which is far bigger than any photo. Choose the photo itself, not a video or a document.');
  const bitmap = await decode(file);
  if (!bitmap) {
    if (heic) throw new Error('This is an iPhone HEIC photo, which this browser cannot open. Choose it on the iPhone itself (it turns it into a JPG), or save it as JPG first.');
    if (file.size <= SEND_AS_IS_BYTES) return readAsDataUrl(file);
    throw new Error('This picture could not be opened to make it smaller. Choose a JPG or PNG.');
  }
  const long = Math.max(bitmap.width, bitmap.height);
  if (!heic && file.size <= SEND_AS_IS_BYTES && long <= 3000) { bitmap.close?.(); return readAsDataUrl(file); }
  const scale = Math.min(1, LONGEST / long);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // a see-through PNG gets a white background, as it would on WhatsApp
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
  if (!blob) throw new Error('This picture could not be made smaller here. Choose a JPG or PNG.');
  return readAsDataUrl(blob);
}
