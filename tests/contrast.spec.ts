import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getContactColor } from '../src/app/core/utils/contact-utils';
import { Contact } from '../src/app/core/models/contact.model';

type Rgb = [number, number, number];

const TEXT_CONTRAST = 4.5;
const CONTROL_CONTRAST = 3;

const styles = readFileSync('src/styles/variables.scss', 'utf8');
const SURFACES = [
  'background',
  'side',
  'surface',
  'surface-hover',
  'surface-raised',
  'field',
  'tint',
];
const TEXT_COLORS = ['text', 'text-muted', 'accent', 'error', 'success'];
const FILLS = [
  'fill',
  'fill-hover',
  'error',
  'story',
  'technical',
  'priority-urgent',
  'priority-medium',
  'priority-low',
];

function hexToRgb(hex: string): Rgb {
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255) as Rgb;
}

function hslToRgb(hsl: string): Rgb {
  const [hue, saturation, lightness] = hsl.match(/[\d.]+/g)!.map(Number);
  const l = lightness / 100;
  const amplitude = (saturation / 100) * Math.min(l, 1 - l);
  return [0, 8, 4].map((offset) => {
    const k = (offset + hue / 30) % 12;
    return l - amplitude * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  }) as Rgb;
}

function token(name: string): Rgb {
  const value = styles.match(new RegExp(`--color-${name}: (#[0-9a-f]{6});`))?.[1];
  if (!value) throw new Error(`Missing color ${name}`);
  return hexToRgb(value);
}

function luminance(color: Rgb): number {
  const [r, g, b] = color.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

describe('color contrast', () => {
  it.each(SURFACES.flatMap((surface) => TEXT_COLORS.map((text) => [text, surface])))(
    'keeps %s readable on %s',
    (text, surface) => {
      expect(contrast(token(text), token(surface))).toBeGreaterThanOrEqual(TEXT_CONTRAST);
    },
  );

  it.each(FILLS)('keeps dark text readable on %s', (fill) => {
    expect(contrast(token('on-fill'), token(fill))).toBeGreaterThanOrEqual(TEXT_CONTRAST);
  });

  it('keeps errors readable on their own background', () => {
    expect(contrast(token('error'), token('error-tint'))).toBeGreaterThanOrEqual(TEXT_CONTRAST);
  });

  it.each(['background', 'surface', 'surface-raised', 'field'])(
    'keeps control borders visible on %s',
    (surface) => {
      expect(contrast(token('control-border'), token(surface))).toBeGreaterThanOrEqual(
        CONTROL_CONTRAST,
      );
    },
  );

  it('keeps initials readable on every avatar color', () => {
    const ratios = Array.from({ length: 360 }, (_, index) =>
      contrast(token('avatar-text'), hslToRgb(getContactColor({ color_index: index } as Contact))),
    );
    expect(Math.min(...ratios)).toBeGreaterThanOrEqual(TEXT_CONTRAST);
  });
});
