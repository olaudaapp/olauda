import { describe, expect, it } from 'vitest';
import { steppedIndex } from './chartNavigation';

describe('steppedIndex', () => {
  it('starts at the first point going right and the last going left', () => {
    expect(steppedIndex('ArrowRight', null, 5)).toBe(0);
    expect(steppedIndex('ArrowLeft', null, 5)).toBe(4);
  });

  it('steps to the neighbours and stops at the ends', () => {
    expect(steppedIndex('ArrowRight', 2, 5)).toBe(3);
    expect(steppedIndex('ArrowRight', 4, 5)).toBe(4);
    expect(steppedIndex('ArrowLeft', 0, 5)).toBe(0);
  });

  it('jumps to the ends with Home and End', () => {
    expect(steppedIndex('Home', 3, 5)).toBe(0);
    expect(steppedIndex('End', 1, 5)).toBe(4);
  });

  it('leaves up and down to the page without rows', () => {
    expect(steppedIndex('ArrowDown', 1, 5)).toBeUndefined();
    expect(steppedIndex('ArrowUp', 1, 5)).toBeUndefined();
  });

  it('moves between rows and keeps to the grid', () => {
    expect(steppedIndex('ArrowDown', 1, 6, 3)).toBe(4);
    expect(steppedIndex('ArrowDown', 4, 6, 3)).toBe(4);
    expect(steppedIndex('ArrowUp', 4, 6, 3)).toBe(1);
    expect(steppedIndex('ArrowUp', 1, 6, 3)).toBe(1);
  });

  it('jumps to the ends of the row with Home and End', () => {
    expect(steppedIndex('Home', 4, 6, 3)).toBe(3);
    expect(steppedIndex('End', 3, 6, 3)).toBe(5);
  });

  it('ignores other keys and empty charts', () => {
    expect(steppedIndex('Enter', 1, 5)).toBeUndefined();
    expect(steppedIndex('ArrowRight', null, 0)).toBeUndefined();
  });
});
