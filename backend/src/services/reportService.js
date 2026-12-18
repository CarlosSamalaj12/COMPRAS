import {
  ACTIVITY_CATEGORIES,
  PROCESSED_STATUSES,
  REQUEST_STATUS,
  REQUEST_STATUS_VALUES
} from '../config/constants.js';
import { areaModel } from '../models/areaModel.js';
import { requestModel } from '../models/requestModel.js';
import { activityService } from './activityService.js';
import { buildDepartmentExcelBuffer, buildDepartmentPdfBuffer } from './reportExportService.js';

export const reportService = {
  summary(query = {}) {
    const baseFilters = {
      areaId: query.areaId ?? null,
      from: query.from,
      to: query.to
    };
    const { statusRows, areaRows, trendRows } = requestModel.aggregate(baseFilters);

    const counts = Object.fromEntries(REQUEST_STATUS_VALUES.map((status) => [status, 0]));
    for (const row of statusRows) counts[row.status] = row.total;

    const total = statusRows.reduce((sum, row) => sum + row.total, 0);
    const procesadas = PROCESSED_STATUSES.reduce((sum, status) => sum + counts[status], 0);

    const { items, total: filteredTotal } = requestModel.list({
      ...baseFilters,
      status: query.status || undefined,
      page: 1,
      limit: 200
    });

    return {
      generatedAt: new Date().toISOString(),
      filters: {
        from: query.from ?? null,
        to: query.to ?? null,
        areaId: query.areaId ?? null,
        status: query.status ?? null
      },
      metrics: {
        total,
        procesadas,
        pendientes: counts[REQUEST_STATUS.NO_PROCESADO],
        enCotizacion: counts[REQUEST_STATUS.EN_COTIZACION],
        enTransito: counts[REQUEST_STATUS.EN_TRANSITO],
        enBodega: counts[REQUEST_STATUS.EN_BODEGA],
        entregaParcial: counts[REQUEST_STATUS.ENTREGA_PARCIAL],
        entregadas: counts[REQUEST_STATUS.ENTREGADO],
        canceladas: counts[REQUEST_STATUS.CANCELADO],
        noAutorizadas: counts[REQUEST_STATUS.NO_AUTORIZADO]
      },
      byStatus: REQUEST_STATUS_VALUES.map((status) => ({ status, total: counts[status] })),
      byArea: areaRows,
      trend: trendRows,
      items,
      filteredTotal
    };
  },

  activity(query = {}) {
    return activityService.list(query);
  },

  departments(query = {}, { itemLimit = 250 } = {}) {
    const baseFilters = {
      areaId: query.areaId ?? null,
      from: query.from,
      to: query.to,
      status: query.status || undefined
    };

    const scopeArea = query.areaId != null ? areaModel.findById(query.areaId) : null;
    const departments = requestModel.departmentBreakdown(baseFilters);
    const { items, total: filteredTotal } = requestModel.list({
      ...baseFilters,
      page: 1,
      limit: itemLimit
    });

    const emptyStatusMap = Object.fromEntries(REQUEST_STATUS_VALUES.map((s) => [s, 0]));
    const totals = departments.reduce(
      (acc, dept) => {
        acc.totalRequests += dept.totalRequests;
        acc.inProgress += dept.inProgress;
        acc.totalProducts += dept.totalProducts;
        acc.totalUnits += dept.totalUnits;
        acc.deliveredProducts += dept.deliveredProducts;
        acc.pendingProducts += dept.pendingProducts;
        for (const status of REQUEST_STATUS_VALUES) {
          acc.byStatus[status] += dept.byStatus[status] || 0;
        }
        return acc;
      },
      {
        totalRequests: 0,
        inProgress: 0,
        totalProducts: 0,
        totalUnits: 0,
        deliveredProducts: 0,
        pendingProducts: 0,
        byStatus: emptyStatusMap,
        deliveryRate: 0
      }
    );

    const effectiveTotal = Math.max(
      0,
      totals.totalRequests -
        (totals.byStatus[REQUEST_STATUS.CANCELADO] || 0) -
        (totals.byStatus[REQUEST_STATUS.NO_AUTORIZADO] || 0)
    );
    totals.deliveryRate =
      effectiveTotal > 0
        ? Math.round(((totals.byStatus[REQUEST_STATUS.ENTREGADO] || 0) / effectiveTotal) * 100)
        : 0;

    return {
      generatedAt: new Date().toISOString(),
      filters: {
        from: query.from ?? null,
        to: query.to ?? null,
        areaId: query.areaId ?? null,
        status: query.status ?? null
      },
      scopeArea: scopeArea ? { id: scopeArea.id, name: scopeArea.name } : null,
      totals,
      departments,
      items,
      filteredTotal
    };
  },

  async exportDepartmentsExcel(user, query = {}) {
    const reportData = this.departments(query, { itemLimit: 500 });
    const buffer = await buildDepartmentExcelBuffer(reportData, user);
    activityService.record(user, {
      category: ACTIVITY_CATEGORIES.CONFIG,
      action: 'report.exported_excel',
      tone: 'green',
      entityType: 'report',
      entityId: reportData.scopeArea?.id ?? null,
      title: reportData.scopeArea
        ? `Exportó Excel · ${reportData.scopeArea.name}`
        : 'Exportó Excel · Informe por departamento',
      changeSummary: `Formato XLSX · ${reportData.totals.totalRequests} solicitudes`,
      details: `${reportData.departments.length} departamento(s)${query.status ? ` · Estado: ${query.status}` : ''}`
    });
    return { buffer, reportData };
  },

  async exportDepartmentsPdf(user, query = {}) {
    const reportData = this.departments(query, { itemLimit: 500 });
    const buffer = await buildDepartmentPdfBuffer(reportData, user);
    activityService.record(user, {
      category: ACTIVITY_CATEGORIES.CONFIG,
      action: 'report.exported_pdf',
      tone: 'violet',
      entityType: 'report',
      entityId: reportData.scopeArea?.id ?? null,
      title: reportData.scopeArea
        ? `Exportó PDF · ${reportData.scopeArea.name}`
        : 'Exportó PDF · Informe por departamento',
      changeSummary: `Formato PDF · ${reportData.totals.totalRequests} solicitudes`,
      details: `${reportData.departments.length} departamento(s)${query.status ? ` · Estado: ${query.status}` : ''}`
    });
    return { buffer, reportData };
  }
};
