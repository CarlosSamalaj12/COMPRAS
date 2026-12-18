import { Router } from 'express';
import { authController } from '../controllers/authController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { loginRateLimiter } from '../middlewares/rateLimit.js';
import {
  loginSchema,
  paramIdSchema,
  passkeyLoginVerifySchema,
  passkeyRegisterVerifySchema
} from '../middlewares/schemas.js';
import { validate } from '../middlewares/validate.js';

const router = Router();

router.post('/login', loginRateLimiter, validate({ body: loginSchema }), authController.login);
router.post('/passkeys/login/options', loginRateLimiter, authController.beginPasskeyLogin);
router.post(
  '/passkeys/login/verify',
  loginRateLimiter,
  validate({ body: passkeyLoginVerifySchema }),
  authController.finishPasskeyLogin
);

router.get('/me', authenticate, authController.me);
router.get('/passkeys', authenticate, authController.listPasskeys);
router.post('/passkeys/register/options', authenticate, authController.beginPasskeyRegistration);
router.post(
  '/passkeys/register/verify',
  authenticate,
  validate({ body: passkeyRegisterVerifySchema }),
  authController.finishPasskeyRegistration
);
router.delete(
  '/passkeys/:id',
  authenticate,
  validate({ params: paramIdSchema }),
  authController.removePasskey
);

export default router;
