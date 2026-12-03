import Badge from '@app/components/Common/Badge';
import Button from '@app/components/Common/Button';
import LoadingSpinner from '@app/components/Common/LoadingSpinner';
import PageTitle from '@app/components/Common/PageTitle';
import defineMessages from '@app/utils/defineMessages';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ClipboardDocumentListIcon,
} from '@heroicons/react/24/solid';
import { useRouter } from 'next/router';
import { useIntl } from 'react-intl';
import useSWR from 'swr';

const messages = defineMessages('components.Settings.SettingsAudit', {
  auditlog: 'Operation Log',
  auditlogDescription:
    'Every request lifecycle event is recorded here: submissions, approvals, declines and automatic library matches.',
  time: 'Time',
  action: 'Action',
  title: 'Title',
  type: 'Type',
  requester: 'Request ID',
  detail: 'Detail',
  allActions: 'All actions',
  total: '{count, plural, one {# event} other {# events}}',
  empty: 'No operation log entries yet.',
  emptyDescription:
    'Entries appear as soon as users submit requests or admins act on them.',
  movie: 'Movie',
  tv: 'Series',
  previous: 'Previous',
  next: 'Next',
});

type AuditAction =
  | 'request.created'
  | 'request.approved'
  | 'request.declined'
  | 'request.completed'
  | 'request.removed';

interface AuditLogItem {
  id: number;
  action: AuditAction;
  requestId?: number | null;
  userId?: number | null;
  mediaType?: 'movie' | 'tv' | null;
  tmdbId?: number | null;
  title?: string | null;
  detail?: string | null;
  createdAt: string;
}

interface AuditLogResponse {
  pageInfo: {
    pages: number;
    pageSize: number;
    results: number;
    page: number;
  };
  results: AuditLogItem[];
}

const actionStyles: Record<
  AuditAction,
  { label: string; type: 'primary' | 'success' | 'warning' | 'danger' }
> = {
  'request.created': { label: 'Submitted', type: 'warning' },
  'request.approved': { label: 'Approved', type: 'primary' },
  'request.declined': { label: 'Declined', type: 'danger' },
  'request.completed': { label: 'In library', type: 'success' },
  'request.removed': { label: 'Removed', type: 'danger' },
};

const SettingsAudit = () => {
  const intl = useIntl();
  const router = useRouter();

  const page = router.query.page ? Number(router.query.page) : 1;
  const action = (router.query.action as AuditAction | undefined) ?? '';

  const { data, error } = useSWR<AuditLogResponse>(
    `/api/v1/audit?take=25&skip=${(page - 1) * 25}${
      action ? `&action=${action}` : ''
    }`
  );

  const setAction = (next: string) => {
    router.push(
      {
        pathname: router.pathname,
        query: { ...(next ? { action: next } : {}), page: '1' },
      },
      undefined,
      { shallow: true }
    );
  };

  const setPage = (next: number) => {
    router.push(
      {
        pathname: router.pathname,
        query: { ...(action ? { action } : {}), page: String(next) },
      },
      undefined,
      { shallow: true }
    );
  };

  if (!data && !error) {
    return <LoadingSpinner />;
  }

  return (
    <>
      <PageTitle title={intl.formatMessage(messages.auditlog)} />
      <div className="mb-6">
        <h3 className="heading">{intl.formatMessage(messages.auditlog)}</h3>
        <p className="description">
          {intl.formatMessage(messages.auditlogDescription)}
        </p>
      </div>

      <div className="section">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-sm text-gray-400">
            <ClipboardDocumentListIcon className="h-5 w-5 text-indigo-400" />
            <span>
              {intl.formatMessage(messages.total, {
                count: data?.pageInfo.results ?? 0,
              })}
            </span>
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-300">
            <span>{intl.formatMessage(messages.action)}</span>
            <select
              value={action}
              onChange={(e) => setAction(e.target.value)}
              className="rounded-md border border-gray-600 bg-gray-800 px-3 py-1.5 text-sm text-white outline-none transition focus:border-indigo-500"
            >
              <option value="">
                {intl.formatMessage(messages.allActions)}
              </option>
              {Object.entries(actionStyles).map(([value, style]) => (
                <option key={value} value={value}>
                  {style.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {data?.results.length ? (
          <>
            <div className="overflow-hidden rounded-lg border border-gray-700 shadow">
              <table className="min-w-full">
                <thead className="bg-gray-800 text-xs uppercase tracking-wider text-gray-400">
                  <tr>
                    <th className="px-4 py-3 text-left font-medium">
                      {intl.formatMessage(messages.time)}
                    </th>
                    <th className="px-4 py-3 text-left font-medium">
                      {intl.formatMessage(messages.action)}
                    </th>
                    <th className="px-4 py-3 text-left font-medium">
                      {intl.formatMessage(messages.title)}
                    </th>
                    <th className="hidden px-4 py-3 text-left font-medium sm:table-cell">
                      {intl.formatMessage(messages.type)}
                    </th>
                    <th className="hidden px-4 py-3 text-left font-medium sm:table-cell">
                      {intl.formatMessage(messages.requester)}
                    </th>
                    <th className="hidden px-4 py-3 text-left font-medium md:table-cell">
                      {intl.formatMessage(messages.detail)}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-700 bg-gray-900/40">
                  {data.results.map((entry) => (
                    <tr
                      key={entry.id}
                      className="transition hover:bg-gray-800/60"
                    >
                      <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-300">
                        {intl.formatDate(entry.createdAt, {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                          hour: 'numeric',
                          minute: 'numeric',
                        })}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-sm">
                        <Badge badgeType={actionStyles[entry.action]?.type}>
                          {actionStyles[entry.action]?.label ?? entry.action}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-sm text-white">
                        {entry.title ?? '—'}
                      </td>
                      <td className="hidden px-4 py-3 text-sm text-gray-300 sm:table-cell">
                        {entry.mediaType === 'movie'
                          ? intl.formatMessage(messages.movie)
                          : entry.mediaType === 'tv'
                            ? intl.formatMessage(messages.tv)
                            : '—'}
                      </td>
                      <td className="hidden px-4 py-3 text-sm text-gray-300 sm:table-cell">
                        {entry.requestId ? `#${entry.requestId}` : '—'}
                      </td>
                      <td className="hidden px-4 py-3 text-sm text-gray-400 md:table-cell">
                        {entry.detail ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex items-center justify-end gap-2">
              <Button
                buttonSize="sm"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                <ChevronLeftIcon />
                <span>{intl.formatMessage(messages.previous)}</span>
              </Button>
              <span className="text-sm text-gray-400">
                {data.pageInfo.page} / {Math.max(1, data.pageInfo.pages)}
              </span>
              <Button
                buttonSize="sm"
                disabled={page >= data.pageInfo.pages}
                onClick={() => setPage(page + 1)}
              >
                <span>{intl.formatMessage(messages.next)}</span>
                <ChevronRightIcon />
              </Button>
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-gray-700 py-16 text-center">
            <ClipboardDocumentListIcon className="mb-3 h-10 w-10 text-gray-600" />
            <p className="text-base font-semibold text-white">
              {intl.formatMessage(messages.empty)}
            </p>
            <p className="mt-1 max-w-md text-sm text-gray-400">
              {intl.formatMessage(messages.emptyDescription)}
            </p>
          </div>
        )}
      </div>
    </>
  );
};

export default SettingsAudit;
