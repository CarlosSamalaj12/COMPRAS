import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { areaController } from '../controllers/areaController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';
import { areaCreateSchema, areaUpdateSchema, paramIdSchema } from '../middlewares/schemas.js';
import { validate } from '../middlewares/validate.js';

const router = Router();

router.use(authenticate);

router.get('/', areaController.list);
router.post('/', authorize(ROLES.ADMIN), validate({ body: areaCreateSchema }), areaController.create);
router.patch(
  '/:id',
  authorize(ROLES.ADMIN),
  validate({ params: paramIdSchema, body: areaUpdateSchema }),
  areaController.update
);
router.delete('/:id', authorize(ROLES.ADMIN), validate({ params: paramIdSchema }), areaController.remove);

export default router;
