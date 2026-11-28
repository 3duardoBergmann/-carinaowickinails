import { z } from 'zod';
import { normalizePhone } from '@/lib/phone';

const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'ID inválido');
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida');
const isoDateTime = z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Horário inválido');

export const chainSchema = z
  .array(z.object({ serviceId: uuid, professionalId: uuid }))
  .min(1, 'Escolha pelo menos um serviço.')
  .max(8, 'Escolha até oito serviços.');

export const availabilitySchema = z.union([
  z.object({ items: chainSchema, from: isoDate, to: isoDate }),
  z.object({ items: chainSchema, date: isoDate }),
]);

export const phoneSchema = z
  .string()
  .transform((v, ctx) => {
    const p = normalizePhone(v);
    if (!p) {
      ctx.addIssue({ code: 'custom', message: 'Informe um celular válido com DDD.' });
      return z.NEVER;
    }
    return p;
  });

export const customerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(5, 'Informe nome e sobrenome.')
    .max(120, 'Nome muito longo.')
    .refine((v) => v.split(/\s+/).length >= 2, 'Informe nome e sobrenome.'),
  phone: phoneSchema,
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(160)
    .refine((v) => v === '' || /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v), 'E-mail inválido.')
    .optional()
    .transform((v) => (v ? v : null)),
});

export const createBookingSchema = z.object({
  idempotencyKey: z.string().min(16).max(80),
  items: chainSchema,
  startsAt: isoDateTime,
  customer: customerSchema,
  notes: z.string().trim().max(1000, 'Observação muito longa.').optional().default(''),
  consent: z.literal(true, { message: 'É preciso concordar com a política de privacidade.' }),
  website: z.string().max(0).optional(), // armadilha para robôs (campo oculto)
});

export const manageActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('cancel'), reason: z.string().max(300).optional() }),
  z.object({ action: z.literal('reschedule'), startsAt: isoDateTime }),
]);

export const otpRequestSchema = z.object({ phone: phoneSchema });
export const otpVerifySchema = z.object({ phone: phoneSchema, code: z.string().regex(/^\d{6}$/, 'O código tem 6 números.') });
