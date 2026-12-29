import { z } from 'zod';

export const registerSchema = z.object({
  firstName: z.string().trim().min(2, 'Ingresá tu nombre.').max(80),
  lastName: z.string().trim().min(1, 'Ingresá tu apellido.').max(80).optional().default(''),
  email: z.string().trim().toLowerCase().email('Ingresá un email válido.').max(160),
  password: z
    .string()
    .min(8, 'La contraseña debe tener al menos 8 caracteres.')
    .max(128)
    .regex(/[A-Za-z]/, 'La contraseña debe incluir al menos una letra.')
    .regex(/[0-9]/, 'La contraseña debe incluir al menos un número.'),
  consentAccepted: z.boolean().refine((v) => v === true, {
    message: 'Debés aceptar la política de privacidad para crear tu cuenta.',
  }),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Ingresá un email válido.'),
  password: z.string().min(1, 'Ingresá tu contraseña.'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Ingresá un email válido.'),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(16, 'Token inválido.'),
  password: z
    .string()
    .min(8, 'La contraseña debe tener al menos 8 caracteres.')
    .max(128)
    .regex(/[A-Za-z]/, 'La contraseña debe incluir al menos una letra.')
    .regex(/[0-9]/, 'La contraseña debe incluir al menos un número.'),
});

export const updateProfileSchema = z.object({
  firstName: z.string().trim().min(2).max(80),
  lastName: z.string().trim().max(80).optional().default(''),
  currentPassword: z.string().optional(),
  newPassword: z
    .string()
    .min(8)
    .max(128)
    .regex(/[A-Za-z]/)
    .regex(/[0-9]/)
    .optional(),
});
