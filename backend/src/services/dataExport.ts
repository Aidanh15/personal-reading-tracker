import { BookQueries } from '../database/queries/books';
import { HighlightQueries } from '../database/queries/highlights';
import { db } from '../database/connection';
import { Book, ReadingStatus } from '../types';

export interface ExportedHighlight {
  quote: string;
  page: number | null;
  location: string | null;
  note: string | null;
  highlightedAt: string | null;
  favorite: boolean;
}

export interface ExportedBook {
  title: string;
  authors: string[];
  status: ReadingStatus;
  progressPercentage: number;
  currentPage: number;
  totalPages: number | null;
  startedDate: string | null;
  completedDate: string | null;
  rating: number | null;
  review: string | null;
  phase: string | null;
  highlights: ExportedHighlight[];
}

export interface LibraryExport {
  exportedAt: string;
  bookCount: number;
  highlightCount: number;
  books: ExportedBook[];
}

const STATUS_LABELS: Record<ReadingStatus, string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  completed: 'Completed',
  did_not_finish: 'Did not finish',
};

function favoriteHighlightIds(): Set<number> {
  const rows = db.prepare('SELECT highlight_id AS id FROM highlight_reviews WHERE favorite = 1').all() as { id: number }[];
  return new Set(rows.map(r => r.id));
}

/** The Kindle import stamps every highlight with this placeholder; it isn't the reader's note. */
const IMPORT_PLACEHOLDER_NOTE = 'Imported from Kindle highlights';

function isRealNote(note: string | undefined): boolean {
  const text = note?.trim();
  return !!text && text !== IMPORT_PLACEHOLDER_NOTE;
}

function exportBook(book: Book, favorites: Set<number>): ExportedBook {
  return {
    title: book.title,
    authors: book.authors,
    status: book.status,
    progressPercentage: book.progressPercentage,
    currentPage: book.currentPage,
    totalPages: book.totalPages ?? null,
    startedDate: book.startedDate ?? null,
    completedDate: book.completedDate ?? null,
    rating: book.personalRating ?? null,
    review: book.personalReview?.trim() ? book.personalReview : null,
    phase: book.phase ?? null,
    highlights: HighlightQueries.getHighlightsByBookId(book.id).map(h => ({
      quote: h.quoteText,
      page: h.pageNumber ?? null,
      location: h.location ?? null,
      note: isRealNote(h.personalNotes) ? h.personalNotes!.trim() : null,
      highlightedAt: h.highlightDate ?? null,
      favorite: favorites.has(h.id),
    })),
  };
}

/** Every book (or one book), in reading-list order, with its highlights. Read-only. */
export function buildLibraryExport(bookId?: number): LibraryExport | null {
  let books: Book[];
  if (bookId === undefined) {
    books = BookQueries.getAllBooks();
  } else {
    const book = BookQueries.getBookById(bookId);
    if (!book) return null;
    books = [book];
  }
  const favorites = favoriteHighlightIds();
  const exported = books.map(b => exportBook(b, favorites));
  return {
    exportedAt: new Date().toISOString(),
    bookCount: exported.length,
    highlightCount: exported.reduce((n, b) => n + b.highlights.length, 0),
    books: exported,
  };
}

const day = (iso: string | null) => (iso ? iso.slice(0, 10) : null);

function quoteBlock(text: string): string {
  return text.trim().split(/\r?\n/).map(line => `> ${line}`).join('\n');
}

/** Not started, with nothing recorded: a plan entry, not reading history. */
function isUntouched(book: ExportedBook): boolean {
  return book.status === 'not_started' && !book.highlights.length && book.rating === null && !book.review;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * Readable export, one section per book. Untouched books (the unread part of
 * the reading plan) are left out here; the JSON export has every book.
 */
export function libraryExportToMarkdown(data: LibraryExport): string {
  const books = data.books.filter(b => !isUntouched(b));
  const skipped = data.books.length - books.length;
  const out: string[] = [
    '# Reading Tracker export',
    '',
    `Exported ${day(data.exportedAt)} · ${plural(books.length, 'book')} · ${plural(data.highlightCount, 'highlight')}`,
  ];
  if (skipped) out.push('', `*${plural(skipped, 'unstarted book')} with no highlights, rating or review left out; the JSON export includes them.*`);

  for (const book of books) {
    out.push('', '---', '', `## ${book.title}`, '');
    if (book.authors.length) out.push(`*${book.authors.join(', ')}*`, '');

    const facts = [`- **Status:** ${STATUS_LABELS[book.status] ?? book.status}`];
    const pages = book.totalPages ? ` (page ${book.currentPage} of ${book.totalPages})` : '';
    if (book.status !== 'not_started') facts.push(`- **Progress:** ${book.progressPercentage}%${pages}`);
    if (book.startedDate) facts.push(`- **Started:** ${day(book.startedDate)}`);
    if (book.completedDate) facts.push(`- **Finished:** ${day(book.completedDate)}`);
    if (book.rating !== null) facts.push(`- **Rating:** ${book.rating}/5`);
    out.push(...facts);

    if (book.review) out.push('', '### Review', '', book.review.trim());

    if (book.highlights.length) {
      out.push('', `### Highlights (${book.highlights.length})`);
      for (const h of book.highlights) {
        const where = [h.page ? `p. ${h.page}` : null, h.location ? `loc. ${h.location}` : null, h.favorite ? '★ favourite' : null]
          .filter(Boolean)
          .join(' · ');
        out.push('', quoteBlock(h.quote));
        if (where) out.push(`>`, `> — ${where}`);
        if (h.note) out.push('', `**Note:** ${h.note.trim()}`);
      }
    }
  }
  return out.join('\n') + '\n';
}

/** A filename-safe slug, e.g. "Darkness at Noon" -> "darkness-at-noon". */
export function slugify(text: string): string {
  return text.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_-]+/g, '-').slice(0, 60) || 'book';
}
