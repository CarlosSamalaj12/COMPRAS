import { z } from 'zod';
import {
  ACTIVITY_CATEGORY_VALUES,
  APPROVAL_STATUS_VALUES,
  REQUEST_STATUS_VALUES,
  ROLE_VALUES
} from '../config/constants.js';
import { dateOnlySchema, idParamSchema, optionalText, roleSchema, requestStatusSchema } from '../utils/validation.js';

const BOOLEAN_TRUE = new Set([true, 'true', '1', 1]);
const BOOLEAN_FALSE = new Set([false, 'false', '0', 0]);

const boolPreprocess = (value) => {
  if (BOOLEAN_TRUE.has(value)) return true;
  if (BOOLEAN_FALSE.has(value)) return false;
  return value;
};

const requiredBoolean = z.preprocess(boolPreprocess, z.boolean());
const optionalBoolean = z.preprocess(boolPreprocess, z.boolean().optional());

const emptyToUndefined = (value) => {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string' && value.trim() === '') return undefined;
  return value;
};

const optionalId = z.preprocess(emptyToUndefined, z.coerce.number().int().positive().optional());
const nullableOptionalId = z.preprocess(
  (value) => (value === '' || value === null ? null : value),
  z.coerce.number().int().positive().nullable().optional()
);
const optionalDate = z.preprocess(emptyToUndefined, dateOnlySchema.optional());
const optionalStatus = z.preprocess(emptyToUndefined, requestStatusSchema.optional());

const nameSchema = z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres.').max(80, 'Máximo 80 caracteres.');
const emailSchema = z.string().trim().email('Ingresa un correo válido.').max(160);
const titleSchema = z.string().trim().min(1, 'Escribe qué se necesita comprar.').max(160, 'Máximo 160 caracteres.');

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Ingresa tu contraseña.').max(200)
});

export const passkeyRegisterVerifySchema = z.object({
  response: z.record(z.any()),
  deviceName: optionalText(80)
});

export const passkeyLoginVerifySchema = z.object({
  challengeId: z.string().min(8, 'Reto inválido.').max(100),
  response: z.record(z.any())
});

export const areaCreateSchema = z.object({
  name: nameSchema,
  description: optionalText(200),
  isPurchasing: requiredBoolean.default(false),
  active: requiredBoolean.default(true)
});

export const areaUpdateSchema = z
  .object({
    name: nameSchema.optional(),
    description: optionalText(200).optional(),
    isPurchasing: optionalBoolean,
    active: optionalBoolean
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'Envía al menos un campo para actualizar.'
  });

export const userCreateSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres.').max(72),
  role: roleSchema.default('solicitante'),
  areaId: nullableOptionalId,
  active: requiredBoolean.default(true)
});

export const userUpdateSchema = z
  .object({
    name: nameSchema.optional(),
    email: emailSchema.optional(),
    password: z.preprocess(
      emptyToUndefined,
      z.string().min(8, 'La contraseña debe tener al menos 8 caracteres.').max(72).optional()
    ),
    role: roleSchema.optional(),
    areaId: nullableOptionalId,
    active: optionalBoolean
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Envía al menos un campo para actualizar.'
  });

export const userListQuerySchema = z.object({
  role: z.preprocess(emptyToUndefined, roleSchema.optional()),
  areaId: optionalId,
  active: optionalBoolean,
  search: z.preprocess(emptyToUndefined, z.string().trim().max(80).optional())
});

const requestItemSchema = z.object({
  quantity: z.coerce
    .number({ invalid_type_error: 'La cantidad debe ser un número.' })
    .int('La cantidad debe ser un número entero.')
    .positive('La cantidad debe ser mayor que cero.')
    .max(1_000_000, 'La cantidad es demasiado grande.'),
  description: z.string({ required_error: 'Describe el producto.' }).trim().min(2, 'Describe el producto.').max(200, 'Máximo 200 caracteres.')
});

export const requestItemsSchema = z.preprocess(
  (value) => {
    if (typeof value !== 'string') return value;
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  },
  z
    .array(requestItemSchema, {
      required_error: 'Agrega al menos un producto.',
      invalid_type_error: 'El listado de productos no es válido.'
    })
    .min(1, 'Agrega al menos un producto.')
    .max(30, 'Máximo 30 productos por solicitud.')
);

export const requestCreateSchema = z.object({
  areaId: optionalId,
  assignedToId: optionalId,
  items: requestItemsSchema,
  requestDate: dateOnlySchema,
  supplierContact: optionalText(120),
  supplierDetails: optionalText(300),
  notes: optionalText(500)
});

const optionalStatusList = z.preprocess((value) => {
  if (value === undefined || value === null || value === '') return undefined;
  if (value === '__none__') return [];
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return value;
}, z.array(requestStatusSchema).max(REQUEST_STATUS_VALUES.length).optional());

export const requestListQuerySchema = z.object({
  page: z.preprocess((value) => (value === '' || value === undefined ? 1 : value), z.coerce.number().int().min(1).default(1)),
  limit: z.preprocess((value) => (value === '' || value === undefined ? 12 : value), z.coerce.number().int().min(1).max(50).default(12)),
  status: optionalStatus,
  approvalStatus: z.preprocess(emptyToUndefined, z.enum(APPROVAL_STATUS_VALUES).optional()),
  view: z.preprocess(emptyToUndefined, z.enum(['all', 'active', 'archived']).optional()),
  archiveStatuses: optionalStatusList,
  areaId: optionalId,
  assignedToId: optionalId,
  from: optionalDate,
  to: optionalDate,
  search: z.preprocess(
    emptyToUndefined,
    z.string().trim().max(80, 'La búsqueda es demasiado larga.').optional()
  )
});

export const archiveConfigUpdateSchema = z.object({
  archivedStatuses: z
    .array(requestStatusSchema, {
      required_error: 'Envía el listado de estados a archivar.',
      invalid_type_error: 'El listado de estados no es válido.'
    })
    .max(REQUEST_STATUS_VALUES.length, 'Demasiados estados seleccionados.')
});

export const assigneesQuerySchema = z.object({
  areaId: optionalId
});

export const requestStatusSchemaBody = z.object({
  status: requestStatusSchema,
  note: optionalText(300),
  deliveredItemIds: z
    .array(z.coerce.number().int().positive('Producto inválido.'))
    .max(50, 'Demasiados productos.')
    .optional()
});

export const requestDeliveryUpdateSchema = z.object({
  deliveredItemIds: z
    .array(z.coerce.number().int().positive('Producto inválido.'), {
      required_error: 'Envía los productos entregados.'
    })
    .max(50, 'Demasiados productos.'),
  autoComplete: optionalBoolean,
  note: optionalText(300)
});

export const requestSupplierUpdateSchema = z.object({
  supplierContact: optionalText(120),
  supplierDetails: optionalText(300),
  notes: optionalText(500)
});

export const requestApprovalCreateSchema = z.object({
  targetApproverId: nullableOptionalId,
  note: optionalText(300)
});

export const requestApprovalDecisionSchema = z.object({
  decision: z.enum(['approved', 'rejected'], {
    errorMap: () => ({ message: 'La decisión debe ser "approved" o "rejected".' })
  }),
  note: optionalText(300)
});

export const requestReceiptSchema = z.object({
  status: z.enum(['confirmed', 'issue', 'none'], {
    errorMap: () => ({ message: 'El estado de recepción no es válido.' })
  }),
  note: optionalText(300)
});

export const requestNudgeSchema = z.object({
  note: optionalText(300)
});

export const reminderConfigSchema = z.object({
  enabled: requiredBoolean,
  time: z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Usa el formato HH:MM (ej. 08:00).')
});

export const reportQuerySchema = z.object({
  status: optionalStatus,
  areaId: optionalId,
  from: optionalDate,
  to: optionalDate
});

export const activityQuerySchema = z.object({
  page: z.preprocess((value) => (value === '' || value === undefined ? 1 : value), z.coerce.number().int().min(1).default(1)),
  limit: z.preprocess((value) => (value === '' || value === undefined ? 30 : value), z.coerce.number().int().min(1).max(100).default(30)),
  category: z.preprocess(emptyToUndefined, z.enum(ACTIVITY_CATEGORY_VALUES).optional()),
  from: optionalDate,
  to: optionalDate,
  search: z.preprocess(emptyToUndefined, z.string().trim().max(80).optional())
});

export const dailyListQuerySchema = z.object({
  date: z.preprocess((value) => (value === '' || value === undefined ? undefined : value), dateOnlySchema.optional())
});

export const dailyCreateSchema = z.object({
  title: titleSchema,
  quantity: optionalText(40),
  notes: optionalText(300),
  date: z.preprocess((value) => (value === '' || value === null ? undefined : value), dateOnlySchema.optional())
});

export const dailyUpdateSchema = z
  .object({
    title: titleSchema.optional(),
    quantity: optionalText(40).optional(),
    notes: optionalText(300).optional(),
    date: z.preprocess(emptyToUndefined, dateOnlySchema.optional()),
    completed: optionalBoolean,
    cancelled: optionalBoolean
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Envía al menos un campo para actualizar.'
  });

export const pushSubscribeSchema = z.object({
  subscription: z.object({
    endpoint: z.string().url('Endpoint inválido.').refine((url) => url.startsWith('https://'), 'El endpoint debe usar HTTPS.'),
    keys: z.object({
      p256dh: z.string().min(1),
      auth: z.string().min(1)
    })
  }),
  userAgent: z.string().max(300).optional()
});

export const pushUnsubscribeSchema = z.object({
  endpoint: z.string().url('Endpoint inválido.').refine((url) => url.startsWith('https://'), 'El endpoint debe usar HTTPS.')
});

export const supplierCreateSchema = z.object({
  name: z.string({ required_error: 'Escribe el nombre del proveedor.' }).trim().min(2, 'Mínimo 2 caracteres.').max(120, 'Máximo 120 caracteres.'),
  phone: optionalText(40),
  category: optionalText(80),
  notes: optionalText(300),
  active: requiredBoolean.default(true)
});

export const supplierUpdateSchema = z
  .object({
    name: z.string().trim().min(2, 'Mínimo 2 caracteres.').max(120, 'Máximo 120 caracteres.').optional(),
    phone: optionalText(40).optional(),
    category: optionalText(80).optional(),
    notes: optionalText(300).optional(),
    active: optionalBoolean
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Envía al menos un campo para actualizar.'
  });

export const templateListQuerySchema = z.object({
  areaId: optionalId
});

export const templateCreateSchema = z.object({
  areaId: optionalId,
  name: z.string({ required_error: 'Escribe un nombre para la lista.' }).trim().min(2, 'Mínimo 2 caracteres.').max(100, 'Máximo 100 caracteres.'),
  items: requestItemsSchema,
  supplierContact: optionalText(120),
  supplierDetails: optionalText(300),
  notes: optionalText(500)
});

export const templateUpdateSchema = z
  .object({
    name: z.string().trim().min(2, 'Mínimo 2 caracteres.').max(100, 'Máximo 100 caracteres.').optional(),
    items: requestItemsSchema.optional(),
    supplierContact: optionalText(120).optional(),
    supplierDetails: optionalText(300).optional(),
    notes: optionalText(500).optional()
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Envía al menos un campo para actualizar.'
  });

export const paramIdSchema = z.object({ id: idParamSchema.shape.id });

export const roleValues = ROLE_VALUES;
export const statusValues = REQUEST_STATUS_VALUES;
