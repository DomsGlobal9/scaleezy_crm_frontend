import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import '../styles/shop-brand.css';

/**
 * Our logo and the shop's own, taking turns every 3 seconds (the owner, 28 Dec): at the top of the side menu, the same as in
 * Inventory. `children` is our logo.
 *
 * Only a real logo takes a turn. A shop with none, or one whose picture will not open, keeps ours standing still: its
 * initials and name in the logo's place were tried, and the owner took them for a fault (28 Dec). Ours is alone until the
 * picture has really loaded. A wide logo stands alone; a square or tall one would be tiny, so the shop's name goes beside
 * it. All the moving is CSS (shop-brand.css): the menu is not drawn again every 3 seconds.
 */
export default function ShopBrand({ children, className = '' }) {
  const { data: branding } = useQuery({ queryKey: ['shop', 'brand'], queryFn: async () => (await api.get('/shop/brand')).data, staleTime: 10 * 60_000, retry: 1, meta: { quiet: true } });
  const url = branding?.logoUrl || null;
  const name = String(branding?.name || '').trim();
  const [picture, setPicture] = useState(null); // { url, ratio } of the picture that has loaded

  useEffect(() => {
    if (!url) return undefined;
    let here = true;
    const img = new Image();
    // An SVG without a size of its own says 0: taken as square.
    img.onload = () => here && setPicture({ url, ratio: img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1 });
    img.src = url;
    return () => { here = false; };
  }, [url]);

  const ready = !!url && picture?.url === url;
  const wide = ready && picture.ratio >= 2;

  return (
    <span className={`shop-brand${ready ? ' turns' : ''} ${className}`} data-testid="shop-brand">
      <span className="shop-brand-ours">{children}</span>
      {ready && (
        <span className={`shop-brand-shop${wide ? ' wide' : ''}`}>
          <img src={url} alt={wide || !name ? name || 'Shop logo' : ''} />
          {!wide && name && <b>{name}</b>}
        </span>
      )}
    </span>
  );
}
