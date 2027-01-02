import { h, type Component, type FunctionalComponent } from 'vue';
import { createLucideIcon, type LucideProps } from '@lucide/vue';
import paths from '@/assets/sfSymbols.json';

type SymbolName = keyof typeof paths;

interface AppleSymbol extends FunctionalComponent<LucideProps> {
  sfSymbol: SymbolName;
  tabVariant?: Component;
}

const STROKE_WIDTH = 2;

/**
 * An Apple symbol as an icon, and the one a tab bar shows in its place.
 *
 * The drawings are SF Symbols 7 SVG paths from brendanballon/sfsymbols-svg
 * (97cfe993), at the size they have in a font: the box is one em, so symbols
 * differ in size as they do on iOS, and wide ones reach past it
 * (scripts/sf-symbols.py). Lucide supplies sizing, stroke weight, currentColor
 * and accessibility attributes just as on the other platforms. Each keeps its
 * symbol's name, so the system's menus can show it too
 * (src/common/utils/nativeMenu.ts).
 */
export function symbol(name: SymbolName, inTabs?: SymbolName): AppleSymbol {
  const drawing = createLucideIcon({
    name,
    size: 100,
    node: [
      [
        'path',
        {
          d: paths[name],
          fill: 'currentColor',
          stroke: name.endsWith('.fill') ? 'none' : 'currentColor',
        },
      ],
    ],
  });
  // The app thins out Lucide's icons (App.vue); a symbol keeps its own weight.
  const icon: FunctionalComponent<LucideProps> = (props, { slots }) =>
    h(
      drawing,
      { 'stroke-width': STROKE_WIDTH, overflow: 'visible', ...props },
      slots,
    );
  return Object.assign(icon, {
    sfSymbol: name,
    ...(inTabs && { tabVariant: symbol(inTabs) }),
  });
}
