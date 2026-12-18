import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { userController } from '../controllers/userController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';
import {
  paramIdSchema,
  userCreateSchema,
  userListQuerySchema,
  userUpdateSchema
} from '../middlewares/schemas.js';
import { validate } from '../middlewares/validate.js';

const router = Router();

router.use(authenticate, authorize(ROLES.ADMIN, ROLES.AUTORIZADOR));

router.get('/', validate({ query: userListQuerySchema }), userController.list);
router.post('/', validate({ body: userCreateSchema }), userController.create);
router.patch('/:id', validate({ params: paramIdSchema, body: userUpdateSchema }), userController.update);
router.delete('/:id', validate({ params: paramIdSchema }), userController.remove);

export default router;
