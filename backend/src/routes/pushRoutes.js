import { Router } from 'express';
import { pushController } from '../controllers/pushController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { pushSubscribeSchema, pushUnsubscribeSchema } from '../middlewares/schemas.js';
import { validate } from '../middlewares/validate.js';

const router = Router();

router.use(authenticate);

router.get('/public-key', pushController.publicKey);
router.post('/subscriptions', validate({ body: pushSubscribeSchema }), pushController.subscribe);
router.delete('/subscriptions', validate({ body: pushUnsubscribeSchema }), pushController.unsubscribe);
router.post('/test', pushController.test);

export default router;
