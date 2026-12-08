import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { validateQuery } from '../middleware/validation';
import { createError } from '../middleware/errorHandler';
import { buildLibraryExport, libraryExportToMarkdown, slugify } from '../services/dataExport';

const router = Router();

export const exportQuerySchema = z.object({
  format: z.enum(['json', 'markdown']).default('markdown'),
  bookId: z.string().regex(/^\d+$/, 'Book ID must be a number').optional(),
});

// GET /api/export?format=markdown|json[&bookId=] - Download highlights, ratings,
// progress/status and reviews, for the whole library or one book.
router.get('/',
  validateQuery(exportQuerySchema),
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const { format, bookId } = exportQuerySchema.parse(req.query);
      const data = buildLibraryExport(bookId === undefined ? undefined : Number(bookId));
      if (!data) throw createError('Book not found', 404);

      const stamp = data.exportedAt.slice(0, 10);
      const base = bookId === undefined ? `reading-tracker-${stamp}` : `${slugify(data.books[0]!.title)}-${stamp}`;
      const markdown = format === 'markdown';

      res.setHeader('Content-Type', markdown ? 'text/markdown; charset=utf-8' : 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${base}.${markdown ? 'md' : 'json'}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.send(markdown ? libraryExportToMarkdown(data) : JSON.stringify(data, null, 2));
    } catch (error) {
      next(error);
    }
  }
);

export { router as exportRouter };
