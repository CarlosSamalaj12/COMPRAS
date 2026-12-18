/**
 * @typedef {Object} ReportSummary
 * @property {string} generatedAt
 * @property {{from:string|null,to:string|null,areaId:number|null,status:string|null}} filters
 * @property {{total:number,procesadas:number,pendientes:number,enCotizacion:number,enTransito:number,enBodega:number,entregaParcial:number,entregadas:number,canceladas:number,noAutorizadas:number}} metrics
 * @property {{status:string,total:number}[]} byStatus
 * @property {{areaName:string,total:number,delivered:number}[]} byArea
 * @property {{date:string,total:number,delivered:number}[]} trend
 * @property {import('../../requests/types/index.js').PurchaseRequest[]} items
 * @property {number} filteredTotal
 */

export {};
