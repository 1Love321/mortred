import { luminance } from './duotone';

/** What a game's logo looks like, looked at once for each picture. */
export interface Seen { /** Where it isn't blank, for CSS. */ ink?: string; /** A good part of it can't be seen on the dark side of the backdrop. */ dark: boolean }
const all = new Map<string, Seen>();
export const seenOf = (url: string): Seen | undefined => all.get(url);

/** The backdrop where the logo is, at its lightest with ordinary art, measured in the four layouts. */
const BEHIND = 0.0045;
const CONTRAST = 3;
/** How near something that can be seen must be to show the shape of a dark part, in pixels of a logo 200 wide. */
const NEAR = 3;
/** Of 127 well-known logos, those with letters that can't be seen have 43 % and more lost, and those that read well 31 % and less. */
const LOST = 0.37;
const WIDTH = 200;

/** The share of a picture, as RGBA bytes, that is lost: too dark for what's behind it, with nothing near that can be seen. A dark
 * edge around bright letters isn't lost, nor are dark letters with a light edge. */
export function lostShare(px: ArrayLike<number>, w: number): number {
  const count = px.length / 4;
  const least = CONTRAST * (BEHIND + 0.05) - 0.05;
  const light = new Float32Array(count);
  for (let n = 0, i = 0; n < count; n++, i += 4) light[n] = px[i + 3] ? luminance([px[i] / 255, px[i + 1] / 255, px[i + 2] / 255]) : 0;
  const sees = (n: number) => { const a = px[n * 4 + 3] / 255; return light[n] * a * a + BEHIND * (1 - a) >= least; };
  const h = Math.floor(count / w);
  const near = (x: number, y: number) => {
    for (let v = Math.max(0, y - NEAR); v <= Math.min(h - 1, y + NEAR); v++)
      for (let u = Math.max(0, x - NEAR); u <= Math.min(w - 1, x + NEAR); u++) if (sees(v * w + u)) return true;
    return false;
  };
  let [solid, lost] = [0, 0];
  for (let n = 0; n < count; n++) {
    if (px[n * 4 + 3] < 128) continue;
    solid++;
    if (light[n] < least && !near(n % w, Math.floor(n / w))) lost++;
  }
  return solid ? lost / solid : 0;
}

function read(img: HTMLImageElement): Seen & { share: number } {
  const w = Math.min(WIDTH, img.naturalWidth);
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
  const ink = right < 0 ? undefined : `inset(${[top / h, 1 - (right + 1) / w, 1 - (bottom + 1) / h, left / w].map((v) => `${(v * 100).toFixed(1)}%`).join(' ')})`;
  const share = lostShare(data, w);
  return { ink, share, dark: share > LOST };
}

/** The browser doesn't let us read a picture that came by way of another site; our own copy of it can be read. */
async function copyOf(img: HTMLImageElement): Promise<HTMLImageElement> {
  const answer = await fetch(img.currentSrc || img.src);
  if (!answer.ok) throw new Error(`answered ${answer.status}`);
  const url = URL.createObjectURL(await answer.blob());
  try {
    const copy = img.ownerDocument.createElement('img');
    copy.src = url;
    await copy.decode();
    return copy;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 10_000); }
}

let last = 'none yet';
/** For a bug report: the last logo that was looked at. */
export const logoReport = (): string => last;

/** True when it's new and changes how the logo is shown. */
export async function lookAt(img: HTMLImageElement): Promise<boolean> {
  const url = img.getAttribute('src')!;
  if (all.has(url)) return false;
  if (all.size > 2000) all.clear();
  all.set(url, { dark: false }); // looked at once, also when it's shown again meanwhile
  let how = 'read';
  let seen: ReturnType<typeof read>;
  try {
    try { seen = read(img); } catch { how = 'read from a copy'; seen = read(await copyOf(img)); }
  } catch (e) { last = `${img.alt}: can't be read, ${(e as Error)?.message ?? e}`; return false; } // shown whole, as it is
  all.set(url, seen);
  last = `${img.alt}: ${how}, ${Math.round(seen.share * 100)}% lost${seen.dark ? ', glow' : ''}`;
  return !!seen.ink || seen.dark;
}
