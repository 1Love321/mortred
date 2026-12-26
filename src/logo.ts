import { luminance } from './duotone';

/** What a game's logo looks like, looked at once for each picture. */
export interface Seen { /** Where it isn't blank, for CSS. */ ink?: string; /** Hard to see on the dark side of the backdrop. */ dark: boolean }
const all = new Map<string, Seen>();
export const seenOf = (url: string): Seen | undefined => all.get(url);

/** The backdrop where the logo is, at its lightest with ordinary art, measured in the four layouts. */
const BEHIND = 0.0045;
const CONTRAST = 3;
/** Of 30 well-known logos the two that can't be seen have 99 % and more, and all others 57 % and less: many have dark edges around bright letters. */
const MOSTLY = 2 / 3;

/** Whether most of a picture, as RGBA bytes, has too little contrast with what's behind it. Soft edges and shadows don't count. */
export function mostlyDark(px: ArrayLike<number>): boolean {
  let [dark, count] = [0, 0];
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    count++;
    if (luminance([px[i] / 255, px[i + 1] / 255, px[i + 2] / 255]) + 0.05 < CONTRAST * (BEHIND + 0.05)) dark++;
  }
  return dark > count * MOSTLY;
}

/** True when it's new and changes how the logo is shown. */
export function lookAt(img: HTMLImageElement): boolean {
  const url = img.getAttribute('src')!;
  if (all.has(url)) return false;
  const seen: Seen = { dark: false };
  try {
    const w = Math.min(200, img.naturalWidth);
    const h = Math.max(1, Math.round((w * img.naturalHeight) / img.naturalWidth));
    const canvas = Object.assign(img.ownerDocument.createElement('canvas'), { width: w, height: h });
    const c = canvas.getContext('2d', { willReadFrequently: true })!;
    c.drawImage(img, 0, 0, w, h);
    const { data } = c.getImageData(0, 0, w, h);
    let [left, top, right, bottom] = [w, h, -1, -1];
    for (let i = 3, n = 0; i < data.length; i += 4, n++) {
      if (data[i] < 40) continue;
      const [x, y] = [n % w, Math.floor(n / w)];
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    if (right >= 0) seen.ink = `inset(${[top / h, 1 - (right + 1) / w, 1 - (bottom + 1) / h, left / w].map((v) => `${(v * 100).toFixed(1)}%`).join(' ')})`;
    seen.dark = mostlyDark(data);
  } catch { /* from another site, so it can't be read: shown whole, as it is */ }
  if (all.size > 2000) all.clear();
  all.set(url, seen);
  return !!seen.ink || seen.dark;
}
