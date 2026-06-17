// ============================================================
// AVI Meet — Health Check Route
// ============================================================

import { Router, Request, Response } from 'express';

const router = Router();

router.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'avi-meet-server',
  });
});

export default router;
