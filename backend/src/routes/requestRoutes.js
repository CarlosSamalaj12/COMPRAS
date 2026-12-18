import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { requestController } from '../controllers/requestController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';
import {
  archiveConfigUpdateSchema,
  assigneesQuerySchema,
  paramIdSchema,
  reminderConfigSchema,
  requestApprovalCreateSchema,
  requestApprovalDecisionSchema,
  requestCreateSchema,
  requestDeliveryUpdateSchema,
  requestListQuerySchema,
  requestNudgeSchema,
  requestReceiptSchema,
  requestStatusSchemaBody,
  requestSupplierUpdateSchema
} from '../middlewares/schemas.js';
import { uploadRequestPhotos } from '../middlewares/upload.js';
import { validate } from '../middlewares/validate.js';

const router = Router();
const STAFF_ROLES = [ROLES.COMPRAS, ROLES.ADMIN, ROLES.AUTORIZADOR];
const APPROVER_ROLES = [ROLES.AUTORIZADOR, ROLES.ADMIN];

router.use(authenticate);

router.get('/assignees', validate({ query: assigneesQuerySchema }), requestController.assignees);
router.get('/approvers', authorize(...STAFF_ROLES), requestController.approvers);
router.get('/today-summary', authorize(...STAFF_ROLES), requestController.todaySummary);
router.get('/reminder-config', authorize(...STAFF_ROLES), requestController.getReminderConfig);
router.put(
  '/reminder-config',
  authorize(...STAFF_ROLES),
  validate({ body: reminderConfigSchema }),
  requestController.updateReminderConfig
);
router.post('/reminder-test', authorize(...STAFF_ROLES), requestController.testReminder);
router.get('/archive-config', requestController.getArchiveConfig);
router.put(
  '/archive-config',
  authorize(...STAFF_ROLES),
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
  authorize(...STAFF_ROLES),
  validate({ params: paramIdSchema, body: requestStatusSchemaBody }),
  requestController.updateStatus
);
router.patch(
  '/:id/delivery',
  authorize(...STAFF_ROLES),
  validate({ params: paramIdSchema, body: requestDeliveryUpdateSchema }),
  requestController.updateDelivery
);
router.patch(
  '/:id/supplier',
  authorize(...STAFF_ROLES),
  validate({ params: paramIdSchema, body: requestSupplierUpdateSchema }),
  requestController.updateSupplier
);
router.post(
  '/:id/approval/request',
  authorize(...STAFF_ROLES),
  validate({ params: paramIdSchema, body: requestApprovalCreateSchema }),
  requestController.requestApproval
);
router.delete(
  '/:id/approval/request',
  authorize(...STAFF_ROLES),
  validate({ params: paramIdSchema }),
  requestController.cancelApproval
);
router.post(
  '/:id/approval/decide',
  authorize(...APPROVER_ROLES),
  validate({ params: paramIdSchema, body: requestApprovalDecisionSchema }),
  requestController.decideApproval
);
router.post(
  '/:id/receipt',
  validate({ params: paramIdSchema, body: requestReceiptSchema }),
  requestController.confirmReceipt
);
router.post(
  '/:id/nudge',
  validate({ params: paramIdSchema, body: requestNudgeSchema }),
  requestController.nudge
);

export default router;
