/**
 * @typedef {Object} Area
 * @property {number} id
 * @property {string} name
 * @property {string} description
 * @property {boolean} isPurchasing
 * @property {boolean} active
 * @property {string} createdAt
 * @property {string} updatedAt
 */

/**
 * @typedef {Object} AdminUser
 * @property {number} id
 * @property {string} name
 * @property {string} email
 * @property {'admin'|'compras'|'solicitante'} role
 * @property {number|null} areaId
 * @property {string|null} areaName
 * @property {boolean} active
 */

export {};
