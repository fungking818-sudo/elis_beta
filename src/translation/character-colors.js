// @ts-check

import { isCharacterColor } from './characters.js';

export const CHARACTER_MIN_CONTRAST = 4.5;
export const CHARACTER_NEAR_COLOR_DISTANCE = 0.08;

/** @param {string} color */
function linearRgb(color) {
  const hex = isCharacterColor(color);
  const rgb = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/iu.exec(color);
  if (!hex && !rgb) return undefined;
  const channels = hex ? [1, 3, 5].map((offset) => Number.parseInt(color.slice(offset, offset + 2), 16))
    : rgb.slice(1).map(Number);
  if (channels.some((channel) => channel > 255)) return undefined;
  return channels.map((channel) => {
    const value = channel / 255;
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  });
}

/** @param {number[]} linear */
function luminance([red, green, blue]) {
  return .2126 * red + .7152 * green + .0722 * blue;
}

/** @param {string} foreground @param {string} background */
export function characterContrast(foreground, background) {
  const first = linearRgb(foreground.trim());
  const second = linearRgb(background.trim());
  if (!first || !second) return undefined;
  const light = luminance(first);
  const dark = luminance(second);
  return (Math.max(light, dark) + .05) / (Math.min(light, dark) + .05);
}

/** @param {number[]} linear */
function oklab([red, green, blue]) {
  // Linear sRGB (D65) to Oklab. https://bottosson.github.io/posts/oklab/
  const l = Math.cbrt(.4122214708 * red + .5363325363 * green + .0514459929 * blue);
  const m = Math.cbrt(.2119034982 * red + .6806995451 * green + .1073969566 * blue);
  const s = Math.cbrt(.0883024619 * red + .2817188376 * green + .6299787005 * blue);
  return [
    .2104542553 * l + .7936177850 * m - .0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + .4505937099 * s,
    .0259040371 * l + .7827717662 * m - .8086757660 * s,
  ];
}

/**
 * @param {string} color
 * @param {Record<string, {color: string}>} registry
 * @param {{except?: string, background?: string}} [options]
 */
export function inspectCharacterColor(color, registry, { except, background } = {}) {
  const normalized = color.trim().toUpperCase();
  const duplicates = [];
  const nearby = [];
  if (!isCharacterColor(normalized)) return { valid: false, duplicates, nearby };
  const rgb = linearRgb(normalized);
  if (!rgb) return { valid: false, duplicates, nearby };
  const lab = oklab(rgb);
  for (const [name, profile] of Object.entries(registry)) {
    if (name === except || !isCharacterColor(profile.color)) continue;
    if (profile.color.toUpperCase() === normalized) {
      duplicates.push(name);
      continue;
    }
    const peer = linearRgb(profile.color);
    if (!peer) continue;
    const other = oklab(peer);
    if (Math.hypot(...lab.map((value, index) => value - other[index])) < CHARACTER_NEAR_COLOR_DISTANCE) nearby.push(name);
  }
  return {
    valid: true, duplicates, nearby, normalized,
    contrast: background ? characterContrast(normalized, background) : undefined,
  };
}
