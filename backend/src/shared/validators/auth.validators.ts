import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().max(254).email('Invalid email address'),
  password: z.string().min(1, 'Password is required').max(1024),
});

export type LoginInput = z.infer<typeof loginSchema>;
