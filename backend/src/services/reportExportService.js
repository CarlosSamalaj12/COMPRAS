import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { REQUEST_STATUS } from '../config/constants.js';

const BRAND_HEX = '123C2B';
const BRAND_SOFT_HEX = 'E5EFE9';
const SURFACE_ZEBRA_HEX = 'FAF9F6';
const BORDER_HEX = 'CFCBC0';
const INK_HEX = '17211C';
const MUTED_HEX = '5F6A64';

const STATUS_FILLS = {
  [REQUEST_STATUS.NO_PROCESADO]: { bg: 'EEF0EE', fg: '5F6A64' },
  [REQUEST_STATUS.EN_COTIZACION]: { bg: 'EDE7FB', fg: '6532C4' },
  [REQUEST_STATUS.EN_TRANSITO]: { bg: 'DBF2F8', fg: '0B6F8A' },
  [REQUEST_STATUS.EN_BODEGA]: { bg: 'D9F2EE', fg: '0E746B' },
  [REQUEST_STATUS.ENTREGA_PARCIAL]: { bg: 'FBEFD8', fg: 'A8620A' },
  [REQUEST_STATUS.ENTREGADO]: { bg: 'DFF3E8', fg: '157347' },
  [REQUEST_STATUS.CANCELADO]: { bg: 'E3E6E3', fg: '39433D' },
  [REQUEST_STATUS.NO_AUTORIZADO]: { bg: 'FDE8E6', fg: 'B42318' }
};

function formatGenerationMeta(iso, user) {
  const date = iso ? new Date(iso) : new Date();
  const dateText = new Intl.DateTimeFormat('es', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).format(date);
  const timeText = new Intl.DateTimeFormat('es', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).format(date);
  return {
    dateText,
    timeText,
    generatedBy: user?.name || 'Sistema',
    generatedRole: user?.role || ''
  };
}

function formatDateShort(dateOnly) {
  if (!dateOnly) return '—';
  const [y, m, d] = String(dateOnly).split('-');
  if (!y || !m || !d) return dateOnly;
  return `${d}/${m}/${y}`;
}

function formatPeriod(filters) {
  if (!filters?.from && !filters?.to) return 'Todo el historial';
  const from = filters.from ? formatDateShort(filters.from) : 'Inicio';
  const to = filters.to ? formatDateShort(filters.to) : 'Hoy';
  return `${from} al ${to}`;
}

function formatRequestProducts(request) {
  const items = request.items || [];
  if (items.length === 0) return `${request.quantity}× ${request.description}`;
  const showDeliveryTag =
    request.status === REQUEST_STATUS.ENTREGA_PARCIAL ||
    items.some((item) => item.delivered);
  return items
    .map((item) => {
      const tag = showDeliveryTag ? (item.delivered ? ' [Entregado]' : ' [Falta]') : '';
      return `• ${item.quantity}× ${item.description}${tag}`;
    })
    .join('\n');
}

function formatDeliveryProgress(request) {
  const summary = request.deliverySummary;
  if (!summary || summary.total === 0) return '—';
  if (request.status === REQUEST_STATUS.CANCELADO) return 'Cancelado';
  if (request.status === REQUEST_STATUS.NO_AUTORIZADO) return 'No autorizado';
  if (request.status === REQUEST_STATUS.ENTREGADO || summary.pending === 0) {
    return `${summary.delivered}/${summary.total} (100%)`;
  }
  return `${summary.delivered}/${summary.total} (faltan ${summary.pending})`;
}

const THIN_BORDER = {
  top: { style: 'thin', color: { argb: `FF${BORDER_HEX}` } },
  left: { style: 'thin', color: { argb: `FF${BORDER_HEX}` } },
  bottom: { style: 'thin', color: { argb: `FF${BORDER_HEX}` } },
  right: { style: 'thin', color: { argb: `FF${BORDER_HEX}` } }
};

const HEADER_BORDER = {
  top: { style: 'medium', color: { argb: `FF${BRAND_HEX}` } },
  left: { style: 'thin', color: { argb: 'FF2E5B47' } },
  bottom: { style: 'medium', color: { argb: `FF${BRAND_HEX}` } },
  right: { style: 'thin', color: { argb: 'FF2E5B47' } }
};

const TOTAL_BORDER = {
  top: { style: 'medium', color: { argb: `FF${BRAND_HEX}` } },
  left: { style: 'thin', color: { argb: `FF${BORDER_HEX}` } },
  bottom: { style: 'double', color: { argb: `FF${BRAND_HEX}` } },
  right: { style: 'thin', color: { argb: `FF${BORDER_HEX}` } }
};

function setupSheetHeaderBlock(sheet, { colCount, title, subtitle, meta, period, statusFilter }) {
  const lastCol = sheet.getColumn(colCount).letter;

  sheet.pageSetup = {
    paperSize: 9, // A4
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: {
      left: 0.35,
      right: 0.35,
      top: 0.65,
      bottom: 0.6,
      header: 0.25,
      footer: 0.25
    }
  };

  sheet.headerFooter = {
    oddHeader: `&L&BCompras · ${title}&RFecha: ${meta.dateText} · Hora: ${meta.timeText}`,
    oddFooter: `&LGenerado por: ${meta.generatedBy}&RPágina &P de &N`
  };

  // Fila 1: Banner principal
  sheet.mergeCells(`A1:${lastCol}1`);
  const titleCell = sheet.getCell('A1');
  titleCell.value = `COMPRAS · ${title.toUpperCase()}`;
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${BRAND_HEX}` } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(1).height = 28;

  // Fila 2: Subtítulo
  sheet.mergeCells(`A2:${lastCol}2`);
  const subCell = sheet.getCell('A2');
  subCell.value = subtitle;
  subCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: `FF${INK_HEX}` } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${BRAND_SOFT_HEX}` } };
  subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(2).height = 20;

  // Filas 3 y 4: Metadatos con bordes (Fecha, Hora, Generado por, Periodo, Estado)
  const mid = Math.max(2, Math.floor(colCount / 2));
  const midLetter = sheet.getColumn(mid).letter;
  const nextLetter = sheet.getColumn(mid + 1).letter;

  sheet.mergeCells(`A3:${midLetter}3`);
  sheet.mergeCells(`${nextLetter}3:${lastCol}3`);
  sheet.mergeCells(`A4:${midLetter}4`);
  sheet.mergeCells(`${nextLetter}4:${lastCol}4`);

  const metaCells = [
    ['A3', `Fecha de generación: ${meta.dateText}   |   Hora: ${meta.timeText}`],
    [`${nextLetter}3`, `Generado por: ${meta.generatedBy}`],
    ['A4', `Periodo consultado: ${period}`],
    [`${nextLetter}4`, `Filtro de estado: ${statusFilter || 'Todos los estados'}`]
  ];
  for (const [ref, text] of metaCells) {
    const cell = sheet.getCell(ref);
    cell.value = text;
    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: `FF${INK_HEX}` } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${SURFACE_ZEBRA_HEX}` } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  }
  for (const r of [3, 4]) {
    sheet.getRow(r).height = 19;
    for (let c = 1; c <= colCount; c += 1) {
      sheet.getRow(r).getCell(c).border = THIN_BORDER;
    }
  }

  // Fila 5: separador
  sheet.getRow(5).height = 8;
}

export async function buildDepartmentExcelBuffer(reportData, user) {
  const workbook = new ExcelJS.Workbook();
  const meta = formatGenerationMeta(reportData.generatedAt, user);
  const period = formatPeriod(reportData.filters);
  const scopeLabel = reportData.scopeArea
    ? `Departamento: ${reportData.scopeArea.name}`
    : 'Consolidado de todos los departamentos';
  const mainTitle = reportData.scopeArea
    ? `Informe por Departamento — ${reportData.scopeArea.name}`
    : 'Informe Detallado por Departamento';

  workbook.creator = meta.generatedBy;
  workbook.created = new Date();
  workbook.modified = new Date();

  // ================= HOJA 1: RESUMEN POR DEPARTAMENTO =================
  const summarySheet = workbook.addWorksheet('Resumen por Depto.', {
    views: [{ state: 'frozen', ySplit: 6 }]
  });

  summarySheet.columns = [
    { key: 'areaName', width: 24 },
    { key: 'totalRequests', width: 12 },
    { key: 'totalProducts', width: 12 },
    { key: 'totalUnits', width: 11 },
    { key: 'noProcesado', width: 13 },
    { key: 'enCotizacion', width: 13 },
    { key: 'enTransito', width: 12 },
    { key: 'enBodega', width: 12 },
    { key: 'entregaParcial', width: 14 },
    { key: 'entregado', width: 12 },
    { key: 'cancelado', width: 12 },
    { key: 'noAutorizado', width: 14 },
    { key: 'deliveryRate', width: 12 }
  ];

  setupSheetHeaderBlock(summarySheet, {
    colCount: summarySheet.columns.length,
    title: mainTitle,
    subtitle: `${scopeLabel} · Desglose de solicitudes, productos y estados`,
    meta,
    period,
    statusFilter: reportData.filters?.status
  });

  const summaryHeaderRow = summarySheet.getRow(6);
  const summaryHeaders = [
    'Departamento',
    'Solicitudes',
    'Productos',
    'Unidades',
    'No Procesado',
    'En cotización',
    'En Tránsito',
    'En Bodega',
    'Entrega parcial',
    'Entregadas',
    'Canceladas',
    'No Autorizado',
    '% Entrega'
  ];
  summaryHeaderRow.height = 24;
  summaryHeaders.forEach((label, idx) => {
    const cell = summaryHeaderRow.getCell(idx + 1);
    cell.value = label;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${BRAND_HEX}` } };
    cell.alignment = { vertical: 'middle', horizontal: idx === 0 ? 'left' : 'center', wrapText: true };
    cell.border = HEADER_BORDER;
  });

  reportData.departments.forEach((dept, index) => {
    const row = summarySheet.getRow(7 + index);
    row.height = 21;
    const values = [
      dept.areaName,
      dept.totalRequests,
      dept.totalProducts,
      dept.totalUnits,
      dept.byStatus[REQUEST_STATUS.NO_PROCESADO] || 0,
      dept.byStatus[REQUEST_STATUS.EN_COTIZACION] || 0,
      dept.byStatus[REQUEST_STATUS.EN_TRANSITO] || 0,
      dept.byStatus[REQUEST_STATUS.EN_BODEGA] || 0,
      dept.byStatus[REQUEST_STATUS.ENTREGA_PARCIAL] || 0,
      dept.byStatus[REQUEST_STATUS.ENTREGADO] || 0,
      dept.byStatus[REQUEST_STATUS.CANCELADO] || 0,
      dept.byStatus[REQUEST_STATUS.NO_AUTORIZADO] || 0,
      `${dept.deliveryRate}%`
    ];
    const zebra = index % 2 === 1;
    values.forEach((val, idx) => {
      const cell = row.getCell(idx + 1);
      cell.value = val;
      cell.font = {
        name: 'Calibri',
        size: 10,
        bold: idx === 0 || idx === 1,
        color: { argb: `FF${INK_HEX}` }
      };
      if (zebra) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${SURFACE_ZEBRA_HEX}` } };
      }
      cell.alignment = { vertical: 'middle', horizontal: idx === 0 ? 'left' : 'center' };
      cell.border = THIN_BORDER;
    });
  });

  // Fila de totales
  const totalsRowIndex = 7 + reportData.departments.length;
  const totalsRow = summarySheet.getRow(totalsRowIndex);
  totalsRow.height = 23;
  const t = reportData.totals;
  const totalValues = [
    'TOTAL GENERAL',
    t.totalRequests,
    t.totalProducts,
    t.totalUnits,
    t.byStatus[REQUEST_STATUS.NO_PROCESADO] || 0,
    t.byStatus[REQUEST_STATUS.EN_COTIZACION] || 0,
    t.byStatus[REQUEST_STATUS.EN_TRANSITO] || 0,
    t.byStatus[REQUEST_STATUS.EN_BODEGA] || 0,
    t.byStatus[REQUEST_STATUS.ENTREGA_PARCIAL] || 0,
    t.byStatus[REQUEST_STATUS.ENTREGADO] || 0,
    t.byStatus[REQUEST_STATUS.CANCELADO] || 0,
    t.byStatus[REQUEST_STATUS.NO_AUTORIZADO] || 0,
    `${t.deliveryRate}%`
  ];
  totalValues.forEach((val, idx) => {
    const cell = totalsRow.getCell(idx + 1);
    cell.value = val;
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: `FF${BRAND_HEX}` } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${BRAND_SOFT_HEX}` } };
    cell.alignment = { vertical: 'middle', horizontal: idx === 0 ? 'left' : 'center' };
    cell.border = TOTAL_BORDER;
  });

  summarySheet.pageSetup.printTitlesRow = '1:6';

  // ================= HOJA 2: DETALLE DE SOLICITUDES =================
  const detailSheet = workbook.addWorksheet('Detalle solicitudes', {
    views: [{ state: 'frozen', ySplit: 6 }]
  });

  detailSheet.columns = [
    { key: 'folio', width: 10 },
    { key: 'date', width: 13 },
    { key: 'area', width: 18 },
    { key: 'requester', width: 19 },
    { key: 'assignee', width: 19 },
    { key: 'status', width: 20 },
    { key: 'products', width: 44 },
    { key: 'delivery', width: 18 },
    { key: 'notes', width: 28 }
  ];

  setupSheetHeaderBlock(detailSheet, {
    colCount: detailSheet.columns.length,
    title: `${mainTitle} · Detalle`,
    subtitle: `${scopeLabel} · ${reportData.items.length} solicitudes listadas`,
    meta,
    period,
    statusFilter: reportData.filters?.status
  });

  const detailHeaderRow = detailSheet.getRow(6);
  const detailHeaders = [
    'Folio',
    'Fecha',
    'Departamento',
    'Solicitó',
    'Asignado a',
    'Estado',
    'Productos solicitados',
    'Avance entrega',
    'Observaciones / Proveedor'
  ];
  detailHeaderRow.height = 24;
  detailHeaders.forEach((label, idx) => {
    const cell = detailHeaderRow.getCell(idx + 1);
    cell.value = label;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${BRAND_HEX}` } };
    cell.alignment = { vertical: 'middle', horizontal: idx === 0 || idx === 1 ? 'center' : 'left', wrapText: true };
    cell.border = HEADER_BORDER;
  });

  reportData.items.forEach((req, index) => {
    const row = detailSheet.getRow(7 + index);
    const productsText = formatRequestProducts(req);
    const notesParts = [
      req.notes,
      req.supplierContact ? `Contacto: ${req.supplierContact}` : '',
      req.supplierDetails ? `Proveedor: ${req.supplierDetails}` : ''
    ].filter(Boolean);
    const notesText = notesParts.join(' · ') || '—';

    const lineCount = Math.max(1, productsText.split('\n').length, Math.ceil(notesText.length / 36));
    row.height = Math.min(140, Math.max(22, lineCount * 15 + 6));

    const values = [
      `#${req.id}`,
      formatDateShort(req.requestDate),
      req.areaName,
      req.requesterName,
      req.assignedToName,
      req.status,
      productsText,
      formatDeliveryProgress(req),
      notesText
    ];
    const zebra = index % 2 === 1;
    const statusStyle = STATUS_FILLS[req.status];

    values.forEach((val, idx) => {
      const cell = row.getCell(idx + 1);
      cell.value = val;
      cell.font = {
        name: 'Calibri',
        size: 9.5,
        bold: idx === 0 || idx === 5,
        color: { argb: idx === 5 && statusStyle ? `FF${statusStyle.fg}` : `FF${INK_HEX}` }
      };
      if (idx === 5 && statusStyle) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${statusStyle.bg}` } };
      } else if (zebra) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${SURFACE_ZEBRA_HEX}` } };
      }
      cell.alignment = {
        vertical: 'top',
        horizontal: idx === 0 || idx === 1 || idx === 5 || idx === 7 ? 'center' : 'left',
        wrapText: true
      };
      cell.border = THIN_BORDER;
    });
  });

  detailSheet.pageSetup.printTitlesRow = '1:6';

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export function buildDepartmentPdfBuffer(reportData, user) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margins: { top: 30, bottom: 38, left: 30, right: 30 },
      bufferPages: true
    });

    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const meta = formatGenerationMeta(reportData.generatedAt, user);
    const period = formatPeriod(reportData.filters);
    const scopeTitle = reportData.scopeArea
      ? `INFORME DETALLADO — ${reportData.scopeArea.name.toUpperCase()}`
      : 'INFORME DE COMPRAS POR DEPARTAMENTO';

    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const startX = doc.page.margins.left;
    const bottomLimit = doc.page.height - doc.page.margins.bottom - 18;

    const drawBanner = (isFirstPage) => {
      const y = doc.page.margins.top;
      if (isFirstPage) {
        doc.save();
        doc.roundedRect(startX, y, pageWidth, 56, 8).fill(`#${BRAND_HEX}`);
        doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(14).text(`COMPRAS · ${scopeTitle}`, startX + 14, y + 11, {
          width: pageWidth - 250
        });
        doc.fillColor('#CFE5D9').font('Helvetica').fontSize(8.5).text(
          `Periodo: ${period}   ·   Filtro: ${reportData.filters?.status || 'Todos los estados'}`,
          startX + 14,
          y + 33,
          { width: pageWidth - 250 }
        );

        // Caja de metadatos a la derecha (fecha, hora, usuario)
        const boxW = 225;
        const boxX = startX + pageWidth - boxW - 10;
        doc.roundedRect(boxX, y + 7, boxW, 42, 6).fill('#1B513B');
        doc.fillColor('#F5EFE2').font('Helvetica-Bold').fontSize(8).text(
          `Fecha: ${meta.dateText}   ·   Hora: ${meta.timeText}`,
          boxX + 10,
          y + 13,
          { width: boxW - 20 }
        );
        doc.fillColor('#FFFFFF').font('Helvetica').fontSize(8).text(
          `Generado por: ${meta.generatedBy}`,
          boxX + 10,
          y + 28,
          { width: boxW - 20 }
        );
        doc.restore();
        return y + 66;
      }

      doc.save();
      doc.rect(startX, y, pageWidth, 24).fill(`#${BRAND_HEX}`);
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(9.5).text(`COMPRAS · ${scopeTitle}`, startX + 10, y + 7);
      doc.fillColor('#DCEBE2').font('Helvetica').fontSize(8).text(
        `${meta.dateText} ${meta.timeText} · ${meta.generatedBy}`,
        startX + pageWidth - 240,
        y + 8,
        { width: 230, align: 'right' }
      );
      doc.restore();
      return y + 32;
    };

    let y = drawBanner(true);

    // KPIs ejecutivos
    const t = reportData.totals;
    const kpis = [
      { label: 'Solicitudes', value: String(t.totalRequests), accent: `#${BRAND_HEX}` },
      { label: 'Productos / Unid.', value: `${t.totalProducts} / ${t.totalUnits}`, accent: '#0E746B' },
      { label: 'Entregadas', value: String(t.byStatus[REQUEST_STATUS.ENTREGADO] || 0), accent: '#157347' },
      { label: 'En proceso', value: String(t.inProgress), accent: '#0B6F8A' },
      { label: 'Entrega parcial', value: String(t.byStatus[REQUEST_STATUS.ENTREGA_PARCIAL] || 0), accent: '#A8620A' },
      { label: 'Canceladas', value: String(t.byStatus[REQUEST_STATUS.CANCELADO] || 0), accent: '#39433D' },
      { label: 'No autorizadas', value: String(t.byStatus[REQUEST_STATUS.NO_AUTORIZADO] || 0), accent: '#B42318' }
    ];
    const gap = 7;
    const cardW = (pageWidth - gap * (kpis.length - 1)) / kpis.length;
    kpis.forEach((kpi, idx) => {
      const cx = startX + idx * (cardW + gap);
      doc.save();
      doc.roundedRect(cx, y, cardW, 38, 6).fillAndStroke('#FAF9F6', `#${BORDER_HEX}`);
      doc.rect(cx, y + 4, 3.5, 30).fill(kpi.accent);
      doc.fillColor(`#${MUTED_HEX}`).font('Helvetica-Bold').fontSize(7).text(kpi.label.toUpperCase(), cx + 9, y + 7, {
        width: cardW - 14
      });
      doc.fillColor(`#${INK_HEX}`).font('Helvetica-Bold').fontSize(12).text(kpi.value, cx + 9, y + 19, {
        width: cardW - 14
      });
      doc.restore();
    });
    y += 48;

    // Helper genérico para tablas con bordes y saltos de página
    const drawTable = (sectionTitle, columns, rows, totalRow = null) => {
      const headerH = 22;
      if (y + headerH + 34 > bottomLimit) {
        doc.addPage();
        y = drawBanner(false);
      }

      doc.fillColor(`#${BRAND_HEX}`).font('Helvetica-Bold').fontSize(10.5).text(sectionTitle, startX, y);
      y += 15;

      const drawHeader = () => {
        let x = startX;
        columns.forEach((col) => {
          doc.save();
          doc.rect(x, y, col.width, headerH).fillAndStroke(`#${BRAND_HEX}`, '#2E5B47');
          doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(7.5).text(col.label, x + 4, y + 6, {
            width: col.width - 8,
            align: col.align || 'left'
          });
          doc.restore();
          x += col.width;
        });
        y += headerH;
      };

      drawHeader();

      const drawRow = (cells, { zebra = false, isTotal = false } = {}) => {
        doc.font(isTotal ? 'Helvetica-Bold' : 'Helvetica').fontSize(7.5);
        let rowHeight = 18;
        cells.forEach((val, idx) => {
          const col = columns[idx];
          const text = String(val ?? '');
          const h = doc.heightOfString(text, { width: col.width - 8 }) + 8;
          if (h > rowHeight) rowHeight = h;
        });
        rowHeight = Math.min(130, rowHeight);

        if (y + rowHeight > bottomLimit) {
          doc.addPage();
          y = drawBanner(false);
          drawHeader();
        }

        let x = startX;
        cells.forEach((val, idx) => {
          const col = columns[idx];
          const fill = isTotal ? `#${BRAND_SOFT_HEX}` : zebra ? `#${SURFACE_ZEBRA_HEX}` : '#FFFFFF';
          doc.save();
          doc.rect(x, y, col.width, rowHeight).fillAndStroke(fill, `#${BORDER_HEX}`);
          doc
            .fillColor(isTotal ? `#${BRAND_HEX}` : `#${INK_HEX}`)
            .font(isTotal || col.bold ? 'Helvetica-Bold' : 'Helvetica')
            .fontSize(7.5)
            .text(String(val ?? ''), x + 4, y + 4, {
              width: col.width - 8,
              height: rowHeight - 6,
              align: col.align || 'left',
              ellipsis: true
            });
          doc.restore();
          x += col.width;
        });
        y += rowHeight;
      };

      if (rows.length === 0) {
        drawRow(['Sin registros para los filtros seleccionados.', ...columns.slice(1).map(() => '')]);
      } else {
        rows.forEach((cells, idx) => drawRow(cells, { zebra: idx % 2 === 1 }));
      }
      if (totalRow) drawRow(totalRow, { isTotal: true });
      y += 14;
    };

    // Tabla 1: Resumen por departamento (ancho total = 781.89pt en A4 landscape con margen 30)
    const deptCols = [
      { label: 'Departamento', width: 125, align: 'left', bold: true },
      { label: 'Sol.', width: 40, align: 'center', bold: true },
      { label: 'Prod.', width: 42, align: 'center' },
      { label: 'Unid.', width: 42, align: 'center' },
      { label: 'No Proc.', width: 52, align: 'center' },
      { label: 'Cotiz.', width: 52, align: 'center' },
      { label: 'Tráns.', width: 52, align: 'center' },
      { label: 'Bodega', width: 52, align: 'center' },
      { label: 'Parcial', width: 54, align: 'center' },
      { label: 'Entreg.', width: 56, align: 'center' },
      { label: 'Cancel.', width: 56, align: 'center' },
      { label: 'No Aut.', width: 56, align: 'center' },
      { label: '% Ent.', width: pageWidth - 679, align: 'center', bold: true }
    ];

    const deptRows = reportData.departments.map((d) => [
      d.areaName,
      d.totalRequests,
      d.totalProducts,
      d.totalUnits,
      d.byStatus[REQUEST_STATUS.NO_PROCESADO] || 0,
      d.byStatus[REQUEST_STATUS.EN_COTIZACION] || 0,
      d.byStatus[REQUEST_STATUS.EN_TRANSITO] || 0,
      d.byStatus[REQUEST_STATUS.EN_BODEGA] || 0,
      d.byStatus[REQUEST_STATUS.ENTREGA_PARCIAL] || 0,
      d.byStatus[REQUEST_STATUS.ENTREGADO] || 0,
      d.byStatus[REQUEST_STATUS.CANCELADO] || 0,
      d.byStatus[REQUEST_STATUS.NO_AUTORIZADO] || 0,
      `${d.deliveryRate}%`
    ]);

    const deptTotalRow = [
      'TOTAL GENERAL',
      t.totalRequests,
      t.totalProducts,
      t.totalUnits,
      t.byStatus[REQUEST_STATUS.NO_PROCESADO] || 0,
      t.byStatus[REQUEST_STATUS.EN_COTIZACION] || 0,
      t.byStatus[REQUEST_STATUS.EN_TRANSITO] || 0,
      t.byStatus[REQUEST_STATUS.EN_BODEGA] || 0,
      t.byStatus[REQUEST_STATUS.ENTREGA_PARCIAL] || 0,
      t.byStatus[REQUEST_STATUS.ENTREGADO] || 0,
      t.byStatus[REQUEST_STATUS.CANCELADO] || 0,
      t.byStatus[REQUEST_STATUS.NO_AUTORIZADO] || 0,
      `${t.deliveryRate}%`
    ];

    drawTable('1. Resumen comparativo por departamento', deptCols, deptRows, deptTotalRow);

    // Tabla 2: Detalle de solicitudes
    const detailCols = [
      { label: 'Folio', width: 44, align: 'center', bold: true },
      { label: 'Fecha', width: 60, align: 'center' },
      { label: 'Departamento', width: 88, align: 'left', bold: true },
      { label: 'Solicitó / Para', width: 108, align: 'left' },
      { label: 'Estado', width: 92, align: 'center', bold: true },
      { label: 'Productos solicitados', width: 220, align: 'left' },
      { label: 'Avance', width: 70, align: 'center' },
      { label: 'Notas / Proveedor', width: pageWidth - 682, align: 'left' }
    ];

    const detailRows = reportData.items.map((req) => {
      const notes = [req.notes, req.supplierContact, req.supplierDetails].filter(Boolean).join(' · ') || '—';
      return [
        `#${req.id}`,
        formatDateShort(req.requestDate),
        req.areaName,
        `${req.requesterName}\nPara: ${req.assignedToName}`,
        req.status,
        formatRequestProducts(req),
        formatDeliveryProgress(req),
        notes
      ];
    });

    drawTable(
      `2. Detalle de solicitudes (${reportData.items.length}${reportData.filteredTotal > reportData.items.length ? ` de ${reportData.filteredTotal}` : ''})`,
      detailCols,
      detailRows
    );

    // Pie de página en todas las hojas
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i += 1) {
      doc.switchToPage(i);
      const footerY = doc.page.height - 26;
      doc.save();
      doc.moveTo(startX, footerY - 5).lineTo(startX + pageWidth, footerY - 5).strokeColor(`#${BORDER_HEX}`).lineWidth(0.6).stroke();
      doc.fillColor(`#${MUTED_HEX}`).font('Helvetica').fontSize(7.5).text(
        `Generado por: ${meta.generatedBy} · ${meta.dateText} a las ${meta.timeText}`,
        startX,
        footerY,
        { width: pageWidth - 120 }
      );
      doc.text(`Página ${i + 1} de ${range.count}`, startX + pageWidth - 110, footerY, {
        width: 110,
        align: 'right'
      });
      doc.restore();
    }

    doc.end();
  });
}
