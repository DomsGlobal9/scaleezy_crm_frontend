/** A piece's photo as a background, whatever is in its address. */
export const photoStyle = (url) => (url ? { backgroundImage: `url("${String(url).replace(/["\\\n]/g, encodeURIComponent)}")` } : undefined);
