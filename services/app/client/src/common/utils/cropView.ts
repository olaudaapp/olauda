import { clamp } from '@/common/utils/clamp';
import {
  rubberBand,
  SCROLL_EDGE_STIFFNESS,
  unRubberBand,
} from '@/common/utils/gesture';

export interface Point {
  x: number;
  y: number;
}

/**
 * Where a picture lies under the round crop: how far its centre is from the
 * circle's, and how large it is. Lengths are in diameters of the circle, so a
 * view means the same at every size the circle is drawn at, and in the
 * picture cut out in the end.
 */
export interface CropView extends Point {
  zoom: number;
}

/** A picture's size at zoom 1, where its shorter side just spans the circle. */
export interface CropFrame {
  width: number;
  height: number;
}

export const CENTER: Readonly<Point> = { x: 0, y: 0 };
export const WHOLE_PICTURE: Readonly<CropView> = { ...CENTER, zoom: 1 };

/** The side of the square that is cut out, in px. */
export const CROP_OUTPUT_SIZE = 512;

/** How far each output pixel may be stretched from the picture's own. */
const MAX_UPSCALE = 2;
/** Even a small picture zooms in this far, and a large one never further than this. */
const MAX_ZOOM_RANGE = { min: 3, max: 10 } as const;

/** How far a pull past an edge may get, in diameters, and past the zoom's ends, as a share. */
const PAN_PULL = 0.4;
const ZOOM_PULL = 0.5;

export function cropFrame(width: number, height: number): CropFrame {
  const shortSide = Math.min(width, height);
  return { width: width / shortSide, height: height / shortSide };
}

/** How far a picture zooms in before it only gets blurrier. */
export function maxZoomOf(width: number, height: number): number {
  return clamp(
    (Math.min(width, height) / CROP_OUTPUT_SIZE) * MAX_UPSCALE,
    MAX_ZOOM_RANGE.min,
    MAX_ZOOM_RANGE.max,
  );
}

/** How far the picture's centre may be from the circle's while still covering it. */
function panLimits(frame: CropFrame, zoom: number): Point {
  return {
    x: Math.max(0, (frame.width * zoom - 1) / 2),
    y: Math.max(0, (frame.height * zoom - 1) / 2),
  };
}

/** The view at another zoom, with the part of the picture under `focus` staying there. */
export function zoomAround(
  view: CropView,
  zoom: number,
  focus: Point = CENTER,
): CropView {
  const ratio = zoom / view.zoom;
  return {
    x: focus.x - ratio * (focus.x - view.x),
    y: focus.y - ratio * (focus.y - view.y),
    zoom,
  };
}

/** The view closest to this one in which the picture fills the circle. */
export function nearestCovering(
  view: CropView,
  frame: CropFrame,
  maxZoom: number,
  focus: Point = CENTER,
): CropView {
  const zoomed = zoomAround(view, clamp(view.zoom, 1, maxZoom), focus);
  const limits = panLimits(frame, zoomed.zoom);
  return {
    x: clamp(zoomed.x, -limits.x, limits.x),
    y: clamp(zoomed.y, -limits.y, limits.y),
    zoom: zoomed.zoom,
  };
}

type Band = typeof rubberBand;

function bandPast(value: number, limit: number, band: Band): number {
  const inside = clamp(value, -limit, limit);
  return inside + band(value - inside, PAN_PULL, SCROLL_EDGE_STIFFNESS);
}

function bandZoom(zoom: number, maxZoom: number, band: Band): number {
  if (zoom < 1) return 1 - band(1 - zoom, ZOOM_PULL);
  if (zoom > maxZoom)
    return maxZoom * (1 + band(zoom / maxZoom - 1, ZOOM_PULL));
  return zoom;
}

/**
 * What a gesture that asks for `view` gets to see: past the edges of the
 * picture and the ends of the zoom it follows the fingers less and less.
 */
export function resisted(
  view: CropView,
  frame: CropFrame,
  maxZoom: number,
  focus: Point = CENTER,
): CropView {
  const zoom = bandZoom(view.zoom, maxZoom, rubberBand);
  const zoomed = zoomAround(view, zoom, focus);
  const limits = panLimits(frame, zoom);
  return {
    x: bandPast(zoomed.x, limits.x, rubberBand),
    y: bandPast(zoomed.y, limits.y, rubberBand),
    zoom,
  };
}

/** The view a gesture has to ask for to see `view`, so one can pick it up anywhere. */
export function unresisted(
  view: CropView,
  frame: CropFrame,
  maxZoom: number,
): CropView {
  const limits = panLimits(frame, view.zoom);
  const zoom = bandZoom(view.zoom, maxZoom, unRubberBand);
  return zoomAround(
    {
      x: bandPast(view.x, limits.x, unRubberBand),
      y: bandPast(view.y, limits.y, unRubberBand),
      zoom: view.zoom,
    },
    zoom,
  );
}

/** Turns a vector clockwise by a number of quarter turns. */
export function turned({ x, y }: Point, quarterTurns: number): Point {
  switch (((quarterTurns % 4) + 4) % 4) {
    case 1:
      return { x: -y, y: x };
    case 2:
      return { x: -x, y: -y };
    case 3:
      return { x: y, y: -x };
    default:
      return { x, y };
  }
}

/** The zoom as a slider shows it, from 0 to 1: every step enlarges by the same factor. */
export function zoomToSlider(zoom: number, maxZoom: number): number {
  return Math.log(zoom) / Math.log(maxZoom);
}

export function sliderToZoom(position: number, maxZoom: number): number {
  return maxZoom ** position;
}
