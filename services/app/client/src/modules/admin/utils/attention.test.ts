import { describe, expect, it } from 'vitest';
import type { AttentionItem } from '@/modules/admin/types';
import { attentionTarget } from './attention';

const targetOf = (
  concern: AttentionItem['concern'],
  area: AttentionItem['area'],
) => attentionTarget({ concern, area, title: '', urgent: true });

describe('attentionTarget', () => {
  it('leads to the page that shows more', () => {
    expect(targetOf('disk', 'server')).toEqual({ name: 'admin-server' });
    expect(targetOf('appBackup', 'databases')).toEqual({
      name: 'admin-databases',
    });
  });

  it('opens the database that is meant', () => {
    expect(targetOf('authBackup', 'databases')).toEqual({
      name: 'admin-databases',
      query: { database: 'auth' },
    });
  });

  it('shows stolen sessions in the log', () => {
    expect(targetOf('stolenSessions', 'security')).toEqual({
      name: 'admin-log',
      query: { type: 'auth:refresh_token_reused' },
    });
  });
});
