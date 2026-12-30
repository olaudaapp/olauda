import { describe, expect, it } from 'vitest';
import type { AdminReport } from '@/modules/admin/types';
import { reportCases } from './reportCases';

const report = (
  id: string,
  itemId: string,
  reportType: AdminReport['reportType'] = 'task',
) => ({ id, itemId, reportType }) as AdminReport;

describe('reportCases', () => {
  it('puts every report about the same content into one case', () => {
    const cases = reportCases([
      report('1', 'task-a'),
      report('2', 'note-a', 'note'),
      report('3', 'task-a'),
    ]);

    expect(cases.map(({ reports }) => reports.map(({ id }) => id))).toEqual([
      ['1', '3'],
      ['2'],
    ]);
  });

  it('keeps kinds of content apart, whatever their ids', () => {
    expect(
      reportCases([report('1', 'same'), report('2', 'same', 'media')]),
    ).toHaveLength(2);
  });
});
