import { z } from 'zod';
import { DATE_ONLY_REGEX, isValidDateOnly } from './dates.js';
import { REQUEST_STATUS_VALUES, ROLE_VALUES } from '../config/constants.js';

export const idParamSchema = z.object({
  id: z.coerce.number().int().positive('El id debe ser un entero positivo.')
});

export const dateOnlySchema = z
  .string()
  .regex(DATE_ONLY_REGEX, 'La fecha debe tener el formato YYYY-MM-DD.')
  .refine(isValidDateOnly, 'La fecha no existe en el calendario.');

export const optionalText = (max = 500) =>
  z
    .union([z.string(), z.null(), z.undefined()])
    .transform((value) => (typeof value === 'string' ? value.trim() : ''))
    .pipe(z.string().max(max, `El texto no puede superar ${max} caracteres.`));

export const roleSchema = z.enum(ROLE_VALUES);

export const requestStatusSchema = z.enum(REQUEST_STATUS_VALUES);

export const booleanFromForm = z.preprocess((value) => {
  if (value === true || value === 'true' || value === '1' || value === 1) return true;
  if (value === false || value === 'false' || value === '0' || value === 0) return false;
  return value;
}, z.boolean());
