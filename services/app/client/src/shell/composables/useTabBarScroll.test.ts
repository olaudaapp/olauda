import { effectScope } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import { scrollKeepingTabBar, useTabBarScroll } from './useTabBarScroll';

describe('useTabBarScroll', () => {
  it('wraps programmatic scrolls while the scope is active and cleans up on dispose', () => {
    const order: string[] = [];
    const scope = effectScope();

    scope.run(() => {
      useTabBarScroll((scroll) => {
        order.push('before');
        scroll();
        order.push('after');
      });
    });

    scrollKeepingTabBar(() => order.push('scroll'));
    expect(order).toEqual(['before', 'scroll', 'after']);

    scope.stop();
    const afterDispose = vi.fn();
    scrollKeepingTabBar(afterDispose);
    expect(afterDispose).toHaveBeenCalledOnce();
    expect(order).toEqual(['before', 'scroll', 'after']);
  });
});
