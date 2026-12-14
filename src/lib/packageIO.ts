import JSZip from 'jszip';
import type { MatchState, Theme } from '@/domain/types';
import { GRAPHIC_KEYS } from '@/domain/types';
import { buildMatchView } from '@/domain/match';
import { graphicBehavior } from '@/domain/motion';
import { buildManifest, validateManifest, validateTheme, type Manifest, type PackageCheck, type ValidationResult } from '@/domain/packageSchema';
import { coverSvg } from './covers';
import { bytes, downloadBlob, slugify } from './utils';

interface AssetEntry {
  src: string;
  path: string;
  name: string;
}

function walk(elements: Theme['graphics'][number]['elements'], cb: (el: Theme['graphics'][number]['elements'][number]) => void) {
  elements.forEach((el) => {
    cb(el);
    if (el.children) walk(el.children, cb);
  });
}

function collectAssets(theme: Theme, extra?: unknown): AssetEntry[] {
  const seen = new Map<string, AssetEntry>();
  let index = 0;
  const add = (src: string, name: string) => {
    if (!src?.startsWith('data:image/') || seen.has(src)) return;
    index += 1;
    const mime = src.slice(5, src.indexOf(';'));
    const ext = mime.includes('svg') ? 'svg' : mime.split('/')[1] || 'png';
    seen.set(src, {
      src,
      path: `assets/images/asset-${String(index).padStart(2, '0')}.${ext}`,
      name,
    });
  };
  theme.graphics.forEach((g) =>
    walk(g.elements, (el) => {
      if (el.src) add(el.src, el.name);
    }),
  );
  const visit = (value: unknown, name: string) => {
    if (typeof value === 'string') {
      add(value, name);
      return;
    }
    if (value && typeof value === 'object') {
      Object.entries(value as Record<string, unknown>).forEach(([key, child]) => visit(child, key));
    }
  };
  visit(extra, 'match asset');
  return Array.from(seen.values());
}

function dataUrlPayload(src: string): { payload: string; base64: boolean } {
  const comma = src.indexOf(',');
  const header = src.slice(0, comma);
  const body = src.slice(comma + 1);
  const base64 = header.includes(';base64');
  if (base64) return { payload: body, base64: true };
  try {
    return { payload: decodeURIComponent(body), base64: false };
  } catch {
    return { payload: body, base64: false };
  }
}

function standaloneRenderer(theme: Theme, view: Record<string, unknown>): string {
  const payload = JSON.stringify({ theme, view });
  return `/* Cricket Motion Studio — standalone package renderer. No build step required. */
(function () {
  const DATA = ${payload};
  const THEME = DATA.theme;
  const VIEW = DATA.view;
  const EVENT_COPY = {
    four: { type: 'FOUR', title: 'FOUR', subtitle: 'Cracked through the gap', detail: 'Boundary · 18.2', kicker: 'BOUNDARY · 4 RUNS' },
    six: { type: 'SIX', title: 'SIX', subtitle: 'Launched over long-on', detail: 'Maximum · 18.2', kicker: 'MAXIMUM · 6 RUNS' },
    wicket: { type: 'WICKET', title: 'WICKET', subtitle: 'Timber. The crowd erupts.', detail: 'Wicket · 18.2', kicker: 'BREAKTHROUGH' },
    milestone: { type: 'MILESTONE', title: 'MILESTONE', subtitle: 'A knock to remember', detail: 'Fifty · 38 balls', kicker: 'MILESTONE UNLOCKED' }
  };
  let CURRENT_VIEW = VIEW;
  let LIVE_VIEW = null;
  const params = new URLSearchParams(location.search);
  let currentKey = params.get('graphic') || 'scoreboard';
  let started = performance.now();
  const stage = document.getElementById('stage');

  const resolvePath = (obj, path) => path.split('.').reduce((a, k) => {
    if (a == null) return undefined;
    if (Array.isArray(a)) return a[Number(k)];
    if (typeof a === 'object') {
      if (k in a) return a[k];
      const lower = k.toLowerCase();
      return lower in a ? a[lower] : undefined;
    }
    return undefined;
  }, obj);
  const resolve = (text) => !text ? '' : String(text).replace(/\\{([a-zA-Z0-9_.]+)\\}/g, (_, p) => {
    const v = resolvePath(CURRENT_VIEW, p);
    return v == null || typeof v === 'object' ? '' : String(v);
  });
  const parseColor = (input) => {
    if (!input) return null;
    const value = String(input).trim().toLowerCase();
    if (value.charAt(0) === '#') {
      let h = value.slice(1);
      if (h.length === 3 || h.length === 4) h = h.split('').map(c => c + c).join('');
      if (h.length !== 6 && h.length !== 8) return null;
      const n = parseInt(h.slice(0, 6), 16);
      return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1 };
    }
    const m = value.match(/^rgba?\\((.*)\\)$/);
    if (!m) return null;
    const parts = m[1].replace(/\\//g, ' ').split(/[\\s,]+/).filter(Boolean);
    if (parts.length < 3) return null;
    const ch = (x) => Math.max(0, Math.min(255, Math.round(parseFloat(x) * (x.indexOf('%') >= 0 ? 2.55 : 1))));
    const a = parts[3] == null ? 1 : Math.max(0, Math.min(1, parseFloat(parts[3])));
    return { r: ch(parts[0]), g: ch(parts[1]), b: ch(parts[2]), a: isNaN(a) ? 1 : a };
  };
  const formatColor = (c) => c.a >= 0.999
    ? '#' + [c.r, c.g, c.b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('')
    : 'rgba(' + Math.round(c.r) + ',' + Math.round(c.g) + ',' + Math.round(c.b) + ',' + Number(c.a.toFixed(3)) + ')';
  const mixColor = (a, b, t) => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t, a: a.a + (b.a - a.a) * t });
  const lumColor = (c) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const hexLum = (input) => { const c = parseColor(input); return c ? lumColor(c) : null; };
  const contrastColor = (a, b) => {
    const x = lumColor(a), y = lumColor(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const visibleColor = (c, bg, min) => {
    if (contrastColor(c, bg) >= min) return c;
    const target = lumColor(bg) < 0.45 ? { r: 255, g: 255, b: 255, a: c.a } : { r: 0, g: 0, b: 0, a: c.a };
    let lo = 0, hi = 1;
    for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (contrastColor(mixColor(c, target, m), bg) >= min) hi = m; else lo = m; }
    return mixColor(c, target, hi);
  };
  const viewColor = (path) => { const v = resolvePath(CURRENT_VIEW, path); return typeof v === 'string' ? parseColor(v) : null; };
  let TEAM_MAP = {};
  const rebuildTeamMap = () => {
    const home = viewColor('home.color') || viewColor('batting.color');
    const away = viewColor('away.color') || viewColor('bowling.color');
    const bg = parseColor(THEME.palette.bg) || { r: 7, g: 11, b: 18, a: 1 };
    const bgAlt = parseColor(THEME.palette.bgAlt) || bg;
    TEAM_MAP = {};
    if (!home || !away) return;
    const homeAccent = visibleColor(home, bg, 3);
    const awayAccent = visibleColor(away, bg, 3);
    const next = {
      bg: formatColor(mixColor(bg, home, 0.07)),
      bgAlt: formatColor(mixColor(bgAlt, away, 0.09)),
      accent: formatColor(homeAccent),
      accent2: formatColor(awayAccent),
      glow: formatColor(homeAccent),
      line: formatColor(mixColor(parseColor(THEME.palette.line) || bg, homeAccent, 0.38)),
    };
    ['bg', 'bgAlt', 'accent', 'accent2', 'glow', 'line'].forEach(k => {
      const from = parseColor(THEME.palette[k]);
      const to = parseColor(next[k]);
      if (from && to) TEAM_MAP[from.r + ',' + from.g + ',' + from.b] = formatColor(to);
    });
  };
  const teamColor = (value) => {
    const resolved = resolve(value);
    const parsed = parseColor(resolved);
    if (!parsed) return resolved;
    const replacement = TEAM_MAP[parsed.r + ',' + parsed.g + ',' + parsed.b];
    if (!replacement) return resolved;
    const next = parseColor(replacement);
    if (!next) return resolved;
    next.a = parsed.a;
    return formatColor(next);
  };
  const teamColorString = (value) => !value ? value : String(value).replace(/(#[0-9a-fA-F]{3,8}|rgba?\\([^)]*\\))/g, (token) => teamColor(token));
  const hexA = (hex, a) => {
    if (!hex || hex[0] !== '#') return hex || 'transparent';
    const h = hex.slice(1);
    const f = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
    const n = parseInt(f, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  };
  const paint = (p, dynamic) => {
    const useTeam = dynamic !== false;
    if (!p) return 'transparent';
    if (p.type === 'solid') return useTeam ? teamColor(p.color) : resolve(p.color);
    const stops = p.stops.slice().sort((a, b) => a.position - b.position).map(s => (useTeam ? teamColor(s.color) : resolve(s.color)) + ' ' + (s.position * 100) + '%').join(', ');
    return p.type === 'linear' ? 'linear-gradient(' + p.angle + 'deg,' + stops + ')' : 'radial-gradient(circle at 50% 50%,' + stops + ')';
  };
  // SVG fills cannot use CSS gradient strings; build real SVG paint servers instead.
  const svgPaint = (p, id, dynamic) => {
    const useTeam = dynamic !== false;
    if (!p) return { fill: 'none', def: '' };
    if (p.type === 'solid') return { fill: useTeam ? teamColor(p.color) : resolve(p.color), def: '' };
    const stops = p.stops.slice().sort((a, b) => a.position - b.position).map(s =>
      '<stop offset="' + (s.position * 100) + '%" stop-color="' + (useTeam ? teamColor(s.color) : resolve(s.color)) + '"/>'
    ).join('');
    if (p.type === 'linear') {
      const radians = p.angle * Math.PI / 180;
      const dx = Math.sin(radians) / 2;
      const dy = Math.cos(radians) / 2;
      return {
        fill: 'url(#' + id + ')',
        def: '<linearGradient id="' + id + '" x1="' + (0.5 - dx) + '" y1="' + (0.5 + dy) + '" x2="' + (0.5 + dx) + '" y2="' + (0.5 - dy) + '">' + stops + '</linearGradient>'
      };
    }
    return {
      fill: 'url(#' + id + ')',
      def: '<radialGradient id="' + id + '" cx="0.5" cy="0.5" r="0.5">' + stops + '</radialGradient>'
    };
  };
  const ease = (name, t) => {
    t = Math.max(0, Math.min(1, t));
    if (name === 'none') return t;
    if (name && name.indexOf('power4') === 0) return 1 - Math.pow(1 - t, 4);
    if (name && name.indexOf('power3') === 0) return 1 - Math.pow(1 - t, 3);
    if (name && name.indexOf('power2.inOut') === 0) return t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    if (name && name.indexOf('back') === 0) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
    if (name && name.indexOf('elastic') === 0) { const c4 = (2 * Math.PI) / 3; return t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - .75) * c4) + 1; }
    if (name && name.indexOf('steps') === 0) return Math.ceil(t * 4) / 4;
    return 1 - Math.pow(1 - t, 2);
  };
  const sample = (track, time, base) => {
    const f = track.keyframes.slice().sort((a, b) => a.time - b.time);
    if (!f.length) return null;
    if (time <= f[0].time) return f[0].props;
    if (time >= f[f.length - 1].time) return f[f.length - 1].props;
    let a = f[0], b = f[f.length - 1];
    for (let i = 0; i < f.length - 1; i++) if (time >= f[i].time && time <= f[i + 1].time) { a = f[i]; b = f[i + 1]; break; }
    const raw = (time - a.time) / Math.max(.0001, b.time - a.time);
    const e = ease(b.easing, raw);
    const out = {};
    const fallback = (k) => {
      if (k === 'opacity' || k === 'scale') return 1;
      if (k === 'blur') return 0;
      if (base && base[k] != null) return base[k];
      return 0;
    };
    ['x','y','w','h','rotation','scale','opacity','blur'].forEach(k => {
      const av = a.props[k], bv = b.props[k];
      if (av == null && bv == null) return;
      const s = av == null ? fallback(k) : av;
      const en = bv == null ? fallback(k) : bv;
      out[k] = s + (en - s) * e;
    });
    return out;
  };
  const radiusOf = (el) => {
    if (el.type === 'circle' || el.type === 'ellipse') return '50%';
    if (!el.style.radii) return '';
    return el.style.radii.map(r => r + 'px').join(' ');
  };
  const elText = (el) => {
    const bound = el.bind ? resolvePath(CURRENT_VIEW, el.bind) : undefined;
    if (bound != null && typeof bound !== 'object') return String(bound);
    return resolve(el.text || '');
  };
  const elSrc = (el) => {
    const bound = el.bind ? resolvePath(CURRENT_VIEW, el.bind) : undefined;
    if (typeof bound === 'string' && bound) return bound;
    return resolve(el.src || '');
  };
  const shadow = (el, dynamic) => {
    const useTeam = dynamic !== false;
    const parts = [];
    if (el.style.glow) parts.push('0 0 ' + el.style.glow.blur + 'px ' + (useTeam ? teamColor(el.style.glow.color) : resolve(el.style.glow.color)));
    if (el.style.shadow) parts.push(el.style.shadow.x + 'px ' + el.style.shadow.y + 'px ' + el.style.shadow.blur + 'px ' + el.style.shadow.spread + 'px ' + (useTeam ? teamColor(el.style.shadow.color) : resolve(el.style.shadow.color)));
    return parts.length ? parts.join(',') : '';
  };
  const makeNode = (el, anim, z) => {
    if (!el.visible) return null;
    if (el.showIf) {
      const v = resolvePath(CURRENT_VIEW, el.showIf);
      if (v == null || v === false || v === 0 || v === '' || v === 'false' || v === '0') return null;
    }
    const dynamic = el.dynamicColor !== false;
    const strokeColor = (value) => dynamic ? teamColor(value) : resolve(value);
    const wrap = document.createElement('div');
    wrap.style.position = 'absolute';
    wrap.style.left = '0'; wrap.style.top = '0';
    wrap.style.width = (anim && anim.w != null ? anim.w : el.w) + 'px';
    wrap.style.height = (anim && anim.h != null ? anim.h : el.h) + 'px';
    const x = anim && anim.x != null ? anim.x : el.x;
    const y = anim && anim.y != null ? anim.y : el.y;
    const rot = anim && anim.rotation != null ? anim.rotation : el.rotation;
    const scale = anim && anim.scale != null ? anim.scale : 1;
    const scaleX = (anim && anim.scaleX != null ? anim.scaleX : scale) * (el.scaleX != null ? el.scaleX : 1);
    const scaleY = (anim && anim.scaleY != null ? anim.scaleY : scale) * (el.scaleY != null ? el.scaleY : 1);
    const skewX = anim && anim.skewX != null ? anim.skewX : (el.skewX || 0);
    const skewY = anim && anim.skewY != null ? anim.skewY : (el.skewY || 0);
    wrap.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) rotate(' + rot + 'deg) skew(' + skewX + 'deg,' + skewY + 'deg) scale(' + scaleX + ',' + scaleY + ')';
    wrap.style.transformOrigin = ((el.anchorX != null ? el.anchorX : 0.5) * 100) + '% ' + ((el.anchorY != null ? el.anchorY : 0.5) * 100) + '%';
    wrap.style.opacity = String(el.opacity * (anim && anim.opacity != null ? anim.opacity : 1));
    if (el.style.blur || (anim && anim.blur)) wrap.style.filter = 'blur(' + ((el.style.blur || 0) + (anim && anim.blur ? anim.blur : 0)) + 'px)';
    wrap.style.zIndex = String(el.zIndex != null ? el.zIndex : z);

    if (el.type === 'group' && el.children) {
      const g = document.createElement('div');
      g.style.position = 'relative'; g.style.width = '100%'; g.style.height = '100%';
      el.children.forEach((c, i) => {
        const node = make(c, null, i + 1);
        if (node) { g.appendChild(node); nestedEls.push({ el: c, node }); }
      });
      wrap.appendChild(g);
      return wrap;
    }
    if (el.type === 'this-over') {
      const cfg = el.over || {};
      const live = Array.isArray(CURRENT_VIEW.thisOver) ? CURRENT_VIEW.thisOver.map(String) : null;
      const balls = live || ['1', '4', '•', '6'];
      if (!balls.length) return null;
      const max = Math.max(1, Math.min(10, Math.round(cfg.max || 6)));
      const size = Math.max(10, Math.min(56, Math.round(cfg.size || 18)));
      const gap = Math.max(0, Math.min(24, Math.round(cfg.gap || 6)));
      const align = cfg.align || 'left';
      const pal = THEME.palette || {};
      const accent = cfg.boundaryColor || pal.accent || '#cf4324';
      const wicket = cfg.wicketColor || pal.accent2 || '#c81d33';
      const extra = cfg.extraColor || '#e8a317';
      const panelLum = hexLum(pal.bgAlt || pal.bg || '#0b0d12');
      const panelLight = panelLum != null && panelLum > 0.5;
      const chipColor = cfg.chipColor || (panelLight ? '#E2E8F0' : '#3A4150');
      const chipInk = cfg.chipInk || (panelLight ? '#0F172A' : '#FFFFFF');
      const chipBorder = /^#[0-9a-f]{6}$/i.test(chipInk) ? chipInk + '40' : chipInk;
      const stack = document.createElement('div');
      stack.style.cssText = 'display:flex;flex-direction:column;justify-content:center;gap:4px;width:100%;height:100%;align-items:' + (align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start') + ';';
      if (cfg.showLabel) {
        const label = document.createElement('span');
        label.textContent = cfg.label || 'THIS OVER';
        label.style.cssText = 'font-family:"Barlow",sans-serif;font-size:' + Math.max(8, Math.round(size * 0.52)) + 'px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:' + (pal.muted || 'rgba(255,255,255,.58)') + ';white-space:nowrap;';
        stack.appendChild(label);
      }
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;flex-wrap:nowrap;gap:' + gap + 'px;justify-content:' + (align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start') + ';width:100%;';
      balls.slice(-max).forEach((ball) => {
        const upper = ball.toUpperCase();
        const kind = upper === 'W'
          ? 'wicket'
          : (upper === '4' || upper === '6')
            ? 'boundary'
            : /^(WD|NB|B|LB|\d+(WD|NB|B|LB))$/.test(upper)
              ? 'extra'
              : (ball === '•' || upper === '0' || upper === 'DOT')
                ? 'dot'
                : 'normal';
        const chip = document.createElement('span');
        chip.className = 'cms-over-ball';
        chip.style.cssText = 'width:' + size + 'px;height:' + size + 'px;flex:0 0 ' + size + 'px;border-radius:50%;display:grid;place-items:center;box-sizing:border-box;font-family:"Barlow Condensed",sans-serif;font-size:' + Math.max(8, Math.round(size * 0.54)) + 'px;font-weight:700;line-height:1;font-variant-numeric:tabular-nums;background:' + (kind === 'boundary' ? accent : kind === 'wicket' ? wicket : kind === 'extra' ? extra : chipColor) + ';color:' + (kind === 'extra' ? '#1a1200' : (kind === 'normal' || kind === 'dot') ? chipInk : (hexLum(kind === 'boundary' ? accent : wicket) != null && hexLum(kind === 'boundary' ? accent : wicket) > 0.45 ? '#0f172a' : '#ffffff')) + ';border:1px solid ' + (kind === 'normal' || kind === 'dot' ? chipBorder : 'transparent') + ';';
        if (kind === 'dot') {
          const dot = document.createElement('span');
          dot.style.cssText = 'width:' + Math.max(3, size * 0.22) + 'px;height:' + Math.max(3, size * 0.22) + 'px;border-radius:50%;background:' + chipInk + ';opacity:.9;';
          chip.appendChild(dot);
          chip.title = 'Dot ball';
        } else {
          chip.textContent = upper;
        }
        row.appendChild(chip);
      });
      stack.appendChild(row);
      wrap.appendChild(stack);
      return wrap;
    }
    if (el.type === 'text') {
      const d = document.createElement('div');
      d.style.cssText = 'display:flex;align-items:center;width:100%;height:100%;box-sizing:border-box;overflow-wrap:break-word;';
      d.style.padding = (el.style.padding || [0,0,0,0]).map(v => v + 'px').join(' ');
      d.style.justifyContent = el.style.textAlign === 'center' ? 'center' : el.style.textAlign === 'right' ? 'flex-end' : 'flex-start';
      d.style.textAlign = el.style.textAlign || 'left';
      const s = document.createElement('span');
      const value = elText(el);
      s.textContent = value;
      const previous = prevText[el.id];
      prevText[el.id] = value;
      if (previous !== undefined && previous !== value && el.liveAnim && el.liveAnim !== 'none') {
        pendingAnims.push({ node: s, kind: el.liveAnim });
      }
      s.style.fontFamily = '"' + (el.style.fontFamily || theme.fonts.body) + '", sans-serif';
      s.style.fontSize = (el.style.fontSize || 24) + 'px';
      s.style.fontWeight = String(el.style.fontWeight || 500);
      s.style.fontStyle = el.style.fontStyle || 'normal';
      s.style.color = dynamic ? teamColor(el.style.color) : resolve(el.style.color);
      s.style.lineHeight = String(el.style.lineHeight || 1.08);
      s.style.letterSpacing = (el.style.letterSpacing || 0) + 'px';
      s.style.textTransform = el.style.textTransform || 'none';
      s.style.textShadow = dynamic ? teamColorString(el.style.textShadow || '') : resolve(el.style.textShadow || '');
      s.style.width = '100%';
      s.style.whiteSpace = 'pre-wrap';
      d.appendChild(s);
      if (el.style.fill) {
        const bg = document.createElement('div');
        bg.style.cssText = 'position:absolute;inset:0;overflow:hidden;';
        bg.style.background = paint(el.style.fill, dynamic);
        bg.style.borderRadius = radiusOf(el);
        bg.style.boxShadow = shadow(el, dynamic);
        if (el.style.strokes && el.style.strokes[0]) bg.style.border = el.style.strokes[0].width + 'px solid ' + strokeColor(el.style.strokes[0].color);
        bg.appendChild(d);
        wrap.appendChild(bg);
      } else wrap.appendChild(d);
      return wrap;
    }
    if (el.type === 'image') {
      const img = document.createElement('img');
      img.src = elSrc(el);
      img.style.cssText = 'width:100%;height:100%;object-fit:' + (/portrait/i.test(el.name) ? 'cover' : 'contain') + ';';
      img.style.borderRadius = radiusOf(el);
      img.style.border = el.style.strokes && el.style.strokes[0] ? el.style.strokes[0].width + 'px solid ' + strokeColor(el.style.strokes[0].color) : '';
      img.style.boxShadow = shadow(el, dynamic);
      wrap.appendChild(img);
      return wrap;
    }
    if (el.type === 'path' || el.type === 'svg' || (el.nodes && el.nodes.length)) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 ' + el.w + ' ' + el.h);
      svg.setAttribute('preserveAspectRatio', 'none');
      const filters = [];
      if (el.style.blur) filters.push('blur(' + el.style.blur + 'px)');
      if (el.style.shadow) filters.push('drop-shadow(' + el.style.shadow.x + 'px ' + el.style.shadow.y + 'px ' + el.style.shadow.blur + 'px ' + strokeColor(el.style.shadow.color) + ')');
      svg.style.cssText = 'width:100%;height:100%;overflow:visible;' + (filters.length ? 'filter:' + filters.join(' ') + ';' : '');
      const fill = svgPaint(el.style.fill, 'paint-' + String(el.id || 'layer').replace(/[^a-zA-Z0-9_-]/g, ''), dynamic);
      if (fill.def) svg.innerHTML = '<defs>' + fill.def + '</defs>';
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('d', el.pathData || '');
      p.setAttribute('fill', fill.fill);
      const st = el.style.strokes && el.style.strokes[0]
        ? el.style.strokes[0]
        : (el.nodes && el.nodes.length ? null : { color: '#fff', width: 1 });
      if (st) {
        p.setAttribute('stroke', strokeColor(st.color));
        p.setAttribute('stroke-width', String(st.width));
      }
      p.setAttribute('stroke-linecap', 'round');
      p.setAttribute('stroke-linejoin', 'round');
      p.setAttribute('vector-effect', 'non-scaling-stroke');
      svg.appendChild(p);
      wrap.appendChild(svg);
      return wrap;
    }
    const d = document.createElement('div');
    d.style.cssText = 'position:relative;width:100%;height:100%;box-sizing:border-box;overflow:hidden;';
    d.style.background = paint(el.style.fill, dynamic);
    d.style.borderRadius = el.type === 'triangle' ? '0' : radiusOf(el);
    if (el.type === 'triangle') d.style.clipPath = 'polygon(50% 0,100% 100%,0 100%)';
    else if (el.style.clipPath) d.style.clipPath = el.style.clipPath;
    if (el.style.strokes && el.style.strokes[0]) d.style.border = el.style.strokes[0].width + 'px solid ' + strokeColor(el.style.strokes[0].color);
    d.style.boxShadow = shadow(el, dynamic);
    wrap.appendChild(d);
    return wrap;
  };

  const applyLoop = (node, el) => {
    if (!el.loop || !el.loop.kind) return node;
    const kind = el.loop.kind;
    const seconds = Math.max(0.4, Math.min(60, Number(el.loop.duration) || 3));
    const inner = document.createElement('div');
    inner.className = 'cms-loop cms-loop-' + kind;
    inner.style.position = 'relative';
    inner.style.width = '100%';
    inner.style.height = '100%';
    inner.style.animationDuration = seconds + 's';
    inner.style.animationName = 'cms-loop-' + kind;
    inner.style.animationIterationCount = 'infinite';
    inner.style.animationTimingFunction = kind === 'rotate' ? 'linear' : 'ease-in-out';
    while (node.firstChild) inner.appendChild(node.firstChild);
    node.appendChild(inner);
    return node;
  };

  const make = (el, anim, z) => {
    const built = makeNode(el, anim, z);
    return built && el.loop && el.loop.kind ? applyLoop(built, el) : built;
  };

  const EASE_IN = 0.42;
  let graphic = null;
  let els = [];
  let nestedEls = [];
  let anims = {};
  let prevText = {};
  let pendingAnims = [];
  let maxTime = 4;
  let behavior = 'one-shot';
  let replayAuto = false;
  let switchSent = false;

  function build(key) {
    graphic = THEME.graphics.find(g => g.key === key) || THEME.graphics[0];
    if (!graphic) return;
    switchSent = false;
    CURRENT_VIEW = LIVE_VIEW || VIEW;
    if (graphic.key.indexOf('event-') === 0) {
      const copy = EVENT_COPY[graphic.key.replace('event-', '')];
      if (copy) CURRENT_VIEW = Object.assign({}, VIEW, { event: Object.assign({}, VIEW.event, copy) });
    }
    rebuildTeamMap();
    document.title = graphic.name + ' — ' + THEME.name;
    stage.innerHTML = '';
    stage.style.width = graphic.width + 'px';
    stage.style.height = graphic.height + 'px';
    stage.style.background = graphic.background ? paint(graphic.background) : 'transparent';
    var persistentKeys = ['scoreboard', 'compact-scoreboard', 'batting-summary', 'bowling-summary', 'replay-overlay'];
    behavior = graphic.behavior || (persistentKeys.indexOf(graphic.key) >= 0 ? 'persistent' : 'one-shot');
    if (behavior === 'persistent') {
      // Constant graphics must not keep an exit that hides layers at the end.
      graphic.animations = graphic.animations.map(function (t) {
        var frames = t.keyframes.slice().sort(function (a, b) { return a.time - b.time; });
        var hold = -1;
        for (var i = frames.length - 1; i >= 0; i -= 1) {
          if ((frames[i].props.opacity == null ? 1 : frames[i].props.opacity) > 0.001) { hold = i; break; }
        }
        return Object.assign({}, t, { keyframes: frames.slice(0, hold + 1) });
      }).filter(function (t) { return t.keyframes.length > 0; });
    }
    anims = {};
    graphic.animations.forEach(t => { anims[t.elementId] = t; });
    nestedEls = [];
    pendingAnims = [];
    maxTime = Math.max.apply(null, [graphic.duration || 4].concat(graphic.animations.flatMap(t => t.keyframes.map(k => k.time))));
    els = graphic.elements.map((el, i) => {
      const node = make(el, null, i + 1);
      if (node) { stage.appendChild(node); return { el, node }; }
      return null;
    }).filter(Boolean);
    els = els.concat(nestedEls);
    if (pendingAnims.length) {
      const queued = pendingAnims;
      requestAnimationFrame(function () {
        queued.forEach(function (entry) {
          const node = entry.node;
          if (!node.isConnected || typeof node.animate !== 'function') return;
          const frames = entry.kind === 'flash'
            ? [{ filter: 'brightness(1)' }, { filter: 'brightness(2.1)', offset: 0.22 }, { filter: 'brightness(1)' }]
            : [{ transform: 'scale(1)' }, { transform: 'scale(1.14)', offset: 0.35 }, { transform: 'scale(1)' }];
          node.animate(frames, { duration: entry.kind === 'flash' ? 380 : 320, easing: 'ease-out' });
        });
      });
    }
    started = performance.now();
  }

  function apply(time) {
    els.forEach(({ el, node }) => {
      if (behavior !== 'persistent' && el.clip && (time < el.clip.start - 0.0001 || time >= el.clip.end - 0.0001)) {
        node.style.display = 'none';
        return;
      }
      node.style.display = '';
      const track = anims[el.id];
      let anim = track ? sample(track, time, el) : null;
      if (!track && time < EASE_IN) {
        const p = Math.min(1, time / EASE_IN);
        anim = { opacity: p, y: el.y + (1 - p) * 24 };
      }
      if (!anim) {
        node.style.opacity = String(el.opacity);
        node.style.transform = 'translate3d(' + el.x + 'px,' + el.y + 'px,0) rotate(' + el.rotation + 'deg) skew(' + (el.skewX || 0) + 'deg,' + (el.skewY || 0) + 'deg) scale(' + (el.scaleX != null ? el.scaleX : 1) + ',' + (el.scaleY != null ? el.scaleY : 1) + ')';
        node.style.filter = el.style.blur ? 'blur(' + el.style.blur + 'px)' : '';
        return;
      }
      const x = anim.x != null ? anim.x : el.x;
      const y = anim.y != null ? anim.y : el.y;
      const r = anim.rotation != null ? anim.rotation : el.rotation;
      const s = anim.scale != null ? anim.scale : 1;
      const sx = (anim.scaleX != null ? anim.scaleX : s) * (el.scaleX != null ? el.scaleX : 1);
      const sy = (anim.scaleY != null ? anim.scaleY : s) * (el.scaleY != null ? el.scaleY : 1);
      const kx = anim.skewX != null ? anim.skewX : (el.skewX || 0);
      const ky = anim.skewY != null ? anim.skewY : (el.skewY || 0);
      node.style.opacity = String(el.opacity * (anim.opacity != null ? anim.opacity : 1));
      node.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) rotate(' + r + 'deg) skew(' + kx + 'deg,' + ky + 'deg) scale(' + sx + ',' + sy + ')';
      const b = (el.style.blur || 0) + (anim.blur || 0);
      node.style.filter = b ? 'blur(' + b + 'px)' : '';
      if (anim.w != null) node.style.width = anim.w + 'px';
      if (anim.h != null) node.style.height = anim.h + 'px';
    });
  }

  const loop = params.get('loop') === '1';
  const play = params.get('play') !== '0';
  let stillMode = false;
  function tick(now) {
    if (play && !stillMode) {
      let t = (now - started) / 1000;
      if (graphic && graphic.coverage && !switchSent && t >= graphic.coverage.switchAt) {
        switchSent = true;
        try {
          window.parent.postMessage({
            type: graphic.coverage.source === 'live' ? 'cms:live-switch' : 'cms:replay-switch',
            graphic: currentKey,
            at: graphic.coverage.switchAt,
          }, '*');
        } catch (err) { /* ignore */ }
      }
      if (replayAuto && t >= maxTime) {
        if (currentKey === 'replay-in') {
          currentKey = 'replay-overlay';
          build(currentKey);
          return;
        }
        if (currentKey === 'replay-out') {
          replayAuto = false;
          currentKey = 'scoreboard';
          build(currentKey);
          return;
        }
      }
      if (loop) t = t % (maxTime + 1.2);
      if (t > maxTime) t = maxTime;
      apply(t);
    }
    requestAnimationFrame(tick);
  }

  function fit() {
    const gw = graphic ? graphic.width : 1920;
    const gh = graphic ? graphic.height : 1080;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const byWidth = w / gw >= h / gh;
    const s = byWidth ? w / gw : h / gh;
    stage.style.transform = 'scale(' + s + ')';
    stage.style.transformOrigin = 'top left';
    stage.style.position = 'absolute';
    // Wide/short OBS sources fill the width and keep the graphic's bottom edge
    // anchored to the source bottom, so lower thirds never float in a pillarbox.
    stage.style.left = byWidth ? '0' : Math.max(0, (w - gw * s) / 2) + 'px';
    stage.style.top = byWidth ? (h - gh * s) + 'px' : '0';
  }

  window.addEventListener('resize', fit);
  window.addEventListener('message', (e) => {
    const d = e.data || {};
    if (d.type === 'cms:show' && d.graphic) { stillMode = false; replayAuto = false; currentKey = d.graphic; build(currentKey); }
    if (d.type === 'cms:still' && d.graphic && window.CMS_RENDERER && typeof window.CMS_RENDERER.still === 'function') {
      window.CMS_RENDERER.still(d.graphic);
    }
    if (d.type === 'cms:replay' || d.type === 'cms:replay-start' || d.type === 'cms:replay-in') {
      stillMode = false;
      replayAuto = true;
      currentKey = 'replay-in';
      build(currentKey);
    }
    if (d.type === 'cms:replay-overlay') { stillMode = false; currentKey = 'replay-overlay'; build(currentKey); }
    if (d.type === 'cms:replay-end' || d.type === 'cms:replay-out') {
      stillMode = false;
      replayAuto = true;
      currentKey = 'replay-out';
      build(currentKey);
    }
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { const i = THEME.graphics.findIndex(g => g.key === currentKey); currentKey = THEME.graphics[(i + 1) % THEME.graphics.length].key; build(currentKey); }
    if (e.key === 'ArrowLeft') { const i = THEME.graphics.findIndex(g => g.key === currentKey); currentKey = THEME.graphics[(i - 1 + THEME.graphics.length) % THEME.graphics.length].key; build(currentKey); }
    if (e.key === 'r') started = performance.now();
  });

  build(currentKey);
  fit();
  apply(play ? 0 : Math.max(0, maxTime - 0.6));
  requestAnimationFrame(tick);
  window.CMS_RENDERER = {
    show: (k) => { stillMode = false; currentKey = k; build(k); },
    still: (k) => { currentKey = k; build(k); stillMode = true; apply(Math.max(0, maxTime - 0.6)); },
    replay: () => { stillMode = false; started = performance.now(); },
    replayIn: () => { stillMode = false; replayAuto = true; currentKey = 'replay-in'; build(currentKey); },
    update: (v) => {
      const t = (performance.now() - started) / 1000;
      LIVE_VIEW = v; CURRENT_VIEW = v; build(currentKey);
      if (stillMode) apply(Math.max(0, maxTime - 0.6));
      else started = performance.now() - Math.min(t, maxTime) * 1000;
    },
    theme: THEME,
    view: VIEW,
  };
})();
`;
}

export interface ExportResult {
  blob: Blob;
  filename: string;
  manifest: Manifest;
  size: number;
  validation: ValidationResult;
}

async function readZipText(zip: JSZip, path: string): Promise<string | null> {
  const file = zip.file(path);
  return file ? file.async('string') : null;
}

/**
 * Validate the actual archive, not only the in-memory theme. This catches
 * missing files, broken relative asset paths, malformed JSON, dangling
 * animation/component references and renderer dependency mistakes before a
 * package is reported as valid or offered for download.
 */
export async function validatePackageArchive(
  zip: JSZip,
  theme: Theme,
  manifest: Manifest,
  view: Record<string, unknown>,
  base: ValidationResult,
): Promise<ValidationResult> {
  const checks: PackageCheck[] = [];
  const add = (id: string, label: string, ok: boolean, detail: string, level: PackageCheck['level'] = 'error') => {
    checks.push({ id, label, ok, detail, level });
  };
  const files = new Set(Object.keys(zip.files).filter((path) => !path.endsWith('/')));
  const required = [
    'manifest.json',
    'theme.json',
    'preview/cover.svg',
    'animations/animations.json',
    'components/components.json',
    'data/sample-match.json',
    'renderer/index.html',
    'renderer/renderer.js',
    'README.md',
  ];
  const missing = required.filter((path) => !files.has(path));
  add('manifest-file', 'Manifest file', files.has('manifest.json'), missing.includes('manifest.json') ? 'manifest.json is missing.' : 'manifest.json present.');
  add('theme-file', 'Theme document', files.has('theme.json'), missing.includes('theme.json') ? 'theme.json is missing.' : 'theme.json present.');
  add('cover-file', 'Cover artwork', files.has('preview/cover.svg'), missing.includes('preview/cover.svg') ? 'preview/cover.svg is missing.' : 'preview/cover.svg present.');
  add('animation-file', 'Animation definitions', files.has('animations/animations.json'), missing.includes('animations/animations.json') ? 'animations/animations.json is missing.' : 'animations/animations.json present.');
  add('component-file', 'Component definitions', files.has('components/components.json'), missing.includes('components/components.json') ? 'components/components.json is missing.' : 'components/components.json present.');
  add('sample-file', 'Sample match data', files.has('data/sample-match.json'), missing.includes('data/sample-match.json') ? 'data/sample-match.json is missing.' : 'data/sample-match.json present.');
  add('renderer-html', 'Standalone renderer HTML', files.has('renderer/index.html'), missing.includes('renderer/index.html') ? 'renderer/index.html is missing.' : 'renderer/index.html present.');
  add('renderer-js', 'Standalone renderer script', files.has('renderer/renderer.js'), missing.includes('renderer/renderer.js') ? 'renderer/renderer.js is missing.' : 'renderer/renderer.js present.');
  add('readme-file', 'Package README', files.has('README.md'), missing.includes('README.md') ? 'README.md is missing.' : 'README.md present.');

  const manifestRaw = await readZipText(zip, 'manifest.json');
  if (manifestRaw) {
    try {
      const parsed = JSON.parse(manifestRaw);
      const result = validateManifest(parsed);
      add('manifest-json', 'Manifest JSON', result.ok, result.ok ? `Manifest ${parsed.id}@${parsed.version} parsed and validated.` : result.errors[0]?.message ?? 'Manifest failed validation.');
    } catch (error) {
      add('manifest-json', 'Manifest JSON', false, `manifest.json is not valid JSON (${error instanceof Error ? error.message : 'parse error'}).`);
    }
  }

  const themeRaw = await readZipText(zip, 'theme.json');
  if (themeRaw) {
    try {
      const parsed = JSON.parse(themeRaw) as Theme;
      const result = validateTheme(parsed);
      add('theme-json', 'Theme JSON', result.ok, result.ok ? `${parsed.graphics.length} graphics and ${parsed.graphics.reduce((n, g) => n + g.elements.length, 0)} layers parsed.` : result.errors[0]?.message ?? 'Theme failed validation.');
    } catch (error) {
      add('theme-json', 'Theme JSON', false, `theme.json is not valid JSON (${error instanceof Error ? error.message : 'parse error'}).`);
    }
  }

  const missingGraphics: string[] = [];
  const badGraphics: string[] = [];
  for (const key of GRAPHIC_KEYS) {
    const path = `graphics/${key}/${key}.json`;
    if (!files.has(path)) {
      missingGraphics.push(key);
      continue;
    }
    const raw = await readZipText(zip, path);
    try {
      const graphic = JSON.parse(raw ?? '') as Theme['graphics'][number];
      const ids = new Set<string>();
      let duplicate = false;
      graphic.elements?.forEach((element) => {
        if (ids.has(element.id)) duplicate = true;
        ids.add(element.id);
      });
      const danglingAnimations = (graphic.animations ?? []).filter((track) => !ids.has(track.elementId));
      if (!graphic.elements?.length || graphic.elements.length === 0 || duplicate || danglingAnimations.length) badGraphics.push(key);
    } catch {
      badGraphics.push(key);
    }
  }
  add('graphics-count', `${GRAPHIC_KEYS.length} graphic documents`, theme.graphics.length >= GRAPHIC_KEYS.length, `${theme.graphics.length} generated, ${GRAPHIC_KEYS.length} in the full starter schema.`, 'warning');
  add('graphics-files', 'Graphic files', missingGraphics.length === 0, missingGraphics.length ? `Not in this package: ${missingGraphics.join(', ')}` : `All ${GRAPHIC_KEYS.length} graphic documents are present.`, 'warning');
  add('graphics-content', 'Graphic document validity', badGraphics.length === 0, badGraphics.length ? `Invalid layer trees or dangling tracks: ${badGraphics.join(', ')}` : 'Every graphic has a layer tree, unique element IDs and valid track references.');

  const animationRaw = await readZipText(zip, 'animations/animations.json');
  if (animationRaw) {
    try {
      const parsed = JSON.parse(animationRaw) as Array<{ graphic: string; tracks: Array<{ elementId: string; keyframes: Array<{ time: number }> }> }>;
      const known = new Set(parsed.map((entry) => entry.graphic));
      const dangling = parsed.flatMap((entry) => entry.tracks.filter((track) => !track.elementId || !entry.tracks.length)).length;
      add('animation-json', 'Animation JSON', known.size > 0 && dangling === 0, `${parsed.length} graphic animation sets parsed; ${parsed.reduce((n, entry) => n + entry.tracks.length, 0)} tracks.`);
      const invalidKeys = parsed.filter((entry) => !GRAPHIC_KEYS.includes(entry.graphic as (typeof GRAPHIC_KEYS)[number]));
      add('animation-targets', 'Animation targets', invalidKeys.length === 0, invalidKeys.length ? `Unknown graphics: ${invalidKeys.map((entry) => entry.graphic).join(', ')}` : 'Every animation set targets a declared graphic.');
    } catch (error) {
      add('animation-json', 'Animation JSON', false, `animations.json is not valid JSON (${error instanceof Error ? error.message : 'parse error'}).`);
    }
  }

  const componentsRaw = await readZipText(zip, 'components/components.json');
  if (componentsRaw) {
    try {
      const parsed = JSON.parse(componentsRaw) as Array<{ graphic: string; elements: unknown[] }>;
      const missing = parsed.filter((entry) => !entry.elements?.length).map((entry) => entry.graphic);
      add('components-json', 'Component references', missing.length === 0 && parsed.length > 0, missing.length ? `No element tree for ${missing.join(', ')}` : `${parsed.length} editable component trees parsed.`);
    } catch (error) {
      add('components-json', 'Component references', false, `components.json is not valid JSON (${error instanceof Error ? error.message : 'parse error'}).`);
    }
  }

  const assets = collectAssets(theme, view);
  const missingAssets = assets.filter((asset) => !files.has(asset.path));
  add('asset-files', 'Bundled image assets', missingAssets.length === 0, missingAssets.length ? `Missing bundled files: ${missingAssets.map((asset) => asset.path).join(', ')}` : `${assets.length} image asset${assets.length === 1 ? '' : 's'} copied with relative paths.`);

  const manifestAssets = manifest.assets ?? [];
  const badManifestAssets = manifestAssets.filter((asset) => !files.has(asset.path));
  add('asset-manifest', 'Manifest asset paths', badManifestAssets.length === 0, badManifestAssets.length ? `Manifest paths not found: ${badManifestAssets.map((asset) => asset.path).join(', ')}` : `${manifestAssets.length} manifest asset entries resolve to files.`);

  const rendererHtml = await readZipText(zip, 'renderer/index.html');
  add('renderer-dependency', 'Renderer dependency', Boolean(rendererHtml?.includes('renderer.js')), rendererHtml?.includes('renderer.js') ? 'index.html loads renderer.js.' : 'index.html does not load renderer.js.');

  const sampleRaw = await readZipText(zip, 'data/sample-match.json');
  if (sampleRaw) {
    try {
      const sample = JSON.parse(sampleRaw) as MatchState;
      add('sample-json', 'Sample match JSON', Boolean(sample.teams?.length && sample.innings?.length), sample.teams?.length ? `${sample.teams[0].shortName} vs ${sample.teams[1].shortName} · ${sample.format}.` : 'Sample match is incomplete.');
    } catch (error) {
      add('sample-json', 'Sample match JSON', false, `sample-match.json is not valid JSON (${error instanceof Error ? error.message : 'parse error'}).`);
    }
  }

  const failed = checks.filter((check) => !check.ok && check.level === 'error');
  const errors = [
    ...base.errors,
    ...failed.map((check) => ({ level: 'error' as const, code: `PACKAGE_${check.id.toUpperCase()}`, message: check.detail })),
  ];
  return {
    ...base,
    ok: base.ok && failed.length === 0,
    errors,
    checks,
  };
}

export async function buildThemePackage(theme: Theme, match: MatchState): Promise<ExportResult> {
  const baseValidation = validateTheme(theme);
  const view = buildMatchView(match) as Record<string, unknown>;
  const assets = collectAssets(theme, view);
  const manifest = buildManifest(theme, match);
  manifest.assets = assets.map((a, i) => ({    id: `asset-${i + 1}`,
    path: a.path,
    kind: 'image',
    license: 'Original — bundled with package',
  }));

  const zip = new JSZip();
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  zip.file('theme.json', JSON.stringify(theme, null, 2));
  zip.file('animations/animations.json', JSON.stringify(
    theme.graphics.map((g) => {
      const outTracks = g.animations.filter((track) => track.keyframes.some((frame) => frame.time > 0.8 && frame.props.opacity === 0));
      return {
        graphic: g.key,
        behavior: graphicBehavior(g),
        fps: g.fps,
        duration: g.duration,
        repeat: 0,
        loop: false,
        entranceTracks: g.animations.length - outTracks.length,
        exitTracks: outTracks.length,
        tracks: g.animations,
      };
    }),
    null,
    2,
  ));
  zip.file('components/components.json', JSON.stringify(
    theme.graphics.map((g) => ({
      graphic: g.key,
      name: g.name,
      reusable: true,
      components: g.elements
        .filter((element) => Boolean(element.role) || /panel|team|score|player|logo|stat|title|row|accent|line/i.test(element.name))
        .map((element) => ({ id: element.id, name: element.name, role: element.role ?? 'element', type: element.type })),
      elements: g.elements,
    })),
    null,
    2,
  ));
  zip.file('data/sample-match.json', JSON.stringify(match, null, 2));

  const graphicsFolder = zip.folder('graphics');
  theme.graphics.forEach((g) => {
    const folder = graphicsFolder?.folder(g.key);
    folder?.file(`${g.key}.json`, JSON.stringify(g, null, 2));
    folder?.file('README.md', `# ${g.name}\n\n${g.elements.length} editable layers · ${g.animations.length} motion tracks · ${g.width}×${g.height} · ${g.fps} fps.\n\nURL: \`?graphic=${g.key}\`\n`);
  });

  const assetFolder = zip.folder('assets');
  assetFolder?.file('README.md', 'Bundled placeholder crests, portraits and backgrounds are original Cricket Motion Studio artwork. Replace with licensed team and player assets before commercial broadcast.\n');
  assets.forEach((a) => {
    const decoded = dataUrlPayload(a.src);
    zip.file(a.path, decoded.payload, { base64: decoded.base64 });
  });
  zip.file('assets/fonts/README.md', 'Fonts are loaded from Google Fonts in the renderer for preview convenience. For offline broadcast, self-host the licensed font files referenced in manifest.json.\n');
  zip.file('assets/logos/README.md', 'Team crests are bundled as SVG inside assets/images. Verify rights before using real team marks.\n');
  zip.file('assets/portraits/README.md', 'Player portraits are bundled under assets/images when the package contains raster assets. Replace with licensed player photography before commercial broadcast.\n');
  zip.file('assets/backgrounds/README.md', 'Reconstructed backgrounds are editable layers, not flattened screenshots. Bundled textures may live in assets/images.\n');

  const cover = coverSvg(theme, view);
  zip.file('preview/cover.svg', cover);
  zip.file('preview/README.md', 'Replace cover.svg or add production screenshots here. Preview uploads accept PNG/WebP/JPG.\n');

  zip.file('renderer/index.html', `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${theme.name.replace(/</g, '')} — Cricket Motion Studio Package</title>
<link rel="preconnect" href="https://fonts.googleapis.com"/>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
<link href="https://fonts.googleapis.com/css2?family=Anton&family=Barlow+Condensed:wght@400;500;600;700&family=Barlow:wght@400;500;600;700&family=Bebas+Neue&family=Chakra+Petch:wght@400;500;600;700&family=Cinzel:wght@400;500;600;700&family=Orbitron:wght@400;500;600;700&family=Sora:wght@300;400;500;600;700&display=swap" rel="stylesheet"/>
<style>
  html,body{margin:0;width:100%;height:100%;background:transparent;overflow:hidden}
  #stage{position:absolute;left:0;top:0;overflow:hidden}
  .cms-loop{transform-origin:center center;will-change:transform,filter}
  @keyframes cms-loop-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}
  @keyframes cms-loop-fade{0%,100%{opacity:.45}50%{opacity:1}}
  @keyframes cms-loop-cinematic{0%,100%{transform:scale(1);filter:brightness(1)}50%{transform:scale(1.04);filter:brightness(1.1)}}
  @keyframes cms-loop-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-9px)}}
  @keyframes cms-loop-breathe{0%,100%{transform:scale(1);filter:brightness(1)}50%{transform:scale(1.035);filter:brightness(1.16)}}
  @keyframes cms-loop-rotate{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
  @keyframes cms-loop-swing{0%,100%{transform:rotate(-3deg)}50%{transform:rotate(3deg)}}
  @keyframes cms-loop-drift{0%,100%{transform:translate(0,0)}25%{transform:translate(5px,-5px)}50%{transform:translate(0,-9px)}75%{transform:translate(-5px,-5px)}}
  @keyframes cms-loop-shimmer{0%,100%{filter:brightness(1)}45%{filter:brightness(1.38)}60%{filter:brightness(1.12)}}
  @keyframes cms-loop-scan{0%,100%{transform:translateX(-2.5%)}50%{transform:translateX(2.5%)}}
  @media (prefers-reduced-motion:reduce){.cms-loop{animation:none !important}}
</style>
</head>
<body>
<div id="stage"></div>
<script src="./renderer.js"></script>
</body>
</html>`);
  zip.file('renderer/renderer.js', standaloneRenderer(theme, view));
  zip.file('README.md', `# ${theme.name}

A complete cricket broadcast graphics package exported from **Cricket Motion Studio**.

- Package: \`${theme.id}\`
- Version: \`${theme.version}\`
- Author: ${theme.author}
- License: ${theme.license}
- Dimensions: 1920 × 1080 (16:9), transparent output
- Graphics: ${theme.graphics.length}
- Editable layers: ${theme.graphics.reduce((n, g) => n + g.elements.length, 0)}
- Motion tracks: ${theme.graphics.reduce((n, g) => n + g.animations.length, 0)}

## Open the package

1. Serve this folder over HTTP (recommended): \`npx serve .\` or any static server.
2. Open \`renderer/index.html?graphic=scoreboard\`.
3. Add the URL as an **OBS Browser Source** at 1920×1080. The page background is transparent.
4. Change graphic with \`?graphic=event-six\`, \`?graphic=points-table\`, etc.
5. Each graphic plays once and stops. Press ← / → to cycle graphics, R to replay, or send \`postMessage({type:'cms:show',graphic:'event-wicket'})\`. Add \`?loop=1\` only for intentional ambient previews.
6. Overlay accents, panels and glows follow the two team colours in the match data. White and very dark kits are contrast-adjusted automatically so text stays readable.
7. Each graphic carries a \`behavior\` field in \`animations/animations.json\`: \`one-shot\` plays its entrance, holds, then clears; \`persistent\` holds on screen until hidden or replaced.
8. Any layer can carry an \`loop\` object, for example \`{"kind":"pulse","duration":2.4}\`, which keeps animating for as long as the layer is visible. Supported kinds: \`pulse\`, \`float\`, \`breathe\`, \`rotate\`, \`swing\`, \`drift\`, \`shimmer\`, \`scan\`. The studio respects \`prefers-reduced-motion\`.

## Files

- \`manifest.json\` — stable package manifest (schema 1.0)
- \`theme.json\` — complete theme document
- \`graphics/\` — one JSON file per graphic
- \`animations/animations.json\` — all keyframe tracks
- \`components/components.json\` — editable element trees
- \`assets/\` — bundled images and font notes
- \`data/sample-match.json\` — synthetic match data used by the renderer
- \`preview/cover.svg\` — package cover
- \`renderer/\` — standalone HTML/CSS/JS renderer, no editor required

## Data contract

Bindings use dot paths into the match view, for example \`home.score\`, \`match.required\`, \`batter.runs\`, \`event.title\`. The renderer resolves \`{token}\` text in any text layer and supports complete-value bindings through \`bind\`.

${theme.tags.includes('reconstruction') ? `## Reference reconstruction

This theme was generated from uploaded broadcast reference imagery. The source image is **not** embedded as a broadcast layer. Palette, panel geometry, region hierarchy and shape language were analysed, then rebuilt as editable HTML/SVG layers. Text remains bound to cricket data unless it was explicitly corrected in Design Studio. Every inferred property is documented in the generator session and remains editable.

` : ''}## Licensing

${theme.license}. Bundled crests, portraits and teams are original placeholder artwork and are not official marks. Verify all third-party assets before broadcast.
`);

  const validation = await validatePackageArchive(zip, theme, manifest, view, baseValidation);
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  return {
    blob,
    filename: `${slugify(theme.name)}-${theme.version}.zip`,
    manifest,
    size: blob.size,
    validation,
  };
}

export async function downloadThemePackage(theme: Theme, match: MatchState): Promise<ExportResult> {
  const result = await buildThemePackage(theme, match);
  downloadBlob(result.blob, result.filename);
  return result;
}

export interface ImportResult {
  theme: Theme;
  manifest?: Manifest;
  match?: MatchState;
  validation: ValidationResult;
  fileCount: number;
}

export async function importThemePackage(file: File): Promise<ImportResult> {
  const zip = await JSZip.loadAsync(file);
  const manifestFile = zip.file('manifest.json');
  const themeFile = zip.file('theme.json');
  const errors: ValidationResult['errors'] = [];
  let manifest: Manifest | undefined;
  if (manifestFile) {
    const raw = JSON.parse(await manifestFile.async('string'));
    const result = validateManifest(raw);
    if (!result.ok) errors.push(...result.errors);
    manifest = result.manifest;
  } else {
    errors.push({ level: 'error', code: 'MANIFEST_MISSING', message: 'manifest.json is missing from the ZIP root.' });
  }

  let theme: Theme | undefined;
  if (themeFile) {
    theme = JSON.parse(await themeFile.async('string')) as Theme;
  } else {
    const graphics = await Promise.all(
      Object.keys(zip.files)
        .filter((p) => /^graphics\/.+\/.+\.json$/.test(p))
        .map(async (p) => JSON.parse(await zip.file(p)!.async('string')) as Theme['graphics'][number]),
    );
    if (graphics.length) {
      theme = {
        id: manifest?.id ?? `theme-import-${Date.now()}`,
        slug: slugify(manifest?.name ?? `imported-${Date.now()}`),
        name: manifest?.name ?? 'Imported theme',
        tagline: 'Imported package',
        description: manifest?.description ?? '',
        author: manifest?.author ?? 'Unknown',
        version: manifest?.version ?? '1.0.0',
        license: manifest?.license ?? 'Commercial',
        price: manifest?.price ?? 0,
        status: 'draft',
        archetype: 'neon',
        palette: { bg: '#070b12', bgAlt: '#0e1620', ink: '#f2f6fa', muted: '#8b98a8', accent: '#22d3ee', accent2: '#ff7a1a', line: '#22303d', glow: '#22d3ee' },
        fonts: { display: 'Chakra Petch', body: 'Barlow', numeric: 'Chakra Petch' },
        tags: manifest?.tags ?? ['imported'],
        graphics,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    }
  }

  let match: MatchState | undefined;
  const sample = zip.file('data/sample-match.json');
  if (sample) {
    try {
      match = JSON.parse(await sample.async('string')) as MatchState;
    } catch {
      /* optional */
    }
  }

  if (!theme) {
    errors.push({ level: 'error', code: 'THEME_MISSING', message: 'theme.json and graphics/*/*.json are both missing.' });
    return {
      theme: {} as Theme,
      manifest,
      match,
      validation: { ok: false, errors, warnings: [], info: [] },
      fileCount: Object.keys(zip.files).length,
    };
  }

  const themeValidation = validateTheme(theme);
  const allErrors = [...errors, ...themeValidation.errors];
  return {
    theme,
    manifest,
    match,
    validation: {
      ok: allErrors.length === 0,
      errors: allErrors,
      warnings: themeValidation.warnings,
      info: [
        ...themeValidation.info,
        { level: 'info', code: 'ZIP_FILES', message: `${Object.keys(zip.files).length} files read from ${file.name} (${bytes(file.size)}).` },
      ],
    },
    fileCount: Object.keys(zip.files).length,
  };
}
