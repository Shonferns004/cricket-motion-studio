import type { MatchView } from '@/domain/match';
import type { Theme } from '@/domain/types';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function coverSvg(theme: Theme, view?: MatchView): string {
  const p = theme.palette;
  const home = (view?.home as Record<string, unknown> | undefined) ?? {};
  const away = (view?.away as Record<string, unknown> | undefined) ?? {};
  const match = (view?.match as Record<string, unknown> | undefined) ?? {};
  const homeShort = String(home.short ?? 'HOME');
  const awayShort = String(away.short ?? 'AWAY');
  const homeScore = String(home.score ?? '184/4');
  const awayScore = String(away.score ?? '175/5');
  const equation = String(match.equation ?? 'A complete broadcast identity');
  const angular =
    theme.archetype === 'neon'
      ? `<path d="M0 0h1180l-90 1080H0z" fill="url(#a)" opacity=".35"/><path d="M1180 0h740v1080H1000z" fill="${p.accent}" opacity=".10"/>`
      : theme.archetype === 'royal'
        ? `<rect x="60" y="60" width="1800" height="960" fill="none" stroke="${p.accent}" stroke-opacity=".45" stroke-width="2"/><rect x="80" y="80" width="1760" height="920" fill="none" stroke="${p.accent}" stroke-opacity=".18"/>`
        : theme.archetype === 'stadium'
          ? `<path d="M0 720h1920v360H0z" fill="${p.accent}" opacity=".18"/><path d="M0 0h260v1080H0z" fill="#000" opacity=".35"/>`
          : `<circle cx="1500" cy="260" r="460" fill="none" stroke="${p.accent}" stroke-opacity=".35" stroke-width="2"/><circle cx="1500" cy="260" r="320" fill="none" stroke="${p.accent2}" stroke-opacity=".28"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="1920" height="1080">
  <defs>
    <linearGradient id="b" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${p.bg}"/><stop offset=".55" stop-color="${p.bgAlt}"/><stop offset="1" stop-color="${p.bg}"/>
    </linearGradient>
    <linearGradient id="a" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${p.accent}"/><stop offset="1" stop-color="${p.accent2}"/>
    </linearGradient>
    <radialGradient id="g" cx=".7" cy=".2" r=".7">
      <stop offset="0" stop-color="${p.accent}" stop-opacity=".28"/><stop offset="1" stop-color="${p.accent}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1920" height="1080" fill="url(#b)"/>
  <rect width="1920" height="1080" fill="url(#g)"/>
  ${angular}
  <g opacity=".18" stroke="${p.ink}">
    ${Array.from({ length: 14 }, (_, i) => `<path d="M${-200 + i * 180} 1080 ${700 + i * 60} 640"/>`).join('')}
  </g>
  <text x="96" y="120" font-family="${theme.fonts.body}, sans-serif" font-size="22" font-weight="600" letter-spacing="8" fill="${p.accent}">CRICKET MOTION STUDIO</text>
  <text x="92" y="340" font-family="${theme.fonts.display}, sans-serif" font-size="168" font-weight="700" fill="${p.ink}" letter-spacing="2">${esc(theme.name.toUpperCase())}</text>
  <text x="96" y="408" font-family="${theme.fonts.body}, sans-serif" font-size="30" font-weight="500" fill="${p.muted}" letter-spacing="2">${esc(theme.tagline)}</text>
  <rect x="96" y="474" width="360" height="4" fill="${p.accent}"/>
  <g font-family="${theme.fonts.body}, sans-serif">
    <text x="96" y="760" font-size="26" fill="${p.muted}" letter-spacing="4">${esc(homeShort)}</text>
    <text x="96" y="880" font-family="${theme.fonts.numeric}, sans-serif" font-size="140" font-weight="700" fill="${p.ink}">${esc(homeScore)}</text>
    <text x="1824" y="760" text-anchor="end" font-size="26" fill="${p.muted}" letter-spacing="4">${esc(awayShort)}</text>
    <text x="1824" y="880" text-anchor="end" font-family="${theme.fonts.numeric}, sans-serif" font-size="140" font-weight="700" fill="${p.ink}">${esc(awayScore)}</text>
  </g>
  <g transform="translate(96 960)">
    <rect width="1100" height="58" fill="${p.ink}" opacity=".07"/>
    <rect width="6" height="58" fill="${p.accent}"/>
    <text x="28" y="37" font-family="${theme.fonts.body}, sans-serif" font-size="22" font-weight="500" fill="${p.ink}" letter-spacing="2">${esc(equation.toUpperCase())}</text>
  </g>
  <text x="1824" y="1024" text-anchor="end" font-family="${theme.fonts.body}, sans-serif" font-size="16" fill="${p.muted}" letter-spacing="4">${theme.graphics.length} GRAPHICS · ${esc(theme.license.toUpperCase())} · V${theme.version}</text>
</svg>`;
}

export function coverDataUrl(theme: Theme, view?: MatchView): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(coverSvg(theme, view))}`;
}
