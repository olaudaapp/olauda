/** The template ref of a component whose root element code reads. */
export interface ComponentRootRef {
  $el: HTMLElement | null;
}

/** The template ref of a `BaseMenu`: the element its floating panel is in. */
export interface MenuRef {
  menuEl: HTMLElement | null;
  /** On a phone, the sheet it opens as instead. */
  sheetEl: HTMLElement | null;
}
