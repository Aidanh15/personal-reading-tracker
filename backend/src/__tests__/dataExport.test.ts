import './helpers/isolatedDb';
import { db } from '../database/connection';
import { DatabaseSeeder } from '../database/seed';
import { BookQueries } from '../database/queries/books';
import { HighlightQueries } from '../database/queries/highlights';
import { buildLibraryExport, libraryExportToMarkdown, slugify } from '../services/dataExport';
import { exportQuerySchema } from '../routes/export';

let finishedId: number;

beforeEach(() => {
    db.exec('DELETE FROM daily_review_queue; DELETE FROM highlight_reviews;');
    DatabaseSeeder.clearDatabase();

    const finished = BookQueries.createBook({ title: 'Darkness at Noon', authors: ['Arthur Koestler'], position: 1 });
    BookQueries.updateBook(finished.id, {
        status: 'completed', progressPercentage: 100, currentPage: 270, totalPages: 270,
        startedDate: '2026-11-01T08:00:00.000Z', completedDate: '2026-11-29T08:00:00.000Z',
        personalRating: 4.25, personalReview: 'Bleak and brilliant.'
    });
    finishedId = finished.id;
    const kept = HighlightQueries.createHighlight(finished.id, {
        quoteText: 'The Party can never be mistaken.', personalNotes: 'Imported from Kindle highlights'
    });
    HighlightQueries.createHighlight(finished.id, {
        quoteText: 'Line one\nline two', personalNotes: 'My own thought.', pageNumber: 12
    });
    db.prepare('INSERT INTO highlight_reviews (highlight_id, review_count, favorite, archived) VALUES (?, 1, 1, 0)').run(kept.id);

    BookQueries.createBook({ title: 'Untouched Plan Book', authors: ['Someone'], position: 2 });
});

describe('data export', () => {
    it('exports status, progress, rating, review and highlights per book', () => {
        const data = buildLibraryExport()!;
        expect(data.bookCount).toBe(2);
        expect(data.highlightCount).toBe(2);

        const book = data.books.find(b => b.title === 'Darkness at Noon')!;
        expect(book).toMatchObject({
            status: 'completed', progressPercentage: 100, rating: 4.25, review: 'Bleak and brilliant.',
            completedDate: '2026-11-29T08:00:00.000Z'
        });
        expect(book.highlights).toHaveLength(2);
        const favourite = book.highlights.find(h => h.quote.startsWith('The Party'))!;
        expect(favourite.favorite).toBe(true);
        expect(favourite.note).toBeNull(); // import placeholder is not a real note
        expect(book.highlights.find(h => h.page === 12)!.note).toBe('My own thought.');
    });

    it('exports a single book, or null for an unknown one', () => {
        expect(buildLibraryExport(finishedId)!.books.map(b => b.title)).toEqual(['Darkness at Noon']);
        expect(buildLibraryExport(999999)).toBeNull();
    });

    it('markdown keeps reading history and leaves out untouched plan entries', () => {
        const md = libraryExportToMarkdown(buildLibraryExport()!);
        expect(md).toContain('## Darkness at Noon');
        expect(md).toContain('- **Rating:** 4.25/5');
        expect(md).toContain('### Review\n\nBleak and brilliant.');
        expect(md).toContain('> Line one\n> line two');
        expect(md).toContain('★ favourite');
        expect(md).toContain('**Note:** My own thought.');
        expect(md).not.toContain('Imported from Kindle highlights');
        expect(md).not.toContain('Untouched Plan Book');
        expect(md).toContain('1 unstarted book with no highlights');
    });

    it('does not change anything it exports', () => {
        const before = db.prepare('SELECT * FROM books ORDER BY id').all();
        buildLibraryExport();
        expect(db.prepare('SELECT * FROM books ORDER BY id').all()).toEqual(before);
    });

    it('validates query parameters', () => {
        expect(exportQuerySchema.parse({}).format).toBe('markdown');
        expect(exportQuerySchema.safeParse({ format: 'csv' }).success).toBe(false);
        expect(exportQuerySchema.safeParse({ bookId: 'abc' }).success).toBe(false);
        expect(slugify('Darkness at Noon!')).toBe('darkness-at-noon');
    });
});
