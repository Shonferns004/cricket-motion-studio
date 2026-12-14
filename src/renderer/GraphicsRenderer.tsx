import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import type { AnimProps, EntityPalette, Graphic, Paint, SceneElement } from '@/domain/types';
import { animatedPropsAt } from '@/domain/animations';
import { playbackDuration } from '@/domain/motion';
import { applyPersistentBehavior, graphicBehavior } from '@/domain/motion';
import { applyTeamPalette } from '@/domain/teamTheme';
import { resolveTemplate } from '@/lib/utils';
import { resolveBind } from '@/domain/match';

/* ------------------------------------------------------------------ */
/* Paint + style helpers                                               */
/* ------------------------------------------------------------------ */

export function resolveColor(value: string | undefined, data: unknown): string {
  if (!value) return 'transparent';
  return resolveTemplate(value, data);
}

/** Relative luminance (0-1) for hex colours; null for tokens/gradients/rgba. */
export function hexLuminance(color: string | undefined): number | null {
  if (!color) return null;
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (!match) return null;
  let hex = match[1];
  if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/** Pick dark or light text so a chip stays readable on its own fill. */
export function contrastInk(background: string | undefined): string {
  const lum = hexLuminance(background);
  return lum != null && lum > 0.66 ? '#0f172a' : '#ffffff';
}

export function paintToCss(paint: Paint | undefined | null, data: unknown): string | undefined {
  if (!paint) return undefined;
  if (paint.type === 'solid') return resolveColor(paint.color, data);
  const stops = [...paint.stops]
    .sort((a, b) => a.position - b.position)
    .map((s) => `${resolveColor(s.color, data)} ${(s.position * 100).toFixed(2)}%`)
    .join(', ');
  if (paint.type === 'linear') return `linear-gradient(${paint.angle}deg, ${stops})`;
  return `radial-gradient(circle at 50% 50%, ${stops})`;
}

/**
 * SVG `<fill>` does not understand CSS gradients, so vector layers need real
 * SVG paint servers. Returns the fill value plus an optional <defs> node.
 */
function paintToSvg(paint: Paint | undefined | null, data: unknown, id: string): { fill: string; def?: React.ReactNode } {
  if (!paint) return { fill: 'none' };
  if (paint.type === 'solid') return { fill: resolveColor(paint.color, data) };
  const stops = [...paint.stops]
    .sort((a, b) => a.position - b.position)
    .map((stop) => (
      <stop key={stop.id} offset={`${(stop.position * 100).toFixed(2)}%`} stopColor={resolveColor(stop.color, data)} />
    ));
  if (paint.type === 'linear') {
    // CSS angles point up at 0deg; convert to an objectBoundingBox gradient line.
    const radians = (paint.angle * Math.PI) / 180;
    const dx = Math.sin(radians) / 2;
    const dy = Math.cos(radians) / 2;
    return {
      fill: `url(#${id})`,
      def: (
        <linearGradient id={id} x1={0.5 - dx} y1={0.5 + dy} x2={0.5 + dx} y2={0.5 - dy}>
          {stops}
        </linearGradient>
      ),
    };
  }
  return {
    fill: `url(#${id})`,
    def: (
      <radialGradient id={id} cx={0.5} cy={0.5} r={0.5}>
        {stops}
      </radialGradient>
    ),
  };
}

function boxShadow(el: SceneElement, data: unknown): string | undefined {
  const parts: string[] = [];
  const { shadow, glow, strokes } = el.style;
  if (glow) parts.push(`0 0 ${glow.blur}px ${resolveColor(glow.color, data)}`);
  if (shadow) parts.push(`${shadow.x}px ${shadow.y}px ${shadow.blur}px ${shadow.spread}px ${resolveColor(shadow.color, data)}`);
  (strokes ?? []).slice(1).forEach((s) => {
    parts.push(`inset 0 0 0 ${s.width}px ${resolveColor(s.color, data)}`);
  });
  return parts.length ? parts.join(', ') : undefined;
}

function radiusOf(el: SceneElement): string | undefined {
  const r = el.style.radii;
  if (!r) return el.type === 'circle' || el.type === 'ellipse' ? '50%' : undefined;
  if (el.type === 'circle' || el.type === 'ellipse') return '50%';
  return `${r[0]}px ${r[1]}px ${r[2]}px ${r[3]}px`;
}

export function elementText(el: SceneElement, data: unknown): string {
  const bound = el.bind ? resolveBind(data, el.bind) : undefined;
  if (bound != null && typeof bound !== 'object') return String(bound);
  return resolveTemplate(el.text ?? '', data);
}

export function elementSrc(el: SceneElement, data: unknown): string {
  const bound = el.bind ? resolveBind(data, el.bind) : undefined;
  if (typeof bound === 'string' && bound) return bound;
  return resolveTemplate(el.src ?? '', data);
}

/* ------------------------------------------------------------------ */
/* Element renderer                                                    */
/* ------------------------------------------------------------------ */

interface RenderCtx {
  data: unknown;
  anim: Record<string, AnimProps>;
  mode: 'edit' | 'preview' | 'output';
  time: number;
  selectedIds?: string[];
  hiddenIds?: Set<string>;
  palette?: EntityPalette;
  ignoreClips?: boolean;
}

function AnimatedWrap({
  el,
  ctx,
  children,
  extra,
  z,
}: {
  el: SceneElement;
  ctx: RenderCtx;
  children: React.ReactNode;
  extra?: React.CSSProperties;
  z: number;
}) {
  const anim = ctx.anim[el.id] ?? {};
  const x = anim.x ?? el.x;
  const y = anim.y ?? el.y;
  const rotation = anim.rotation ?? el.rotation;
  const scale = anim.scale ?? 1;
  const scaleX = (anim.scaleX ?? scale) * (el.scaleX ?? 1);
  const scaleY = (anim.scaleY ?? scale) * (el.scaleY ?? 1);
  const skewX = anim.skewX ?? el.skewX ?? 0;
  const skewY = anim.skewY ?? el.skewY ?? 0;
  const opacity = (el.opacity ?? 1) * (anim.opacity ?? 1);
  const w = anim.w ?? el.w;
  const h = anim.h ?? el.h;
  const blur = (el.style.blur ?? 0) + (anim.blur ?? 0);
  const style: React.CSSProperties = {
    position: 'absolute',
    left: 0,
    top: 0,
    width: w,
    height: h,
    transform: `translate3d(${x}px, ${y}px, 0) rotate(${rotation}deg) skew(${skewX}deg, ${skewY}deg) scale(${scaleX}, ${scaleY})`,
    transformOrigin: `${(el.anchorX ?? 0.5) * 100}% ${(el.anchorY ?? 0.5) * 100}%`,
    opacity,
    filter: blur ? `blur(${blur}px)` : undefined,
    mixBlendMode: (el.style.blendMode as React.CSSProperties['mixBlendMode']) ?? undefined,
    zIndex: el.zIndex ?? z,
    pointerEvents: ctx.mode === 'edit' ? 'auto' : 'none',
    ...extra,
  };
  if (!el.visible) return null;
  if (el.showIf && ctx.mode !== 'edit') {
    const v = resolveBind(ctx.data, el.showIf);
    if (v == null || v === false || v === 0 || v === '' || v === 'false' || v === '0') return null;
  }
  if (ctx.hiddenIds?.has(el.id)) return null;
  const loop = el.loop?.kind ? el.loop : null;
  return (
    <div
      style={style}
      data-element-id={el.id}
      data-element-name={el.name}
      data-role={el.role}
      className={ctx.mode === 'edit' ? 'cms-element' : undefined}
    >
      {loop ? (
        <div
          className={`cms-loop cms-loop-${loop.kind}`}
          style={{
            position: 'relative',
            width: '100%',
            height: '100%',
            animationDuration: `${Math.max(0.4, loop.duration) || 3}s`,
            animationName: `cms-loop-${loop.kind}`,
            animationIterationCount: 'infinite',
            animationTimingFunction: loop.kind === 'rotate' ? 'linear' : 'ease-in-out',
          }}
        >
          {children}
        </div>
      ) : (
        children
      )}
    </div>
  );
}

function Strokes({ el, data }: { el: SceneElement; data: unknown }) {
  const first = el.style.strokes?.[0];
  if (!first) return null;
  return (
    <>
      {el.style.strokes?.slice(1).map((s) => (
        <span
          key={s.id}
          className="pointer-events-none absolute rounded-[inherit]"
          style={{ inset: 0, boxShadow: `inset 0 0 0 ${s.width}px ${resolveColor(s.color, data)}`, opacity: s.opacity ?? 1 }}
        />
      ))}
    </>
  );
}

function PaintLayer({ el, data, children }: { el: SceneElement; data: unknown; children?: React.ReactNode }) {
  const radius = radiusOf(el);
  const border = el.style.strokes?.[0];
  return (
    <div
      className="absolute inset-0 overflow-hidden"
      style={{
        background: paintToCss(el.style.fill, data),
        borderRadius: radius,
        border: border ? `${border.width}px solid ${resolveColor(border.color, data)}` : undefined,
        borderColor: border ? resolveColor(border.color, data) : undefined,
        borderStyle: border ? 'solid' : undefined,
        boxShadow: boxShadow(el, data),
        clipPath: el.style.clipPath,
        backdropFilter: el.style.backdropBlur ? `blur(${el.style.backdropBlur}px)` : undefined,
      }}
    >
      {children}
    </div>
  );
}

function ThisOverRow({ el, ctx }: { el: SceneElement; ctx: RenderCtx }) {
  const cfg = el.over ?? {};
  const live = Array.isArray((ctx.data as Record<string, unknown> | null)?.thisOver)
    ? ((ctx.data as Record<string, unknown>).thisOver as unknown[]).map((ball) => String(ball))
    : null;
  const balls = live ?? (ctx.mode === 'output' ? [] : ['1', '4', '•', '6']);
  if (!balls.length) return null;

  const max = Math.max(1, Math.min(10, Math.round(cfg.max ?? 6)));
  const size = Math.max(10, Math.min(56, Math.round(cfg.size ?? 18)));
  const gap = Math.max(0, Math.min(24, Math.round(cfg.gap ?? 6)));
  const shown = balls.slice(-max);
  const align = cfg.align ?? 'left';
  const pick = (value: string | undefined, fallback: string) => (value ? resolveColor(value, ctx.data) : fallback);
  const accent = pick(cfg.boundaryColor, ctx.palette?.accent ?? '#cf4324');
  const wicket = pick(cfg.wicketColor, '#c81d33');
  const extra = pick(cfg.extraColor, '#e8a317');
  const panelBase = resolveColor(ctx.palette?.bgAlt ?? ctx.palette?.bg ?? '#0b0d12', ctx.data);
  const panelLight = (hexLuminance(panelBase) ?? 0) > 0.62;
  const chipColor = pick(cfg.chipColor, panelLight ? '#E2E8F0' : '#3A4150');
  const chipInk = pick(cfg.chipInk, panelLight ? '#0F172A' : '#FFFFFF');
  const chipBorder = /^#[0-9a-f]{6}$/i.test(chipInk) ? `${chipInk}40` : chipInk;

  const classify = (ball: string) => {
    if (/^w$/i.test(ball)) return 'wicket';
    if (/^[46]$/.test(ball)) return 'boundary';
    if (/^(wd|nb|b|lb|\d+(wd|nb|b|lb))$/i.test(ball)) return 'extra';
    if (ball === '•' || ball === '0' || /^dot$/i.test(ball)) return 'dot';
    return 'normal';
  };

  return (
    <div
      className="flex h-full w-full flex-col justify-center gap-1"
      style={{
        alignItems: align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start',
        opacity: el.style.opacity,
      }}
    >
      {cfg.showLabel && (
        <span
          style={{
            fontSize: Math.max(8, Math.round(size * 0.52)),
            fontWeight: 600,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: ctx.palette?.muted ? resolveColor(ctx.palette.muted, ctx.data) : 'rgba(255,255,255,0.58)',            whiteSpace: 'nowrap',
          }}
        >
          {cfg.label || 'THIS OVER'}
        </span>
      )}
      <div
        style={{
          display: 'flex',
          gap,
          flexWrap: 'nowrap',
          justifyContent: align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start',
          width: '100%',
        }}
      >
        {shown.map((ball, index) => {
          const kind = classify(ball);
          const text = kind === 'dot' ? '' : ball.toUpperCase();
          const background =
            kind === 'boundary' ? accent : kind === 'wicket' ? wicket : kind === 'extra' ? extra : chipColor;
          const color =
            kind === 'extra' ? '#1a1200' : kind === 'normal' || kind === 'dot' ? chipInk : contrastInk(background);
          return (
            <span
              key={`${index}-${ball}`}
              className="cms-over-ball"
              style={{
                width: size,
                height: size,
                flex: `0 0 ${size}px`,
                borderRadius: '50%',
                display: 'grid',
                placeItems: 'center',
                background,
                color,
                border: kind === 'normal' || kind === 'dot' ? `1px solid ${chipBorder}` : '1px solid transparent',
                fontFamily: '"Barlow Condensed", "Barlow", sans-serif',
                fontSize: Math.max(8, Math.round(size * 0.54)),
                fontWeight: 700,
                lineHeight: 1,
                fontVariantNumeric: 'tabular-nums',
                boxSizing: 'border-box',
              }}
              title={kind === 'dot' ? 'Dot ball' : text}
            >
              {kind === 'dot' ? (
                <span style={{ width: Math.max(3, size * 0.22), height: Math.max(3, size * 0.22), borderRadius: '50%', background: color, opacity: 0.9 }} />
              ) : (
                text
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function ElementView({ el, ctx, z = 1 }: { el: SceneElement; ctx: RenderCtx; z?: number }) {
  const data = ctx.data;
  const text = elementText(el, data);
  const paintId = `paint-${useId().replace(/:/g, '')}`;

  if (!ctx.ignoreClips && el.clip && (ctx.time < el.clip.start - 0.0001 || ctx.time >= el.clip.end - 0.0001)) return null;

  if (el.type === 'group') {
    return (
      <AnimatedWrap el={el} ctx={ctx} z={z}>
        <div className="relative h-full w-full" style={{ opacity: el.style.opacity, overflow: el.style.clipPath ? 'hidden' : 'visible', clipPath: el.style.clipPath }}>
          {(el.children ?? []).map((child, i) => (
            <ElementView key={child.id} el={child} ctx={ctx} z={i + 1} />
          ))}
        </div>
      </AnimatedWrap>
    );
  }

  if (el.type === 'this-over') {
    return (
      <AnimatedWrap el={el} ctx={ctx} z={z}>
        <ThisOverRow el={el} ctx={ctx} />
      </AnimatedWrap>
    );
  }

  if (el.type === 'text') {
    const align = el.style.textAlign ?? 'left';
    const padding = el.style.padding ?? [0, 0, 0, 0];
    const inner = (
      <div
        className="flex h-full w-full"
        style={{
          padding: `${padding[0]}px ${padding[1]}px ${padding[2]}px ${padding[3]}px`,
          alignItems: 'center',
          justifyContent: align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start',
          textAlign: align,
        }}
      >
        <span
          style={{
            fontFamily: el.style.fontFamily ? `"${el.style.fontFamily}", sans-serif` : undefined,
            fontSize: el.style.fontSize,
            fontWeight: el.style.fontWeight,
            fontStyle: el.style.fontStyle,
            color: resolveColor(el.style.color, data),
            lineHeight: el.style.lineHeight,
            letterSpacing: el.style.letterSpacing != null ? `${el.style.letterSpacing}px` : undefined,
            textTransform: el.style.textTransform,
            textShadow: el.style.textShadow,
            whiteSpace: el.style.whiteSpace ?? 'pre-wrap',
            width: '100%',
            overflowWrap: 'break-word',
          }}
        >
          {text}
        </span>
      </div>
    );

    const hasFill = !!el.style.fill;
    return (
      <AnimatedWrap el={el} ctx={ctx} z={z}>
        {hasFill ? (
          <div
            className="relative h-full w-full overflow-hidden"
            style={{
              background: paintToCss(el.style.fill, data),
              borderRadius: radiusOf(el),
              border: el.style.strokes?.[0] ? `${el.style.strokes[0].width}px solid ${resolveColor(el.style.strokes[0].color, data)}` : undefined,
              boxShadow: boxShadow(el, data),
            }}
          >
            {inner}
          </div>
        ) : (
          inner
        )}
      </AnimatedWrap>
    );
  }

  if (el.type === 'image') {
    const src = elementSrc(el, data);
    const fit = /portrait/i.test(el.name) ? 'cover' : 'contain';
    return (
      <AnimatedWrap el={el} ctx={ctx} z={z}>
        <div
          className="relative h-full w-full overflow-hidden"
          style={{
            borderRadius: radiusOf(el),
            border: el.style.strokes?.[0] ? `${el.style.strokes[0].width}px solid ${resolveColor(el.style.strokes[0].color, data)}` : undefined,
            boxShadow: boxShadow(el, data),
            clipPath: el.style.clipPath,
            background: el.style.fill ? paintToCss(el.style.fill, data) : undefined,
          }}
        >
          {src ? (
            <img src={src} alt="" draggable={false} className="h-full w-full select-none" style={{ objectFit: fit }} />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-ink-700/40 text-[10px] text-muted">No image</div>
          )}
        </div>
      </AnimatedWrap>
    );
  }

  if (el.type === 'path' || el.type === 'svg' || el.nodes?.length) {
    const strokes = el.style.strokes?.length
      ? el.style.strokes
      : (el.type === 'path' || el.type === 'svg') && !el.nodes?.length
        ? [{ id: 's', color: '#fff', width: 1 }]
        : [];
    const first = strokes[0];
    const fill = paintToSvg(el.style.fill, data, paintId);
    const shadow = el.style.shadow;
    const filters = [
      el.style.blur ? `blur(${el.style.blur}px)` : null,
      shadow ? `drop-shadow(${shadow.x}px ${shadow.y}px ${shadow.blur}px ${shadow.color})` : null,
    ].filter(Boolean);
    return (
      <AnimatedWrap el={el} ctx={ctx} z={z}>
        <svg
          viewBox={`0 0 ${el.w} ${el.h}`}
          width="100%"
          height="100%"
          preserveAspectRatio="none"
          style={{ overflow: 'visible', filter: filters.length ? filters.join(' ') : undefined }}
        >
          {fill.def && <defs>{fill.def}</defs>}
          <path
            d={el.pathData ?? ''}
            fill={fill.fill}
            stroke={first ? resolveColor(first.color, data) : 'none'}
            strokeWidth={first?.width ?? 0}
            strokeDasharray={first?.dash?.join(' ')}
            strokeOpacity={first?.opacity}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </AnimatedWrap>
    );
  }

  // rect / ellipse / circle / triangle / polygon / line / mask
  const clip = el.type === 'triangle' ? 'polygon(50% 0, 100% 100%, 0 100%)' : el.style.clipPath;
  const radius = el.type === 'circle' || el.type === 'ellipse' ? '50%' : radiusOf(el);
  const first = el.style.strokes?.[0];
  return (
    <AnimatedWrap el={el} ctx={ctx} z={z}>
      <div
        className="relative h-full w-full"
        style={{
          background: paintToCss(el.style.fill, data),
          borderRadius: radius,
          border: first ? `${first.width}px solid ${resolveColor(first.color, data)}` : undefined,
          boxShadow: boxShadow(el, data),
          clipPath: clip,
          overflow: 'hidden',
          backdropFilter: el.style.backdropBlur ? `blur(${el.style.backdropBlur}px)` : undefined,
        }}
      >
        <Strokes el={el} data={data} />
        {el.type === 'mask' && (el.children ?? []).map((child, i) => <ElementView key={child.id} el={child} ctx={ctx} z={i + 1} />)}
      </div>
    </AnimatedWrap>
  );
}

/* ------------------------------------------------------------------ */
/* Stage                                                               */
/* ------------------------------------------------------------------ */

export interface GraphicStageProps {
  graphic: Graphic;
  data: unknown;
  time?: number;
  playing?: boolean;
  loop?: boolean;
  mode?: 'edit' | 'preview' | 'output';
  onTime?: (time: number) => void;
  onComplete?: () => void;
  playKey?: number;
  selectedIds?: string[];
  hiddenIds?: Set<string>;
  className?: string;
  style?: React.CSSProperties;
  reducedMotion?: boolean;
  /** Base theme palette. When present, the stage follows the live team colours. */
  palette?: EntityPalette;
  /** Play only these element tracks, for a quick per-layer animation preview. */
  soloPreview?: { ids: string[]; time: number } | null;
}

export function GraphicStage({
  graphic,
  data,
  time = 0,
  playing = false,
  loop = false,
  mode = 'preview',
  onTime,
  onComplete,
  playKey = 0,
  selectedIds,
  hiddenIds,
  className,
  style,
  reducedMotion,
  palette,
  soloPreview,
}: GraphicStageProps) {
  const effective = useMemo(
    () => (graphicBehavior(graphic) === 'persistent' ? applyPersistentBehavior(graphic) : graphic),
    [graphic],
  );
  const duration = playbackDuration(effective);
  const themed = useMemo(
    () => (palette ? applyTeamPalette(effective, palette, data) : effective),
    [effective, palette, data],
  );
  const [frame, setFrame] = useState(time);
  const tweenRef = useRef<gsap.core.Tween | null>(null);
  const onTimeRef = useRef(onTime);
  const onCompleteRef = useRef(onComplete);
  onTimeRef.current = onTime;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!playing) {
      setFrame(time);
      return;
    }
    const prefersReduced = reducedMotion ?? window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setFrame(duration);
      onTimeRef.current?.(duration);
      if (!loop) onCompleteRef.current?.();
      return;
    }
    const proxy = { t: 0 };
    setFrame(0);
    onTimeRef.current?.(0);
    const tween = gsap.to(proxy, {
      t: duration,
      duration,
      ease: 'none',
      repeat: loop ? -1 : 0,
      onUpdate: () => {
        setFrame(proxy.t);
        onTimeRef.current?.(proxy.t);
      },
      onComplete: () => {
        if (!loop) onCompleteRef.current?.();
      },
    });
    tweenRef.current = tween;
    return () => {
      tween.kill();
      tweenRef.current = null;
    };
  }, [playing, duration, loop, playKey, effective.id, effective.animations, reducedMotion]);

  const baseTime = playing ? frame : time;
  const soloMap = soloPreview ? animatedPropsAt(effective, soloPreview.time) : null;
  const anim = soloPreview && soloMap
    ? Object.fromEntries(soloPreview.ids.map((id) => [id, soloMap[id] ?? {}]))
    : animatedPropsAt(effective, baseTime);
  const ctx: RenderCtx = {
    data,
    anim,
    mode,
    time: soloPreview ? soloPreview.time : baseTime,
    selectedIds,
    hiddenIds,
    palette,
    ignoreClips: soloPreview ? true : graphicBehavior(effective) === 'persistent',
  };

  return (
    <div
      className={className}
      style={{
        width: graphic.width,
        height: graphic.height,
        position: 'relative',
        overflow: 'hidden',
        background: paintToCss(themed.background, data),
        ...style,
      }}
    >
      {themed.elements.map((el, i) => (
        <ElementView key={el.id} el={el} ctx={ctx} z={i + 1} />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Scaled preview                                                      */
/* ------------------------------------------------------------------ */

export function ScaledStage({
  graphic,
  data,
  playing = false,
  loop = false,
  mode = 'preview',
  className,
  playKey,
  reducedMotion,
  time,
  onComplete,
  onTime,
  palette,
}: {
  graphic: Graphic;
  data: unknown;
  playing?: boolean;
  loop?: boolean;
  mode?: 'preview' | 'output';
  className?: string;
  playKey?: number;
  reducedMotion?: boolean;
  time?: number;
  onComplete?: () => void;
  onTime?: (time: number) => void;
  palette?: EntityPalette;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.2);
  const effectiveTime = time ?? (playing ? 0 : Math.max(0, playbackDuration(graphic) - 0.6));
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () => {
      const rect = node.getBoundingClientRect();
      setScale(rect.width / graphic.width);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    return () => ro.disconnect();
  }, [graphic.width]);

  return (
    <div ref={ref} className={className} style={{ aspectRatio: `${graphic.width} / ${graphic.height}`, overflow: 'hidden', position: 'relative' }}>
      <div
        style={{
          width: graphic.width,
          height: graphic.height,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          position: 'absolute',
          left: 0,
          top: 0,
        }}
      >
        <GraphicStage graphic={graphic} data={data} playing={playing} loop={loop} mode={mode} playKey={playKey} reducedMotion={reducedMotion} time={effectiveTime} onComplete={onComplete} onTime={onTime} palette={palette} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Broadcast preview backdrop                                          */
/* ------------------------------------------------------------------ */

export function BroadcastBackdrop({ className, tone = 'night' }: { className?: string; tone?: 'night' | 'studio' | 'warm' }) {
  const t = {
    night: {
      sky: ['#02060b', '#071821', '#02070a'],
      light: 'rgba(156, 226, 255, 0.32)',
      beam: 'rgba(120, 198, 232, 0.14)',
      bowlInner: '#0d1b22',
      bowl: '#081219',
      tier: 'rgba(168, 210, 220, 0.12)',
      crowd: 'rgba(150, 196, 210, 0.12)',
      field: ['#1b744c', '#0f5135', '#07291d'],
      fieldGlow: 'rgba(60, 220, 150, 0.20)',
      stripe: 'rgba(220, 255, 235, 0.10)',
      rope: 'rgba(210, 255, 235, 0.34)',
      pitch: ['#cdbb92', '#8e7c58'],
      ribbon: 'rgba(70, 225, 180, 0.6)',
      haze: 'rgba(90, 160, 190, 0.14)',
    },
    studio: {
      sky: ['#070a0e', '#101820', '#05080b'],
      light: 'rgba(220, 236, 255, 0.26)',
      beam: 'rgba(190, 214, 240, 0.11)',
      bowlInner: '#121a22',
      bowl: '#0a1016',
      tier: 'rgba(190, 210, 230, 0.10)',
      crowd: 'rgba(170, 190, 210, 0.10)',
      field: ['#2a6a50', '#1a4534', '#0a2018'],
      fieldGlow: 'rgba(120, 210, 180, 0.14)',
      stripe: 'rgba(240, 255, 250, 0.08)',
      rope: 'rgba(220, 240, 235, 0.26)',
      pitch: ['#c8bda6', '#89806c'],
      ribbon: 'rgba(150, 210, 235, 0.42)',
      haze: 'rgba(150, 175, 200, 0.10)',
    },
    warm: {
      sky: ['#0d0604', '#20100a', '#070302'],
      light: 'rgba(255, 214, 160, 0.30)',
      beam: 'rgba(255, 180, 110, 0.13)',
      bowlInner: '#22130d',
      bowl: '#130a06',
      tier: 'rgba(240, 200, 160, 0.10)',
      crowd: 'rgba(230, 190, 150, 0.10)',
      field: ['#3f6b2e', '#264a1f', '#10240d'],
      fieldGlow: 'rgba(210, 180, 90, 0.16)',
      stripe: 'rgba(255, 245, 210, 0.08)',
      rope: 'rgba(255, 240, 210, 0.26)',
      pitch: ['#d8c49a', '#9a835c'],
      ribbon: 'rgba(255, 190, 110, 0.5)',
      haze: 'rgba(220, 160, 110, 0.12)',
    },
  }[tone];

  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className ?? ''}`}>
      <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, ${t.sky[0]} 0%, ${t.sky[1]} 46%, ${t.sky[2]} 100%)` }} />

      {/* Floodlight bloom */}
      <div className="absolute left-[4%] top-[-16%] h-[64%] w-[38%]" style={{ background: `radial-gradient(closest-side, ${t.light}, transparent 72%)`, filter: 'blur(6px)' }} />
      <div className="absolute right-[4%] top-[-16%] h-[64%] w-[38%]" style={{ background: `radial-gradient(closest-side, ${t.light}, transparent 72%)`, filter: 'blur(6px)' }} />

      {/* Light beams through the haze */}
      <div
        className="absolute left-[8%] top-0 h-[60%] w-[32%] origin-top opacity-70"
        style={{ background: `linear-gradient(180deg, ${t.beam}, transparent 88%)`, clipPath: 'polygon(43% 0, 57% 0, 100% 100%, 0 100%)', transform: 'rotate(-7deg)' }}
      />
      <div
        className="absolute right-[8%] top-0 h-[60%] w-[32%] origin-top opacity-70"
        style={{ background: `linear-gradient(180deg, ${t.beam}, transparent 88%)`, clipPath: 'polygon(43% 0, 57% 0, 100% 100%, 0 100%)', transform: 'rotate(7deg)' }}
      />

      {/* Stadium bowl and crowd tiers */}
      <div
        className="absolute left-1/2 top-[23%] h-[68%] w-[136%] -translate-x-1/2"
        style={{
          borderRadius: '50%',
          background: `radial-gradient(closest-side, ${t.bowlInner} 0 34%, ${t.bowl} 62%, #020508 100%)`,
          boxShadow: 'inset 0 26px 90px rgba(0,0,0,0.8), 0 -18px 70px rgba(0,0,0,0.45)',
        }}
      >
        <div className="absolute inset-[7%] rounded-[50%] border" style={{ borderColor: t.tier }} />
        <div className="absolute inset-[15%] rounded-[50%] border" style={{ borderColor: t.tier, opacity: 0.7 }} />
        <div
          className="absolute inset-[9%] rounded-[50%] opacity-50"
          style={{
            backgroundImage: `radial-gradient(${t.crowd} 1px, transparent 1.6px)`,
            backgroundSize: '5px 4px',
            maskImage: 'radial-gradient(closest-side, transparent 50%, black 66%, transparent 92%)',
          }}
        />
      </div>

      {/* LED ribbon around the boundary */}
      <div
        className="absolute left-1/2 top-[62.5%] h-[1.2%] w-[104%] -translate-x-1/2"
        style={{ background: `linear-gradient(90deg, transparent 0%, ${t.ribbon} 18%, ${t.ribbon} 82%, transparent 100%)`, opacity: 0.55 }}
      />

      {/* Field */}
      <div
        className="absolute left-1/2 bottom-[3%] h-[44%] w-[88%] -translate-x-1/2 overflow-hidden"
        style={{
          borderRadius: '50%',
          background: `radial-gradient(ellipse at 50% 16%, ${t.field[0]} 0%, ${t.field[1]} 54%, ${t.field[2]} 100%)`,
          boxShadow: `inset 0 30px 80px rgba(0,0,0,0.5), 0 -4px 24px ${t.fieldGlow}`,
        }}
      >
        <div
          className="absolute inset-[-10%]"
          style={{
            backgroundImage: `repeating-linear-gradient(84deg, ${t.stripe} 0 3.4%, transparent 3.4% 8.8%)`,
            maskImage: 'radial-gradient(ellipse at 50% 46%, black 20%, transparent 82%)',
            opacity: 0.9,
          }}
        />
        <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at 42% 8%, rgba(255,255,255,0.10), transparent 55%)' }} />
        <div className="absolute inset-[2%] rounded-[50%] border" style={{ borderColor: t.rope }} />
        <div
          className="absolute left-1/2 top-[52%] h-[46%] w-[40%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border"
          style={{ borderColor: 'rgba(255,255,255,0.14)' }}
        />

        {/* Pitch with crease lines, in perspective */}
        <div
          className="absolute bottom-0 left-1/2 h-[48%] w-[13%] -translate-x-1/2"
          style={{
            background: `linear-gradient(180deg, ${t.pitch[0]}, ${t.pitch[1]})`,
            clipPath: 'polygon(16% 0, 84% 0, 100% 100%, 0 100%)',
            boxShadow: '0 0 30px rgba(0,0,0,0.45)',
          }}
        >
          <div className="absolute left-[18%] right-[18%] top-[16%] h-px" style={{ background: 'rgba(255,255,255,0.5)' }} />
          <div className="absolute left-[10%] right-[10%] top-[34%] h-px" style={{ background: 'rgba(255,255,255,0.34)' }} />
          <div className="absolute left-[8%] right-[8%] top-[56%] h-px" style={{ background: 'rgba(255,255,255,0.24)' }} />
        </div>
      </div>

      {/* Haze and vignette */}
      <div className="absolute inset-x-0 top-0 h-[44%]" style={{ background: `linear-gradient(180deg, ${t.haze} 0%, transparent 80%)` }} />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(0,0,0,0.55), transparent 18%, transparent 82%, rgba(0,0,0,0.55)), linear-gradient(0deg, rgba(0,0,0,0.5), transparent 34%, rgba(0,0,0,0.24))',
        }}
      />
      <div className="absolute inset-0" style={{ boxShadow: 'inset 0 0 150px 46px rgba(0,0,0,0.6)' }} />
      <div className="absolute inset-0 opacity-[0.05]" style={{ backgroundImage: 'repeating-linear-gradient(0deg, transparent 0 2px, rgba(255,255,255,0.55) 2px 3px)' }} />
    </div>
  );
}
