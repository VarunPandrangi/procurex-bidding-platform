import { Router } from 'express';
import { loginHandler, refreshHandler, logoutHandler, getMeHandler } from './auth.controller';
import { validate } from '../../middleware/validate';
import { authenticate } from '../../middleware/authenticate';
import { authRateLimiter } from '../../middleware/rate-limit';
import { loginSchema } from '../../shared/validators/auth.validators';
import { authorize } from '../../middleware/authorize';
import { UserRole } from '../../shared/types/enums';
import { redeemSupplierInvitation } from './auth.service';
import { sendSuccess } from '../../shared/utils/response';
import { z } from 'zod';

const router = Router();
router.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// POST /api/auth/login — Email + password login
router.post('/login', authRateLimiter, validate(loginSchema), loginHandler);

// POST /api/auth/refresh — Rotate refresh token, issue new access token
router.post('/refresh', refreshHandler);

// POST /api/auth/logout — Invalidate refresh token
router.post('/logout', authenticate, logoutHandler);

// GET /api/auth/me — Get current user profile
router.get('/me', authenticate, getMeHandler);

router.post(
  '/token-exchange',
  authenticate,
  authorize(UserRole.SUPPLIER),
  validate(z.object({ token: z.string().min(32).max(512).regex(/^[\w.-]+$/) })),
  async (req, res, next) => {
    try {
      const rfqId = await redeemSupplierInvitation(req.user!.userId, req.body.token);
      sendSuccess(res, { rfqId });
    } catch (error) {
      next(error);
    }
  },
);

export default router;
