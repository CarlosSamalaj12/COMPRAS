import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { requestController } from '../controllers/requestController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';
import {
  archiveConfigUpdateSchema,
  assigneesQuerySchema,
  paramIdSchema,
  requestCreateSchema,
  requestDeliveryUpdateSchema,
  requestListQuerySchema,
  requestStatusSchemaBody
} from '../middlewares/schemas.js';
import { uploadRequestPhotos } from '../middlewares/upload.js';
import { validate } from '../middlewares/validate.js';

const router = Router();

router.use(authenticate);

router.get('/assignees', validate({ query: assigneesQuerySchema }), requestController.assignees);
router.get('/archive-config', requestController.getArchiveConfig);
router.put(
  '/archive-config',
  authorize(ROLES.COMPRAS, ROLES.ADMIN),
  validate({ body: archiveConfigUpdateSchema }),
  requestController.updateArchiveConfig
);
router.get('/', validate({ query: requestListQuerySchema }), requestController.list);
router.post(
  '/',
  uploadRequestPhotos,
  validate({ body: requestCreateSchema }),
  requestController.create
);
router.get('/:id', validate({ params: paramIdSchema }), requestController.getById);
router.get('/:id/history', validate({ params: paramIdSchema }), requestController.history);
router.patch(
  '/:id/status',
  authorize(ROLES.COMPRAS, ROLES.ADMIN),
  validate({ params: paramIdSchema, body: requestStatusSchemaBody }),
  requestController.updateStatus
);
router.patch(
  '/:id/delivery',
  authorize(ROLES.COMPRAS, ROLES.ADMIN),
  validate({ params: paramIdSchema, body: requestDeliveryUpdateSchema }),
  requestController.updateDelivery
);

export default router;
