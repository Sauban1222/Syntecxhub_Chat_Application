import { Router } from 'express';
import { globalSearch } from '../controllers/searchController.ts';
import { serveUploadedFile, uploadFile } from '../controllers/uploadController.ts';
import { requireAuth } from '../middleware/auth.ts';
import { uploadMiddleware } from '../middleware/upload.ts';

const router = Router();

router.get('/search', requireAuth, globalSearch);
router.post('/uploads', requireAuth, uploadMiddleware.single('file'), uploadFile);
router.get('/uploads/:filename', serveUploadedFile);

export default router;
