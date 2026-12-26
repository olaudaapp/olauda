import { describe, expect, it } from 'vitest';
import {
  cropFrame,
  maxZoomOf,
  nearestCovering,
  resisted,
  sliderToZoom,
  turned,
  unresisted,
  WHOLE_PICTURE,
  zoomAround,
  zoomToSlider,
  type CropView,
} from './cropView';

const MAX_ZOOM = 4;
const landscape = cropFrame(3000, 2000);

function expectView(actual: CropView, expected: CropView) {
  expect(actual.x).toBeCloseTo(expected.x);
  expect(actual.y).toBeCloseTo(expected.y);
  expect(actual.zoom).toBeCloseTo(expected.zoom);
}

/** Whether the picture reaches past the circle on every side. */
function covers({ x, y, zoom }: CropView) {
  const reach = (side: number, offset: number) =>
    (side * zoom) / 2 - Math.abs(offset) >= 0.5 - 1e-9;
  return reach(landscape.width, x) && reach(landscape.height, y);
}

describe('cropFrame', () => {
  it('spans the circle with the shorter side', () => {
    expect(landscape).toEqual({ width: 1.5, height: 1 });
    expect(cropFrame(2000, 3000)).toEqual({ width: 1, height: 1.5 });
  });
});

describe('maxZoomOf', () => {
  it('lets a large picture zoom in further than a small one', () => {
    expect(maxZoomOf(200, 200)).toBe(3);
    expect(maxZoomOf(3000, 1024)).toBe(4);
    expect(maxZoomOf(9000, 9000)).toBe(10);
  });
});

describe('zoomAround', () => {
  it('keeps what is under the focus in place', () => {
    const focus = { x: 0.3, y: -0.2 };
    const before = { x: 0.1, y: 0, zoom: 1.5 };
    const after = zoomAround(before, 3, focus);
    const partUnderFocus = (view: CropView) => ({
      x: (focus.x - view.x) / view.zoom,
      y: (focus.y - view.y) / view.zoom,
    });
    expect(partUnderFocus(after).x).toBeCloseTo(partUnderFocus(before).x);
    expect(partUnderFocus(after).y).toBeCloseTo(partUnderFocus(before).y);
  });
});

describe('nearestCovering', () => {
  it('leaves a view that covers the circle alone', () => {
    const view = { x: 0.2, y: 0, zoom: 1 };
    expectView(nearestCovering(view, landscape, MAX_ZOOM), view);
  });

  it('brings the picture back until it covers the circle', () => {
    expectView(nearestCovering({ x: 2, y: -2, zoom: 1 }, landscape, MAX_ZOOM), {
      x: 0.25,
      y: 0,
      zoom: 1,
    });
  });

  it('covers the circle from anywhere', () => {
    for (const zoom of [0.2, 1, 2.5, 9]) {
      for (const offset of [-3, -0.4, 0, 0.7, 3]) {
        const view = { x: offset, y: -offset, zoom };
        const focus = { x: 0.4, y: 0.1 };
        expect(covers(nearestCovering(view, landscape, MAX_ZOOM, focus))).toBe(
          true,
        );
      }
    }
  });
});

describe('resisted', () => {
  it('follows the fingers exactly while the circle stays covered', () => {
    const view = { x: -0.2, y: 0, zoom: 1 };
    expectView(resisted(view, landscape, MAX_ZOOM), view);
  });

  it('follows a pull past an edge less and less', () => {
    const near = resisted({ x: 0.35, y: 0, zoom: 1 }, landscape, MAX_ZOOM);
    const far = resisted({ x: 5, y: 0, zoom: 1 }, landscape, MAX_ZOOM);
    expect(near.x).toBeGreaterThan(0.25);
    expect(near.x).toBeLessThan(0.35);
    expect(far.x).toBeLessThan(0.25 + 0.4);
  });

  it('is undone where a gesture picks the picture up again', () => {
    for (const asked of [
      { x: 0.8, y: -0.3, zoom: 1.2 },
      { x: 0.1, y: 0, zoom: 2 },
    ]) {
      const seen = resisted(asked, landscape, MAX_ZOOM);
      expectView(unresisted(seen, landscape, MAX_ZOOM), asked);
    }
    const seen = resisted({ x: 0, y: 0, zoom: 6 }, landscape, MAX_ZOOM);
    expect(unresisted(seen, landscape, MAX_ZOOM).zoom).toBeCloseTo(6);
  });
});

describe('turned', () => {
  it('turns clockwise on a screen, where y points down', () => {
    const up = { x: 0, y: -1 };
    expect(turned(up, 1).x).toBeCloseTo(1);
    expect(turned(up, 2).y).toBeCloseTo(1);
    expect(turned(up, -1).x).toBeCloseTo(-1);
  });

  it('is undone by the turn back', () => {
    const point = { x: 0.3, y: -0.7 };
    for (const turns of [0, 1, 2, 3, 7]) {
      expect(turned(turned(point, turns), -turns)).toEqual(point);
    }
  });
});

describe('the zoom slider', () => {
  it('runs from the whole picture to the closest zoom', () => {
    expect(zoomToSlider(WHOLE_PICTURE.zoom, MAX_ZOOM)).toBe(0);
    expect(zoomToSlider(MAX_ZOOM, MAX_ZOOM)).toBe(1);
    expect(sliderToZoom(0.5, MAX_ZOOM)).toBeCloseTo(2);
  });
});
