import { ArrowDownTrayIcon, CodeBracketIcon, DocumentTextIcon } from '@heroicons/react/24/outline';
import { apiBaseURL } from '../services/api';

/** Download URL for the whole library, or one book when bookId is given. */
export function exportUrl(format: 'markdown' | 'json', bookId?: number): string {
  const params = new URLSearchParams({ format });
  if (bookId !== undefined) params.set('bookId', String(bookId));
  return `${apiBaseURL}/export?${params}`;
}

const formats = [
  {
    format: 'markdown' as const,
    icon: DocumentTextIcon,
    title: 'Markdown',
    file: '.md',
    description:
      'A readable document, one section per book: status, progress, dates, rating, your review and every highlight. Opens in Obsidian, Notion or any text editor. Unread books with nothing recorded are left out.',
  },
  {
    format: 'json' as const,
    icon: CodeBracketIcon,
    title: 'JSON',
    file: '.json',
    description:
      'The complete library, every book including the unread plan, as structured data. Best for backups, spreadsheets or importing somewhere else.',
  },
];

function Export() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Export</h1>
        <p className="mt-1 text-gray-600">
          Download your highlights, ratings, progress and reviews. Each book's page also has its own export.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {formats.map(({ format, icon: Icon, title, file, description }) => (
          <div key={format} className="card flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-ink-950 text-paper-50">
                <Icon className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
                <p className="font-mono text-xs text-ink-400">{file}</p>
              </div>
            </div>
            <p className="flex-1 text-sm text-gray-600">{description}</p>
            <a href={exportUrl(format)} download className="btn-primary inline-flex items-center justify-center gap-2">
              <ArrowDownTrayIcon className="h-4 w-4" />
              <span>Download {title}</span>
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}

export default Export;
