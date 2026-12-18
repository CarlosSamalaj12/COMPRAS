/**
 * @typedef {Object} User
 * @property {number} id
 * @property {string} name
 * @property {string} email
 * @property {'admin'|'compras'|'solicitante'} role
 * @property {number|null} areaId
 * @property {string|null} areaName
 * @property {boolean} areaIsPurchasing
 * @property {boolean} active
 */

/**
 * @typedef {Object} Session
 * @property {string} token
 * @property {User} user
 */

export {};
