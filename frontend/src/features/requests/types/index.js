/**
 * @typedef {Object} PurchaseRequest
 * @property {number} id
 * @property {number|null} areaId
 * @property {string} areaName
 * @property {number|null} requesterId
 * @property {string} requesterName
 * @property {number|null} assignedToId
 * @property {string} assignedToName
 * @property {number} quantity
 * @property {string} description
 * @property {string} photoUrl
 * @property {{id:number|null, quantity:number, description:string}[]} items
 * @property {string[]} photos
 * @property {string} requestDate
 * @property {string} supplierContact
 * @property {string} supplierDetails
 * @property {string} notes
 * @property {string} status
 * @property {string} createdAt
 * @property {string} updatedAt
 */

/**
 * @typedef {Object} RequestListResponse
 * @property {PurchaseRequest[]} items
 * @property {Record<string, number>} counts
 * @property {{page:number, limit:number, total:number, totalPages:number}} pagination
 */

/**
 * @typedef {Object} RequestFormValues
 * @property {string} areaId
 * @property {string} assignedToId
 * @property {{quantity:string, description:string}[]} items
 * @property {string} requestDate
 * @property {string} supplierContact
 * @property {string} supplierDetails
 * @property {string} notes
 */

export {};
