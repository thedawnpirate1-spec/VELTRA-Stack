import { Component } from '@angular/core';

const RANGE_COLORS = ['#676aba', '#474e94', '#2b3265', '#1a2149', '#111735'];

const STARS = Array.from({ length: 155 }, (_, i) => ({
  x: (i * 179.34) % 780,
  y: (i * i * 11.37) % 240,
  radius: i % 7 === 0 ? 1.25 : 0.55,
  opacity: 0.22 + (i % 5) * 0.14,
}));

/** Ridge line of one mountain range. Overlapping waves keep it irregular but always the same. */
function ridge(range: number): string {
  const points = Array.from({ length: 161 }, (_, step) => {
    const slope = step > 125 ? (step - 125) * 1.7 : 0;
    const height =
      148 +
      range * 24 +
      Math.cos(step / 16 + range * 1.1) * 24 +
      Math.cos(step / 7 + range) * 8 +
      Math.sin(step * 4) * 1.5 -
      slope;
    return `${step * 5},${height.toFixed(1)}`;
  });
  return `0,270 ${points.join(' ')} 800,270`;
}

/** Decorative night landscape behind the greeting and the login. Use it once per page. */
@Component({
  selector: 'app-moon-scene',
  template: `
    <svg viewBox="0 0 800 250" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="moon-sky" x2="0" y2="1">
          <stop stop-color="#141b44" />
          <stop offset=".7" stop-color="#9398fd" />
        </linearGradient>
        <radialGradient id="moon-glow">
          <stop stop-color="#b6e2ff" stop-opacity=".68" />
          <stop offset="1" stop-color="#859dff" stop-opacity="0" />
        </radialGradient>
        <filter id="moon-paper"><feTurbulence baseFrequency=".7" numOctaves="3" /></filter>
      </defs>
      <rect width="800" height="250" fill="url(#moon-sky)" />
      @for (star of stars; track $index) {
        <circle
          fill="white"
          [attr.cx]="star.x"
          [attr.cy]="star.y"
          [attr.r]="star.radius"
          [attr.opacity]="star.opacity"
        />
      }
      <circle cx="548" cy="108" r="130" fill="url(#moon-glow)" />
      <circle cx="548" cy="108" r="67" fill="#d7efff" />
      @for (range of ranges; track range.color) {
        <polygon [attr.points]="range.points" [attr.fill]="range.color" />
      }
      <rect width="800" height="250" filter="url(#moon-paper)" opacity=".18" />
      <path
        d="M398 67q8 0 11 5q4-6 13-7 M442 78q6 0 8 4q4-5 10-5 M425 50q4 0 6 3q2-4 8-4"
        stroke="#202758"
        fill="none"
        stroke-width="2"
      />
    </svg>
  `,
  styles: `
    :host {
      display: block;
      pointer-events: none;
    }

    svg {
      display: block;
      width: 100%;
      height: 100%;
    }
  `,
})
export class MoonScene {
  protected readonly stars = STARS;
  protected readonly ranges = RANGE_COLORS.map((color, index) => ({ color, points: ridge(index) }));
}
