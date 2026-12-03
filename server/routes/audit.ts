import type { MediaType } from '@server/constants/media';
import { getRepository } from '@server/datasource';
import AuditLog, { AuditAction } from '@server/entity/AuditLog';
import logger from '@server/logger';
import { Router } from 'express';
import type { FindOptionsWhere } from 'typeorm';

const auditRoutes = Router();

const AUDIT_ACTIONS = Object.values(AuditAction);

auditRoutes.get('/', async (req, res, next) => {
  const pageSize = Math.min(Number(req.query.take) || 25, 100);
  const skip = Number(req.query.skip) || 0;

  try {
    const where: FindOptionsWhere<AuditLog> = {};

    const action = req.query.action as string | undefined;
    if (action && AUDIT_ACTIONS.includes(action as AuditAction)) {
      where.action = action as AuditAction;
    }

    if (req.query.userId) {
      where.userId = Number(req.query.userId);
    }

    if (req.query.requestId) {
      where.requestId = Number(req.query.requestId);
    }

    if (req.query.mediaType === 'movie' || req.query.mediaType === 'tv') {
      where.mediaType = req.query.mediaType as MediaType;
    }

    const [results, resultCount] = await getRepository(AuditLog).findAndCount({
      where,
      order: { id: 'DESC' },
      take: pageSize,
      skip,
    });

    return res.status(200).json({
      pageInfo: {
        pages: Math.ceil(resultCount / pageSize),
        pageSize,
        results: resultCount,
        page: Math.ceil(skip / pageSize) + 1,
      },
      results,
    });
  } catch (e) {
    logger.error('Something went wrong retrieving the audit log', {
      label: 'API',
      errorMessage: e.message,
    });
    return next({ status: 500, message: 'Unable to retrieve the audit log.' });
  }
});

auditRoutes.get('/actions', (_req, res) => {
  return res.status(200).json({
    actions: AUDIT_ACTIONS,
  });
});

export default auditRoutes;
