import type { AdminReport } from '@/modules/admin/types';

/** What each type of reported content is called. */
export const REPORT_TYPE_LABELS: Record<AdminReport['reportType'], string> = {
  task: 'Task',
  note: 'Note',
  media: 'File',
};

/** One piece of content with every report about it, which are decided together. */
export interface ReportCase {
  key: string;
  /** What was reported, as the first of the reports has it. */
  content: AdminReport;
  reports: AdminReport[];
}

/** The cases behind a list of reports, in the order their first one comes. */
export function reportCases(reports: readonly AdminReport[]): ReportCase[] {
  const cases = new Map<string, ReportCase>();
  for (const report of reports) {
    const key = `${report.reportType}:${report.itemId}`;
    const known = cases.get(key);
    if (known) known.reports.push(report);
    else cases.set(key, { key, content: report, reports: [report] });
  }
  return [...cases.values()];
}
