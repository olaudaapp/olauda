import { describe, expect, it } from 'vitest';
import { numericTrend, splitNumericText } from './numericText';

const partsOf = (text: string) =>
  splitNumericText(text).map(({ text: part }) => part);
const keyOf = (text: string, part: string) =>
  splitNumericText(text).find(({ text: other }) => other === part)?.key;

describe('splitNumericText', () => {
  it('takes numbers apart and keeps the text around them whole', () => {
    expect(partsOf('45 min')).toEqual(['4', '5', ' min']);
    expect(partsOf('Period 12')).toEqual(['Period ', '1', '2']);
    expect(partsOf('08:45')).toEqual(['0', '8', ':', '4', '5']);
  });

  it('keeps a text without numbers whole', () => {
    expect(partsOf('No notes')).toEqual(['No notes']);
    expect(partsOf('')).toEqual([]);
  });

  it('keeps the place of a digit when its number gets longer', () => {
    expect(keyOf('5 min', '5')).toBe(keyOf('15 min', '5'));
    expect(keyOf('5 min', ' min')).toBe(keyOf('15 min', ' min'));
  });

  it('names every place once', () => {
    const keys = splitNumericText('08:08 - 08:08').map(({ key }) => key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('tells text between numbers from text beside them', () => {
    const separators = splitNumericText('Mon, 08:00 - 08:45 h')
      .filter(({ isSeparator }) => isSeparator)
      .map(({ text }) => text);
    expect(separators).toEqual([':', ' - ', ':']);
  });
});

describe('numericTrend', () => {
  it('follows the number', () => {
    expect(numericTrend('45 min', '50 min')).toBe(1);
    expect(numericTrend('10', '5')).toBe(-1);
  });

  it('goes by the first number that changed', () => {
    expect(numericTrend('08:55', '09:00')).toBe(1);
    expect(numericTrend('09:00 - 09:45', '08:55 - 09:40')).toBe(-1);
    expect(numericTrend('08:00 - 08:45', '08:00 - 08:40')).toBe(-1);
  });

  it('counts a number that comes or goes', () => {
    expect(numericTrend('No notes', '1 note')).toBe(1);
    expect(numericTrend('1 note', 'No notes')).toBe(-1);
  });
});
