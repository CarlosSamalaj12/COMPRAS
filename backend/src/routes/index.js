import { Router } from 'express';
import areaRoutes from './areaRoutes.js';
import authRoutes from './authRoutes.js';
import dailyShoppingRoutes from './dailyShoppingRoutes.js';
import pushRoutes from './pushRoutes.js';
import reportRoutes from './reportRoutes.js';
import requestRoutes from './requestRoutes.js';
import supplierRoutes from './supplierRoutes.js';
import templateRoutes from './templateRoutes.js';
import userRoutes from './userRoutes.js';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({ success: true, data: { status: 'ok', time: new Date().toISOString() } });
});

router.use('/auth', authRoutes);
router.use('/areas', areaRoutes);
router.use('/users', userRoutes);
router.use('/suppliers', supplierRoutes);
router.use('/templates', templateRoutes);
router.use('/requests', requestRoutes);
router.use('/reports', reportRoutes);
router.use('/daily-shopping', dailyShoppingRoutes);
router.use('/push', pushRoutes);

export default router;
