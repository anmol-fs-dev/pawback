import { z } from 'zod'

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(128, 'Password must not exceed 128 characters.')
  .regex(/[A-Z]/, 'Include at least one uppercase letter.')
  .regex(/[a-z]/, 'Include at least one lowercase letter.')
  .regex(/\d/, 'Include at least one number.')

export const phoneSchema = z
  .string()
  .trim()
  .min(8, 'Enter a valid mobile number.')
  .max(25, 'Phone number is too long.')
  .regex(/^[+\d\s\-()]+$/, 'Use digits and optional country code (e.g. +91 98765 43210).')

export const registerSchema = z
  .object({
    full_name: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120),
    email: z.string().trim().email('Enter a valid email address.'),
    phone: phoneSchema,
    password: passwordSchema,
    confirm_password: z.string().min(1, 'Please confirm your password.'),
    accepted_terms: z.boolean().refine((v) => v === true, {
      message: 'Please accept the Terms of Service and Privacy Policy.',
    }),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: 'Passwords do not match.',
    path: ['confirm_password'],
  })

export type RegisterFormValues = z.infer<typeof registerSchema>

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
})

export type LoginFormValues = z.infer<typeof loginSchema>

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
})

export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>

export const resetPasswordSchema = z
  .object({
    new_password: passwordSchema,
    confirm_password: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((data) => data.new_password === data.confirm_password, {
    message: 'Passwords do not match.',
    path: ['confirm_password'],
  })

export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>

export const profileUpdateSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120),
  email: z.string().trim().email('Enter a valid email address.'),
  phone: phoneSchema,
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  preferred_language: z.enum(['en', 'hi', 'mr', 'gu', 'bn', 'ta', 'te', 'kn', 'ml', 'pa', 'other']),
  preferred_contact_method: z.enum(['EMAIL', 'PHONE', 'WHATSAPP']),
  notify_health_reminders: z.boolean(),
  notify_recovery_alerts: z.boolean(),
  marketing_opt_in: z.boolean(),
  emergency_contact_method: z
    .enum(['PHONE_CALL', 'WHATSAPP', 'SMS', 'EMAIL', 'ANY', ''])
    .optional(),
})

export type ProfileUpdateFormValues = z.infer<typeof profileUpdateSchema>
