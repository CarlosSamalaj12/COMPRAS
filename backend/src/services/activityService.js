import { ACTIVITY_CATEGORIES } from '../config/constants.js';
import { activityLogModel } from '../models/activityLogModel.js';
import { emitActivityCreated } from './socketService.js';

export const activityService = {
  record(actor, payload) {
    try {
      const entry = activityLogModel.create({
        ...payload,
        actorId: actor?.id ?? null,
        actorName: actor?.name || 'Sistema',
        actorRole: actor?.role || ''
      });
      if (entry) emitActivityCreated(entry);
      return entry;
    } catch (error) {
      console.error('[activity] record error:', error);
      return null;
    }
  },

  list(query = {}) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 30;
    const filters = {
      category: query.category || undefined,
      from: query.from || undefined,
      to: query.to || undefined,
      search: query.search || undefined
    };

    const counts = activityLogModel.countsByCategory(filters);
    const { items, total } = activityLogModel.list({ ...filters, page, limit });

    return {
      generatedAt: new Date().toISOString(),
      items,
      counts,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit))
      }
    };
  }
};

export { ACTIVITY_CATEGORIES };
