import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { reportController } from '../controllers/reportController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';
import { activityQuerySchema, reportQuerySchema } from '../middlewares/schemas.js';
import { validate } from '../middlewares/validate.js';

const router = Router();

router.use(authenticate, authorize(ROLES.COMPRAS, ROLES.ADMIN, ROLES.AUTORIZADOR));

router.get('/summary', validate({ query: reportQuerySchema }), reportController.summary);
router.get('/departments', validate({ query: reportQuerySchema }), reportController.departments);
router.get(
  '/departments/export/excel',
  validate({ query: reportQuerySchema }),
  reportController.exportDepartmentsExcel
);
router.get(
  '/departments/export/pdf',
  validate({ query: reportQuerySchema }),
  reportController.exportDepartmentsPdf
);
router.get('/activity', validate({ query: activityQuerySchema }), reportController.activity);

export default router;
