import { all, get, run, transaction } from '../config/database.js';
import { nowIso } from '../utils/dates.js';

function toRequest(row) {
  if (!row) return null;
  return {
    id: row.id,
    areaId: row.area_id ?? null,
    areaName: row.area_name,
    requesterId: row.requester_id ?? null,
    requesterName: row.requester_name,
    assignedToId: row.assigned_to_id ?? null,
    assignedToName: row.assigned_to_name,
    quantity: row.quantity,
    description: row.description,
    photoUrl: row.photo_url,
    requestDate: row.request_date,
    supplierContact: row.supplier_contact,
    supplierDetails: row.supplier_details,
    notes: row.notes,
    status: row.status,
    approvalStatus: row.approval_status || 'none',
    approvalRequestedById: row.approval_requested_by_id ?? null,
    approvalRequestedByName: row.approval_requested_by_name || '',
    approvalRequestedAt: row.approval_requested_at ?? null,
    approvalTargetId: row.approval_target_id ?? null,
    approvalTargetName: row.approval_target_name || '',
    approvalRequestNote: row.approval_request_note || '',
    approvalDecidedById: row.approval_decided_by_id ?? null,
    approvalDecidedByName: row.approval_decided_by_name || '',
    approvalDecidedAt: row.approval_decided_at ?? null,
    approvalDecisionNote: row.approval_decision_note || '',
    receiptStatus: row.receipt_status || 'none',
    receiptConfirmedById: row.receipt_confirmed_by_id ?? null,
    receiptConfirmedByName: row.receipt_confirmed_by_name || '',
    receiptConfirmedAt: row.receipt_confirmed_at ?? null,
    receiptNote: row.receipt_note || '',
    nudgeCount: Number(row.nudge_count ?? 0),
    lastNudgeAt: row.last_nudge_at ?? null,
    lastNudgeById: row.last_nudge_by_id ?? null,
    lastNudgeByName: row.last_nudge_by_name || '',
    lastNudgeNote: row.last_nudge_note || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function toItem(row) {
  return {
    id: row.id,
    quantity: row.quantity,
    description: row.description,
    delivered: Boolean(row.delivered),
    deliveredAt: row.delivered_at ?? null,
    deliveredById: row.delivered_by_id ?? null,
    deliveredByName: row.delivered_by_name || ''
  };
}

function groupByRequest(rows) {
  const map = new Map();
  for (const row of rows) {
    if (!map.has(row.request_id)) map.set(row.request_id, []);
    map.get(row.request_id).push(row);
  }
  return map;
}

/** Adjunta el listado de productos y las fotos de cada solicitud. */
function hydrate(rows) {
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);
  const placeholders = ids.map(() => '?').join(', ');
  const itemRows = all(
    `SELECT * FROM request_items WHERE request_id IN (${placeholders}) ORDER BY request_id, position, id`,
    ids
  );
  const photoRows = all(
    `SELECT * FROM request_photos WHERE request_id IN (${placeholders}) ORDER BY request_id, position, id`,
    ids
  );
  const itemsByRequest = groupByRequest(itemRows);
  const photosByRequest = groupByRequest(photoRows);

  return rows.map((row) => {
    const request = toRequest(row);
    const itemRowsForRequest = itemsByRequest.get(row.id) ?? [];
    const photoRowsForRequest = photosByRequest.get(row.id) ?? [];

    request.items =
      itemRowsForRequest.length > 0
        ? itemRowsForRequest.map(toItem)
        : [
            {
              id: null,
              quantity: row.quantity,
              description: row.description,
              delivered: row.status === 'Entregado a Depto.',
              deliveredAt: row.status === 'Entregado a Depto.' ? row.updated_at : null,
              deliveredById: null,
              deliveredByName: ''
            }
          ];
    const deliveredItemsCount = request.items.filter((item) => item.delivered).length;
    request.deliverySummary = {
      total: request.items.length,
      delivered: deliveredItemsCount,
      pending: Math.max(0, request.items.length - deliveredItemsCount)
    };
    request.photos =
      photoRowsForRequest.length > 0
        ? photoRowsForRequest.map((photo) => photo.url)
        : row.photo_url
          ? [row.photo_url]
          : [];

    return request;
  });
}

function toHistory(row) {
  return {
    id: row.id,
    requestId: row.request_id,
    fromStatus: row.from_status,
    toStatus: row.to_status,
    changedById: row.changed_by_id ?? null,
    changedByName: row.changed_by_name,
    note: row.note,
    createdAt: row.created_at
  };
}

function buildWhere(filters = {}) {
  const where = [];
  const params = [];

  if (filters.areaId != null) {
    where.push('area_id = ?');
    params.push(filters.areaId);
  }
  if (filters.assignedToId != null) {
    where.push('assigned_to_id = ?');
    params.push(filters.assignedToId);
  }
  if (filters.status) {
    where.push('status = ?');
    params.push(filters.status);
  } else if (Array.isArray(filters.includeStatuses)) {
    if (filters.includeStatuses.length === 0) {
      where.push('1 = 0');
    } else {
      where.push(`status IN (${filters.includeStatuses.map(() => '?').join(', ')})`);
      params.push(...filters.includeStatuses);
    }
  } else if (Array.isArray(filters.excludeStatuses) && filters.excludeStatuses.length > 0) {
    where.push(`status NOT IN (${filters.excludeStatuses.map(() => '?').join(', ')})`);
    params.push(...filters.excludeStatuses);
  }
  if (filters.approvalStatus) {
    where.push('approval_status = ?');
    params.push(filters.approvalStatus);
  }
  if (filters.from) {
    where.push('request_date >= ?');
    params.push(filters.from);
  }
  if (filters.to) {
    where.push('request_date <= ?');
    params.push(filters.to);
  }
  if (filters.search) {
    where.push(
      `(description LIKE ? OR area_name LIKE ? OR requester_name LIKE ? OR assigned_to_name LIKE ?
        OR supplier_contact LIKE ? OR supplier_details LIKE ? OR notes LIKE ?
        OR EXISTS (SELECT 1 FROM request_items ri WHERE ri.request_id = requests.id AND ri.description LIKE ?))`
    );
    const like = `%${filters.search}%`;
    params.push(like, like, like, like, like, like, like, like);
  }

  return { clause: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

export const requestModel = {
  list({ page = 1, limit = 12, ...filters } = {}) {
    const { clause, params } = buildWhere(filters);
    const total = Number(get(`SELECT COUNT(*) AS total FROM requests ${clause}`, params).total);
    const offset = (page - 1) * limit;
    const items = hydrate(
      all(
        `SELECT * FROM requests ${clause} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      )
    );

    return { items, total };
  },

  findById(id) {
    const row = get('SELECT * FROM requests WHERE id = ?', [id]);
    if (!row) return null;
    return hydrate([row])[0];
  },

  create(data) {
    const now = nowIso();
    const items = data.items ?? [];
    const photos = data.photos ?? [];
    const firstItem = items[0] ?? { quantity: 1, description: '' };
    // Columnas resumen para compatibilidad y búsqueda rápida.
    const summary = items
      .map((item) => `${item.quantity} × ${item.description}`)
      .join(' · ')
      .slice(0, 300);

    const id = transaction(() => {
      const result = run(
        `INSERT INTO requests (
           area_id, area_name, requester_id, requester_name, assigned_to_id, assigned_to_name,
           quantity, description, photo_url, request_date, supplier_contact, supplier_details,
           notes, status, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          data.areaId ?? null,
          data.areaName,
          data.requesterId ?? null,
          data.requesterName,
          data.assignedToId ?? null,
          data.assignedToName,
          firstItem.quantity,
          summary || firstItem.description,
          photos[0] ?? '',
          data.requestDate,
          data.supplierContact ?? '',
          data.supplierDetails ?? '',
          data.notes ?? '',
          data.status,
          now,
          now
        ]
      );
      const requestId = result.lastInsertRowid;

      items.forEach((item, index) => {
        run(
          'INSERT INTO request_items (request_id, position, quantity, description) VALUES (?, ?, ?, ?)',
          [requestId, index, item.quantity, item.description]
        );
      });
      photos.forEach((url, index) => {
        run('INSERT INTO request_photos (request_id, position, url) VALUES (?, ?, ?)', [
          requestId,
          index,
          url
        ]);
      });

      return requestId;
    });

    return this.findById(id);
  },

  updateStatus(id, status) {
    run('UPDATE requests SET status = ?, updated_at = ? WHERE id = ?', [status, nowIso(), id]);
    return this.findById(id);
  },

  updateSupplier(id, { supplierContact, supplierDetails, notes, status = null }) {
    const current = this.findById(id);
    if (!current) return null;
    const now = nowIso();
    run(
      `UPDATE requests
       SET supplier_contact = ?, supplier_details = ?, notes = ?, status = ?, updated_at = ?
       WHERE id = ?`,
      [
        supplierContact !== undefined ? supplierContact : current.supplierContact,
        supplierDetails !== undefined ? supplierDetails : current.supplierDetails,
        notes !== undefined ? notes : current.notes,
        status || current.status,
        now,
        id
      ]
    );
    return this.findById(id);
  },

  listActiveForSchedule({ excludeStatuses = [], limit = 120 } = {}) {
    const where = [];
    const params = [];
    if (excludeStatuses.length > 0) {
      where.push(`status NOT IN (${excludeStatuses.map(() => '?').join(', ')})`);
      params.push(...excludeStatuses);
    }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    return hydrate(
      all(
        `SELECT * FROM requests ${clause} ORDER BY request_date ASC, created_at ASC, id ASC LIMIT ?`,
        [...params, limit]
      )
    );
  },

  updateDeliveredItems(requestId, deliveredItemIds, { userId = null, userName = '', status = null } = {}) {
    const now = nowIso();
    const deliveredSet = new Set(deliveredItemIds.map(Number));

    transaction(() => {
      const existingItems = all('SELECT id, delivered FROM request_items WHERE request_id = ?', [requestId]);
      for (const item of existingItems) {
        const nextDelivered = deliveredSet.has(item.id) ? 1 : 0;
        const wasDelivered = Number(item.delivered) === 1;
        if (nextDelivered === 1 && !wasDelivered) {
          run(
            `UPDATE request_items
             SET delivered = 1, delivered_at = ?, delivered_by_id = ?, delivered_by_name = ?
             WHERE id = ?`,
            [now, userId, userName, item.id]
          );
        } else if (nextDelivered === 0 && wasDelivered) {
          run(
            `UPDATE request_items
             SET delivered = 0, delivered_at = NULL, delivered_by_id = NULL, delivered_by_name = ''
             WHERE id = ?`,
            [item.id]
          );
        }
      }

      if (status) {
        run('UPDATE requests SET status = ?, updated_at = ? WHERE id = ?', [status, now, requestId]);
      } else {
        run('UPDATE requests SET updated_at = ? WHERE id = ?', [now, requestId]);
      }
    });

    return this.findById(requestId);
  },

  markAllItemsDelivered(requestId, { userId = null, userName = '' } = {}) {
    const now = nowIso();
    run(
      `UPDATE request_items
       SET delivered = 1,
           delivered_at = COALESCE(delivered_at, ?),
           delivered_by_id = COALESCE(delivered_by_id, ?),
           delivered_by_name = CASE WHEN delivered_by_name = '' THEN ? ELSE delivered_by_name END
       WHERE request_id = ?`,
      [now, userId, userName, requestId]
    );
  },

  addHistory({ requestId, fromStatus, toStatus, changedById, changedByName, note = '' }) {
    run(
      `INSERT INTO request_status_history
         (request_id, from_status, to_status, changed_by_id, changed_by_name, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [requestId, fromStatus ?? null, toStatus, changedById ?? null, changedByName, note, nowIso()]
    );
  },

  listHistory(requestId) {
    return all(
      'SELECT * FROM request_status_history WHERE request_id = ? ORDER BY created_at ASC, id ASC',
      [requestId]
    ).map(toHistory);
  },

  countsByStatus(filters = {}) {
    const { clause, params } = buildWhere(filters);
    const rows = all(`SELECT status, COUNT(*) AS total FROM requests ${clause} GROUP BY status`, params);
    return Object.fromEntries(rows.map((row) => [row.status, Number(row.total)]));
  },

  listPendingApprovals(limit = 50) {
    const rows = all(
      `SELECT * FROM requests
       WHERE approval_status = 'pending'
         AND status NOT IN ('Entregado a Depto.', 'Se Cancelo el pedido', 'No Autorizado')
       ORDER BY approval_requested_at ASC, id ASC
       LIMIT ?`,
      [limit]
    );
    return hydrate(rows);
  },

  listReceiptIssues(limit = 30) {
    const rows = all(
      `SELECT * FROM requests
       WHERE receipt_status = 'issue'
       ORDER BY receipt_confirmed_at DESC, id DESC
       LIMIT ?`,
      [limit]
    );
    return hydrate(rows);
  },

  updateReceipt(id, { receiptStatus, userId = null, userName = '', confirmedAt = null, note = '' }) {
    const now = nowIso();
    run(
      `UPDATE requests
       SET receipt_status = ?, receipt_confirmed_by_id = ?, receipt_confirmed_by_name = ?,
           receipt_confirmed_at = ?, receipt_note = ?, updated_at = ?
       WHERE id = ?`,
      [receiptStatus, userId, userName, confirmedAt, note, now, id]
    );
    return this.findById(id);
  },

  recordNudge(id, { userId = null, userName = '', note = '' }) {
    const now = nowIso();
    run(
      `UPDATE requests
       SET nudge_count = COALESCE(nudge_count, 0) + 1,
           last_nudge_at = ?, last_nudge_by_id = ?, last_nudge_by_name = ?,
           last_nudge_note = ?, updated_at = ?
       WHERE id = ?`,
      [now, userId, userName, note, now, id]
    );
    return this.findById(id);
  },

  updateApproval(id, fields) {
    const now = nowIso();
    const sets = ['updated_at = ?'];
    const params = [now];
    const map = {
      approvalStatus: 'approval_status',
      approvalRequestedById: 'approval_requested_by_id',
      approvalRequestedByName: 'approval_requested_by_name',
      approvalRequestedAt: 'approval_requested_at',
      approvalTargetId: 'approval_target_id',
      approvalTargetName: 'approval_target_name',
      approvalRequestNote: 'approval_request_note',
      approvalDecidedById: 'approval_decided_by_id',
      approvalDecidedByName: 'approval_decided_by_name',
      approvalDecidedAt: 'approval_decided_at',
      approvalDecisionNote: 'approval_decision_note',
      status: 'status'
    };
    for (const [key, column] of Object.entries(map)) {
      if (fields[key] !== undefined) {
        sets.push(`${column} = ?`);
        params.push(fields[key]);
      }
    }
    params.push(id);
    run(`UPDATE requests SET ${sets.join(', ')} WHERE id = ?`, params);
    return this.findById(id);
  },

  aggregate(filters = {}) {
    const { clause, params } = buildWhere(filters);
    const statusRows = all(
      `SELECT status, COUNT(*) AS total FROM requests ${clause} GROUP BY status`,
      params
    );
    const areaRows = all(
      `SELECT COALESCE(area_name, 'Área eliminada') AS area_name, COUNT(*) AS total,
              SUM(CASE WHEN status = 'Entregado a Depto.' THEN 1 ELSE 0 END) AS delivered
       FROM requests ${clause}
       GROUP BY area_name
       ORDER BY total DESC, area_name COLLATE NOCASE ASC`,
      params
    );
    const trendRows = all(
      `SELECT request_date, COUNT(*) AS total,
              SUM(CASE WHEN status = 'Entregado a Depto.' THEN 1 ELSE 0 END) AS delivered
       FROM requests ${clause}
       GROUP BY request_date
       ORDER BY request_date ASC`,
      params
    );

    return {
      statusRows: statusRows.map((row) => ({ status: row.status, total: Number(row.total) })),
      areaRows: areaRows.map((row) => ({
        areaName: row.area_name,
        total: Number(row.total),
        delivered: Number(row.delivered)
      })),
      trendRows: trendRows.map((row) => ({
        date: row.request_date,
        total: Number(row.total),
        delivered: Number(row.delivered)
      }))
    };
  },

  departmentBreakdown(filters = {}) {
    const { clause, params } = buildWhere(filters);
    const rows = all(
      `SELECT
         r.area_id AS area_id,
         COALESCE(r.area_name, 'Área eliminada') AS area_name,
         COUNT(DISTINCT r.id) AS total_requests,
         SUM(CASE WHEN r.status = 'No Procesado' THEN 1 ELSE 0 END) AS no_procesado,
         SUM(CASE WHEN r.status = 'En cotización' THEN 1 ELSE 0 END) AS en_cotizacion,
         SUM(CASE WHEN r.status = 'En Transito' THEN 1 ELSE 0 END) AS en_transito,
         SUM(CASE WHEN r.status = 'En Bodega' THEN 1 ELSE 0 END) AS en_bodega,
         SUM(CASE WHEN r.status = 'Entrega parcial' THEN 1 ELSE 0 END) AS entrega_parcial,
         SUM(CASE WHEN r.status = 'Entregado a Depto.' THEN 1 ELSE 0 END) AS entregado,
         SUM(CASE WHEN r.status = 'Se Cancelo el pedido' THEN 1 ELSE 0 END) AS cancelado,
         SUM(CASE WHEN r.status = 'No Autorizado' THEN 1 ELSE 0 END) AS no_autorizado
       FROM requests r
       ${clause}
       GROUP BY r.area_id, COALESCE(r.area_name, 'Área eliminada')
       ORDER BY total_requests DESC, area_name COLLATE NOCASE ASC`,
      params
    );

    const itemStatsRows = all(
      `SELECT
         r.area_id AS area_id,
         COALESCE(r.area_name, 'Área eliminada') AS area_name,
         COUNT(ri.id) AS total_products,
         COALESCE(SUM(ri.quantity), 0) AS total_units,
         SUM(CASE WHEN ri.delivered = 1 THEN 1 ELSE 0 END) AS delivered_products,
         SUM(
           CASE
             WHEN ri.delivered = 0 AND r.status NOT IN ('Se Cancelo el pedido', 'No Autorizado')
             THEN 1 ELSE 0
           END
         ) AS pending_products
       FROM requests r
       JOIN request_items ri ON ri.request_id = r.id
       ${clause}
       GROUP BY r.area_id, COALESCE(r.area_name, 'Área eliminada')`,
      params
    );

    const itemMap = new Map(
      itemStatsRows.map((row) => [`${row.area_id ?? 'null'}::${row.area_name}`, row])
    );

    return rows.map((row) => {
      const key = `${row.area_id ?? 'null'}::${row.area_name}`;
      const stats = itemMap.get(key);
      const total = Number(row.total_requests);
      const delivered = Number(row.entregado);
      const cancelled = Number(row.cancelado);
      const unauthorized = Number(row.no_autorizado);
      const inProgress =
        Number(row.no_procesado) +
        Number(row.en_cotizacion) +
        Number(row.en_transito) +
        Number(row.en_bodega) +
        Number(row.entrega_parcial);
      const effectiveTotal = Math.max(0, total - cancelled - unauthorized);

      return {
        areaId: row.area_id ?? null,
        areaName: row.area_name,
        totalRequests: total,
        inProgress,
        deliveryRate: effectiveTotal > 0 ? Math.round((delivered / effectiveTotal) * 100) : 0,
        totalProducts: Number(stats?.total_products ?? 0),
        totalUnits: Number(stats?.total_units ?? 0),
        deliveredProducts: Number(stats?.delivered_products ?? 0),
        pendingProducts: Number(stats?.pending_products ?? 0),
        byStatus: {
          'No Procesado': Number(row.no_procesado),
          'En cotización': Number(row.en_cotizacion),
          'En Transito': Number(row.en_transito),
          'En Bodega': Number(row.en_bodega),
          'Entrega parcial': Number(row.entrega_parcial),
          'Entregado a Depto.': delivered,
          'Se Cancelo el pedido': cancelled,
          'No Autorizado': unauthorized
        }
      };
    });
  }
};
