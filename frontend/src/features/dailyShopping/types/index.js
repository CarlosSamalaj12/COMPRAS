/**
 * @typedef {Object} DailyShoppingItem
 * @property {number} id
 * @property {string} title
 * @property {string} quantity
 * @property {string} notes
 * @property {string} shoppingDate
 * @property {boolean} completed
 * @property {string|null} completedAt
 * @property {string} completedByName
 * @property {boolean} cancelled
 * @property {string|null} cancelledAt
 * @property {string} cancelledByName
 * @property {string} createdByName
 * @property {string} createdAt
 * @property {string} updatedAt
 */

/**
 * @typedef {Object} DailyShoppingList
 * @property {string} date
 * @property {DailyShoppingItem[]} items
 * @property {number} total
 * @property {number} pending
 * @property {number} completed
 * @property {number} cancelled
 */

export {};
