import { describe, expect, it } from 'vitest';
import { groupCreateOptions } from './groupCreateOptions';

describe('group creation choices', () => {
  it('omits the plus when the group offers nothing to create', () => {
    expect(groupCreateOptions(['invite_members'])).toEqual([]);
  });

  it('offers the only action directly when there is just one', () => {
    expect(groupCreateOptions(['create_items'])).toEqual(['task']);
    expect(groupCreateOptions(['manage_announcements'])).toEqual([
      'announcement',
    ]);
  });

  it('keeps note upload beside the blank note in menu order', () => {
    expect(groupCreateOptions(['create_notes'])).toEqual([
      'note',
      'upload-note',
    ]);
    expect(
      groupCreateOptions([
        'manage_announcements',
        'create_notes',
        'create_items',
      ]),
    ).toEqual(['task', 'note', 'upload-note', 'announcement']);
  });
});
