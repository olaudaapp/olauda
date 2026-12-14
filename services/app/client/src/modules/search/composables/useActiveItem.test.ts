import { nextTick, shallowRef } from 'vue';
import { describe, expect, it } from 'vitest';
import type { SearchItem } from '@/modules/search/types';
import { useActiveItem } from './useActiveItem';

const item = (id: string): SearchItem => ({
  id,
  label: id,
  kind: 'link',
  run: () => {},
});

describe('search selection', () => {
  it('follows the top result until the user moves, then tracks the choice as more results load', async () => {
    const items = shallowRef([item('tasks')]);
    const { activeItem, moveActive, resetActive } = useActiveItem(
      items,
      shallowRef(false),
    );
    items.value = [item('task-1'), item('tasks')];
    await nextTick();
    expect(activeItem.value?.id).toBe('task-1');

    moveActive(1, true);
    items.value = [item('task-2'), item('task-1'), item('tasks')];
    await nextTick();
    expect(activeItem.value).toBe(items.value[2]);

    resetActive();
    expect(activeItem.value).toBe(items.value[0]);
  });

  it('enters the launcher at the right end for each arrow direction', () => {
    const items = shallowRef([item('home'), item('tasks'), item('groups')]);
    const { activeItem, moveActive, resetActive } = useActiveItem(
      items,
      shallowRef(true),
    );
    expect(activeItem.value).toBeUndefined();
    moveActive(1, true);
    expect(activeItem.value?.id).toBe('home');
    resetActive();
    moveActive(-1, true);
    expect(activeItem.value?.id).toBe('groups');
  });

  it('wraps arrows but stops at the ends for longer jumps', () => {
    const items = shallowRef([item('first'), item('second'), item('last')]);
    const { activeItem, moveActive } = useActiveItem(items, shallowRef(false));
    moveActive(-1, true);
    expect(activeItem.value?.id).toBe('last');
    moveActive(1, true);
    expect(activeItem.value?.id).toBe('first');
    moveActive(7);
    expect(activeItem.value?.id).toBe('last');
    moveActive(-7);
    expect(activeItem.value?.id).toBe('first');
  });

  it('drops a pointer choice that disappears, even if it later comes back', async () => {
    const second = item('second');
    const items = shallowRef([item('first'), second]);
    const { activeItem, setActive, moveActive, keyboard } = useActiveItem(
      items,
      shallowRef(false),
    );
    moveActive(1, true);
    expect(keyboard.value).toBe(true);
    setActive(second);
    expect(keyboard.value).toBe(false);

    items.value = [];
    await nextTick();
    moveActive(-1, true);
    expect(activeItem.value).toBeUndefined();
    items.value = [item('first'), second];
    await nextTick();
    expect(activeItem.value?.id).toBe('first');
  });
});
