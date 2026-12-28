export type ThemePreviewScene = 'light' | 'dark';

export interface ThemePreviewPalette {
  canvas: string;
  /** The lessons, the sidebar and what is selected there or in the tab bar. */
  block: string;
  bar: string;
  barRim: string;
  accent: string;
  ink: string;
  muted: string;
  onInk: string;
}

// Fixed palette tokens rather than the semantic ones, which follow the active theme.
export const themePreviewPalettes: Record<
  ThemePreviewScene,
  ThemePreviewPalette
> = {
  light: {
    canvas: 'fill-white',
    block: 'fill-vapor',
    bar: 'fill-white',
    barRim: 'stroke-smoke',
    accent: 'fill-cobalt',
    ink: 'text-black',
    muted: 'text-steel',
    onInk: 'text-white',
  },
  dark: {
    canvas: 'fill-onyx',
    block: 'fill-mist',
    bar: 'fill-charcoal',
    barRim: 'stroke-mist',
    accent: 'fill-sapphire',
    ink: 'text-white',
    muted: 'text-ash',
    onInk: 'text-onyx',
  },
};
