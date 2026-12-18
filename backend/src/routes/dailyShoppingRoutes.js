import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { dailyShoppingController } from '../controllers/dailyShoppingController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';
import {
  dailyCreateSchema,
  dailyListQuerySchema,
  dailyUpdateSchema,
  paramIdSchema
} from '../middlewares/schemas.js';
import { validate } from '../middlewares/validate.js';

const router = Router();

router.use(authenticate, authorize(ROLES.COMPRAS, ROLES.ADMIN, ROLES.AUTORIZADOR));

router.get('/', validate({ query: dailyListQuerySchema }), dailyShoppingController.list);
router.post('/', validate({ body: dailyCreateSchema }), dailyShoppingController.create);
router.patch(
  '/:id',
  validate({ params: paramIdSchema, body: dailyUpdateSchema }),
  dailyShoppingController.update
);
router.delete('/:id', validate({ params: paramIdSchema }), dailyShoppingController.remove);

export default router;
