import { reportService } from '../services/reportService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { todayDateOnly } from '../utils/dates.js';
import { sendSuccess } from '../utils/http.js';

function slugifyFilePart(text = '') {
  return String(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export const reportController = {
  summary: asyncHandler(async (req, res) => {
    const data = reportService.summary(req.validated.query);
    return sendSuccess(res, data);
  }),

  activity: asyncHandler(async (req, res) => {
    const data = reportService.activity(req.validated.query);
    return sendSuccess(res, data);
  }),

  departments: asyncHandler(async (req, res) => {
    const data = reportService.departments(req.validated.query);
    return sendSuccess(res, data);
  }),

  exportDepartmentsExcel: asyncHandler(async (req, res) => {
    const { buffer, reportData } = await reportService.exportDepartmentsExcel(req.user, req.validated.query);
    const scope = reportData.scopeArea ? slugifyFilePart(reportData.scopeArea.name) : 'departamentos';
    const filename = `informe-${scope}-${todayDateOnly()}.xlsx`;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(buffer);
  }),

  exportDepartmentsPdf: asyncHandler(async (req, res) => {
    const { buffer, reportData } = await reportService.exportDepartmentsPdf(req.user, req.validated.query);
    const scope = reportData.scopeArea ? slugifyFilePart(reportData.scopeArea.name) : 'departamentos';
    const filename = `informe-${scope}-${todayDateOnly()}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(buffer);
  })
};
