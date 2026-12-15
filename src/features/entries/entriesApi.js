import { axiosClient } from '../../api/axiosClient.js'
import { ApiError } from '../../utils/errorUtils.js'

export const DEFAULT_ENTRIES_PAGE_SIZE = 50

export function isPositiveInteger(value) {
  return Number.isSafeInteger(value) && value > 0
}

function isCount(value) {
  return Number.isSafeInteger(value) && value >= 0
}

function normalizeRecords(records) {
  const occurrences = new Map()

  return records.flatMap((record) => {
    if (!record || typeof record !== 'object' || Array.isArray(record)) return []

    // These are documented identity fields, but together they are not a verified visit ID.
    const identity = JSON.stringify([
      typeof record.personId === 'string' ? record.personId : null,
      typeof record.zoneId === 'string' ? record.zoneId : null,
      Number.isSafeInteger(record.entryUtc) ? record.entryUtc : null,
    ])
    const occurrence = (occurrences.get(identity) ?? 0) + 1
    occurrences.set(identity, occurrence)

    return [{
      key: `${identity}:${occurrence}`,
      personName: typeof record.personName === 'string' ? record.personName.trim() : '',
      entryUtc: Number.isSafeInteger(record.entryUtc) ? record.entryUtc : null,
      exitUtc: Number.isSafeInteger(record.exitUtc) ? record.exitUtc : null,
      dwellMinutes: Number.isFinite(record.dwellMinutes) ? record.dwellMinutes : null,
    }]
  })
}

export async function getEntries(session, { siteId, fromUtc, toUtc, pageNumber, pageSize }, signal) {
  const { data } = await axiosClient.post('/api/analytics/entry-exit', { siteId, fromUtc, toUtc, pageNumber, pageSize }, { session, signal })
  if (!Array.isArray(data?.records) || (data.siteId != null && data.siteId !== siteId)
    || !isPositiveInteger(data.pageNumber) || !isPositiveInteger(data.pageSize)
    || !isCount(data.totalPages) || !isCount(data.totalRecords)
    || (data.totalRecords > 0 && data.totalPages === 0) || (data.totalRecords === 0 && data.records.length > 0)) {
    throw new ApiError('The service returned an invalid visitor page.', { kind: 'response' })
  }

  return {
    pageNumber: data.pageNumber,
    pageSize: data.pageSize,
    totalPages: data.totalPages,
    totalRecords: data.totalRecords,
    records: normalizeRecords(data.records),
  }
}
