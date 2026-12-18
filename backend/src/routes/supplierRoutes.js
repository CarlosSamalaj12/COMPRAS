import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { supplierController } from '../controllers/supplierController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';
import { paramIdSchema, supplierCreateSchema, supplierUpdateSchema } from '../middlewares/schemas.js';
import { validate } from '../middlewares/validate.js';

const router = Router();
const STAFF_ROLES = [ROLES.COMPRAS, ROLES.ADMIN, ROLES.AUTORIZADOR];

router.use(authenticate);

router.get('/', supplierController.list);
router.post('/', authorize(...STAFF_ROLES), validate({ body: supplierCreateSchema }), supplierController.create);
router.patch(
  '/:id',
  authorize(...STAFF_ROLES),
  validate({ params: paramIdSchema, body: supplierUpdateSchema }),
  supplierController.update
);
router.delete(
  '/:id',
  authorize(...STAFF_ROLES),
  validate({ params: paramIdSchema }),
  supplierController.remove
);

export default router;
