import { describe, expect, it } from 'vitest';
import { toNativeSections, type MenuEntry } from './nativeMenu';

function item(
  target: string,
  details: Partial<Extract<MenuEntry<string>, { kind: 'item' }>> = {},
): MenuEntry<string> {
  return {
    kind: 'item',
    target,
    title: target,
    disabled: false,
    destructive: false,
    representable: true,
    ...details,
  };
}

function submenu(
  title: string,
  entries: MenuEntry<string>[],
  details: { disabled?: boolean } = {},
): MenuEntry<string> {
  return {
    kind: 'submenu',
    title,
    entries,
    disabled: details.disabled ?? false,
    representable: true,
  };
}

const separator: MenuEntry<string> = { kind: 'separator' };
const byTarget = (target: string) => `id-${target}`;

describe('toNativeSections', () => {
  it('splits items into sections at dividers, leaving out empty ones', () => {
    const sections = toNativeSections(
      [
        separator,
        item('edit'),
        item('pin'),
        separator,
        separator,
        item('delete', { destructive: true }),
        separator,
      ],
      byTarget,
    );

    expect(sections).toEqual([
      [
        expect.objectContaining({ id: 'id-edit', title: 'edit' }),
        expect.objectContaining({ id: 'id-pin', title: 'pin' }),
      ],
      [expect.objectContaining({ id: 'id-delete', destructive: true })],
    ]);
  });

  it('carries choices, subtitles and symbols over', () => {
    const sections = toNativeSections(
      [
        item('light', { checked: true, symbol: 'sun.max', subtitle: 'Now' }),
        item('dark', { checked: false, disabled: true }),
      ],
      byTarget,
    );

    expect(sections).toEqual([
      [
        {
          id: 'id-light',
          title: 'light',
          subtitle: 'Now',
          symbol: 'sun.max',
          checked: true,
          disabled: false,
          destructive: false,
        },
        expect.objectContaining({ checked: false, disabled: true }),
      ],
    ]);
  });

  it('nests submenus with their own sections', () => {
    const sections = toNativeSections(
      [submenu('Sort', [item('date'), separator, item('title')])],
      byTarget,
    );

    expect(sections).toEqual([
      [
        {
          title: 'Sort',
          sections: [
            [expect.objectContaining({ id: 'id-date' })],
            [expect.objectContaining({ id: 'id-title' })],
          ],
        },
      ],
    ]);
  });

  it('shows a disabled or empty submenu as an item nothing can pick', () => {
    const sections = toNativeSections(
      [submenu('Move', [item('a')], { disabled: true }), submenu('Copy', [])],
      byTarget,
    );

    expect(sections).toEqual([
      [
        expect.objectContaining({ id: '', title: 'Move', disabled: true }),
        expect.objectContaining({ id: '', title: 'Copy', disabled: true }),
      ],
    ]);
  });

  it('keeps the web menu for content the system menu cannot show', () => {
    expect(
      toNativeSections([item('a'), { kind: 'unsupported' }], byTarget),
    ).toBeNull();
    expect(
      toNativeSections([item('a', { representable: false })], byTarget),
    ).toBeNull();
    expect(
      toNativeSections(
        [submenu('Time', [item('b'), { kind: 'unsupported' }])],
        byTarget,
      ),
    ).toBeNull();
  });

  it('names every picked target once, in order', () => {
    const registered: string[] = [];
    toNativeSections([item('a'), submenu('More', [item('b')])], (target) => {
      registered.push(target);
      return target;
    });

    expect(registered).toEqual(['a', 'b']);
  });
});
