import { describe, expect, it } from 'vitest';
import {
  groupsToForget,
  parseSpotlightRecord,
  spotlightDescription,
} from '@/shell/utils/spotlightItems';

describe('spotlightDescription', () => {
  it('joins the parts that are present', () => {
    expect(spotlightDescription(['Math', null, ' Tue ', ''])).toBe(
      'Math · Tue',
    );
  });

  it('leaves out a description without parts', () => {
    expect(spotlightDescription([undefined, '  '])).toBeUndefined();
  });
});

describe('groupsToForget', () => {
  it('names the indexed groups the user no longer belongs to', () => {
    expect(groupsToForget(['g1', 'g2', 'g3'], ['g2', 'g4'])).toEqual([
      'g1',
      'g3',
    ]);
  });
});

describe('parseSpotlightRecord', () => {
  it('reads a stored record', () => {
    expect(
      parseSpotlightRecord('{"userId":"u1","groups":["g1",2,"g2"]}'),
    ).toEqual({ userId: 'u1', groups: ['g1', 'g2'] });
  });

  it.each([null, '', 'not json', 'null', '{"userId":1,"groups":[]}', '[]'])(
    'ignores %j',
    (raw) => {
      expect(parseSpotlightRecord(raw)).toBeNull();
    },
  );
});
