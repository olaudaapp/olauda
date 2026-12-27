import { describe, expect, it } from 'vitest';
import {
  boxesMatch,
  pairDockedActions,
  type DockedAction,
} from './dockedActions';

function action(look: string, right: number, width = 48): DockedAction {
  return { look, side: 'end', box: { right, bottom: 0, width, height: 48 } };
}

function startAction(look: string, right: number): DockedAction {
  return { ...action(look, right), side: 'start' };
}

describe('pairDockedActions', () => {
  it('keeps an action that looks the same on both pages', () => {
    const plus = action('plus', 0);
    const filter = action('filter', 56);
    const nextPlus = action('plus', 0);

    expect(pairDockedActions([plus, filter], [nextPlus])).toEqual({
      pairs: [[plus, nextPlus]],
      leaving: [filter],
      entering: [],
    });
  });

  it('turns the outermost action into the next page’s', () => {
    const plus = action('plus', 0);
    const filter = action('filter', 56);
    const today = action('today', 0, 96);

    expect(pairDockedActions([plus, filter], [today])).toEqual({
      pairs: [[plus, today]],
      leaving: [filter],
      entering: [],
    });
  });

  it('prefers a twin over the action in the same place', () => {
    const plus = action('plus', 0);
    const filter = action('filter', 56);
    const nextFilter = action('filter', 0);

    expect(pairDockedActions([plus, filter], [nextFilter])).toEqual({
      pairs: [[filter, nextFilter]],
      leaving: [plus],
      entering: [],
    });
  });

  it('lets actions without a counterpart enter on their own', () => {
    const plus = action('plus', 0);
    const nextPlus = action('plus', 0);
    const filter = action('filter', 56);

    expect(pairDockedActions([plus], [filter, nextPlus])).toEqual({
      pairs: [[plus, nextPlus]],
      leaving: [],
      entering: [filter],
    });
  });

  it('turns the outermost action at the start into the next page’s there', () => {
    const filter = startAction('filter', 294);
    const plus = action('plus', 0);
    const calendar = startAction('calendar', 294);
    const months = startAction('months', 238);
    const nextPlus = action('plus', 0);

    expect(
      pairDockedActions([filter, plus], [calendar, months, nextPlus]),
    ).toEqual({
      pairs: [
        [plus, nextPlus],
        [filter, calendar],
      ],
      leaving: [],
      entering: [months],
    });
  });

  it('turns no action into one at the other end', () => {
    const filter = startAction('filter', 294);
    const plus = action('plus', 0);

    expect(pairDockedActions([filter], [plus])).toEqual({
      pairs: [],
      leaving: [filter],
      entering: [plus],
    });
  });

  it('carries the same action over to the other end', () => {
    const calendar = startAction('calendar', 294);
    const nextCalendar = action('calendar', 0);

    expect(pairDockedActions([calendar], [nextCalendar]).pairs).toEqual([
      [calendar, nextCalendar],
    ]);
  });

  it('lets every action leave for a page without any', () => {
    const plus = action('plus', 0);
    expect(pairDockedActions([plus], [])).toEqual({
      pairs: [],
      leaving: [plus],
      entering: [],
    });
  });
});

describe('boxesMatch', () => {
  it('ignores differences below half a pixel', () => {
    expect(boxesMatch(action('a', 0).box, action('a', 0.3).box)).toBe(true);
    expect(boxesMatch(action('a', 0).box, action('a', 0, 40).box)).toBe(false);
  });
});
