/**
 * Light or dark. CRM opens in light, as Inventory does (the owner, 24 Dec); dark is for whoever presses the button.
 * Only a press is kept. The older key ('scale_easy_theme') was written on every visit whether or not anybody had
 * chosen, so it says nothing about what a person wants and is not read any more.
 * index.html does the same before the first paint: keep the key and the two bar colours the same there.
 */
const KEY = 'crm_theme';
const BAR = { light: '#fafafa', dark: '#000000' };

export const currentTheme = () => (document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');

/** Someone pressed the button: show it, colour the phone browser's own bar to match, and remember it. */
export function chooseTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[theme]);
  try { localStorage.setItem(KEY, theme); } catch { /* private window: it lasts until the page is closed */ }
}
