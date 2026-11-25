export type MorphActorId =
  | 'math'
  | 'room'
  | 'physics'
  | 'examCheck'
  | 'examTitle'
  | 'examDate'
  | 'homework'
  | 'boardPhoto'
  | 'noteTitle';

export type MorphActorKind = 'text' | 'checkbox' | 'photo';

export interface MorphRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface MorphActorSnapshot {
  id: MorphActorId;
  kind: MorphActorKind;
  srcRect: MorphRect;
  dstRect: MorphRect;
  srcText: string;
  dstText: string;
  /** Exact text matches glide as a single glyph layer without crossfading. */
  exactText: boolean;
  srcFontSize: number;
  dstFontSize: number;
  srcFontWeight: string;
  dstFontWeight: string;
  srcColor: string;
  dstColor: string;
  srcBg: string;
  dstBg: string;
  srcRadius: number;
  dstRadius: number;
  /** Target line-height & class hint for pixel-exact handoff at u = 1. */
  dstLineHeight: string;
  dstFontFamily: string;
  delayMs: number;
  durationMs: number;
  startPoint: Point2D;
  controlPoint: Point2D;
  endPoint: Point2D;
  trailPath: string;
}

export interface MorphChoreographyMeta {
  id: MorphActorId;
  kind: MorphActorKind;
  delayMs: number;
  durationMs: number;
  /** Direction bias (-1..1) that fans flight trajectories cleanly apart. */
  arcBias: number;
}

export const MORPH_CHOREOGRAPHY: readonly MorphChoreographyMeta[] = [
  // Wave 1: Schedule anchors sweep left-ward
  { id: 'math', kind: 'text', delayMs: 30, durationMs: 840, arcBias: -0.95 },
  { id: 'room', kind: 'text', delayMs: 85, durationMs: 820, arcBias: -0.55 },
  { id: 'physics', kind: 'text', delayMs: 165, durationMs: 860, arcBias: -0.7 },
  // Wave 2: Signature user-bubble-to-checkbox orb swoops high & drops cleanly into the socket
  { id: 'examCheck', kind: 'checkbox', delayMs: 75, durationMs: 920, arcBias: -0.82 },
  { id: 'examTitle', kind: 'text', delayMs: 130, durationMs: 840, arcBias: 0.32 },
  { id: 'examDate', kind: 'text', delayMs: 185, durationMs: 820, arcBias: 0.55 },
  { id: 'homework', kind: 'text', delayMs: 225, durationMs: 860, arcBias: -0.25 },
  // Wave 3: Whiteboard photo & note title arc cleanly right-ward
  { id: 'boardPhoto', kind: 'photo', delayMs: 115, durationMs: 940, arcBias: 0.92 },
  { id: 'noteTitle', kind: 'text', delayMs: 245, durationMs: 840, arcBias: 0.65 },
] as const;

export const MORPH_TOTAL_MS = 1360;

/**
 * Exact CSS cubic-bezier solver (Newton-Raphson with bisection fallback),
 * matching After Effects speed-graph curves smoothly on rAF.
 */
export function createCubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const sampleX = (t: number) =>
    ((1 - 3 * x2 + 3 * x1) * t + (3 * x2 - 6 * x1)) * t * t + 3 * x1 * t;
  const sampleY = (t: number) =>
    ((1 - 3 * y2 + 3 * y1) * t + (3 * y2 - 6 * y1)) * t * t + 3 * y1 * t;
  const sampleDerivX = (t: number) =>
    (3 * (1 - 3 * x2 + 3 * x1) * t + 2 * (3 * x2 - 6 * x1)) * t + 3 * x1;

  return (x: number): number => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;

    let t = x;
    for (let i = 0; i < 6; i++) {
      const err = sampleX(t) - x;
      if (Math.abs(err) < 1e-5) return sampleY(t);
      const slope = sampleDerivX(t);
      if (Math.abs(slope) < 1e-6) break;
      t -= err / slope;
    }

    let lo = 0;
    let hi = 1;
    t = x;
    for (let i = 0; i < 12; i++) {
      const curr = sampleX(t);
      if (Math.abs(curr - x) < 1e-5) break;
      if (x > curr) lo = t;
      else hi = t;
      t = (lo + hi) * 0.5;
    }
    return sampleY(t);
  };
}

/** Smooth cinematic flight curve: swift release, silky magnetic lock-in. */
export const easeFlight = createCubicBezier(0.22, 1, 0.36, 1);

/** Snappy S-curve for shape contraction (user bubble -> circular checkbox orb). */
export const easeMorphShape = createCubicBezier(0.42, 0, 0.18, 1);

export function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function quadBezierPoint(p0: Point2D, pc: Point2D, p1: Point2D, t: number): Point2D {
  const inv = 1 - t;
  return {
    x: inv * inv * p0.x + 2 * inv * t * pc.x + t * t * p1.x,
    y: inv * inv * p0.y + 2 * inv * t * pc.y + t * t * p1.y,
  };
}

export function rectCenter(rect: MorphRect): Point2D {
  return {
    x: rect.left + rect.width * 0.5,
    y: rect.top + rect.height * 0.5,
  };
}

/**
 * Computes an elevated quadratic Bezier control point so flying fragments
 * arc gracefully above and around each other instead of sliding in straight lines.
 */
export function buildArcControlPoint(start: Point2D, end: Point2D, arcBias: number): Point2D {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const dist = Math.hypot(dx, dy);
  const midX = (start.x + end.x) * 0.5;
  const midY = (start.y + end.y) * 0.5;

  if (dist < 4) {
    return { x: midX, y: midY - 18 };
  }

  // Lift primarily upward with subtle lateral fan-out proportional to distance.
  const lift = Math.min(82, Math.max(24, dist * 0.22));
  const lateral = Math.min(46, dist * 0.12) * arcBias;
  return {
    x: midX + lateral,
    y: midY - lift,
  };
}

export function buildSvgQuadPath(p0: Point2D, pc: Point2D, p1: Point2D): string {
  return `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} Q ${pc.x.toFixed(1)} ${pc.y.toFixed(1)} ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
}

export function relativeRect(el: HTMLElement, stageRect: DOMRect): MorphRect {
  const rect = el.getBoundingClientRect();
  return {
    left: rect.left - stageRect.left,
    top: rect.top - stageRect.top,
    width: rect.width,
    height: rect.height,
  };
}

export function measureMorphSnapshots(stageEl: HTMLElement): MorphActorSnapshot[] {
  const stageRect = stageEl.getBoundingClientRect();
  const lateralScale = stageRect.width < 640 ? 0.28 : 1;
  const snapshots: MorphActorSnapshot[] = [];

  for (const meta of MORPH_CHOREOGRAPHY) {
    const srcEl = stageEl.querySelector<HTMLElement>(`[data-morph-src="${meta.id}"]`);
    const dstEl = stageEl.querySelector<HTMLElement>(`[data-morph-dst="${meta.id}"]`);
    if (!srcEl || !dstEl) continue;

    const srcRect = relativeRect(srcEl, stageRect);
    const dstRect = relativeRect(dstEl, stageRect);
    const srcStyle = getComputedStyle(srcEl);
    const dstStyle = getComputedStyle(dstEl);

    const srcText = (srcEl.dataset.morphText ?? srcEl.textContent ?? '').trim();
    const dstText = (dstEl.dataset.morphText ?? dstEl.textContent ?? '').trim();
    const startPoint = rectCenter(srcRect);
    const endPoint = rectCenter(dstRect);
    const controlPoint = buildArcControlPoint(startPoint, endPoint, meta.arcBias * lateralScale);

    snapshots.push({
      id: meta.id,
      kind: meta.kind,
      srcRect,
      dstRect,
      srcText,
      dstText,
      exactText: meta.kind === 'text' && srcText === dstText,
      srcFontSize: parseFloat(srcStyle.fontSize) || 14,
      dstFontSize: parseFloat(dstStyle.fontSize) || 14,
      srcFontWeight: srcStyle.fontWeight || '400',
      dstFontWeight: dstStyle.fontWeight || '700',
      srcColor: srcStyle.color,
      dstColor: dstStyle.color,
      srcBg: srcStyle.backgroundColor,
      dstBg: dstStyle.backgroundColor,
      srcRadius: parseFloat(srcStyle.borderRadius) || 0,
      dstRadius: parseFloat(dstStyle.borderRadius) || 0,
      dstLineHeight: dstStyle.lineHeight,
      dstFontFamily: dstStyle.fontFamily,
      delayMs: meta.delayMs,
      durationMs: meta.durationMs,
      startPoint,
      controlPoint,
      endPoint,
      trailPath: buildSvgQuadPath(startPoint, controlPoint, endPoint),
    });
  }

  return snapshots;
}

/**
 * Perceptually smooth color interpolation via native OKLAB color-mix,
 * avoiding manual OKLCH/sRGB parsing while staying 100% theme-aware.
 */
export function mixColor(from: string, to: string, t: number): string {
  const pct = Math.round(clamp01(t) * 1000) / 10;
  if (pct <= 0) return from;
  if (pct >= 100) return to;
  return `color-mix(in oklab, ${to} ${pct}%, ${from})`;
}
