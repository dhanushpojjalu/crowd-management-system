import { axiosClient } from './axiosClient.js'
import { ApiError } from '../utils/errorUtils.js'

export async function getSites(session, signal) {
  const { data } = await axiosClient.get('/api/sites', { session, signal })
  if (!Array.isArray(data) || data.some((site) => !site || typeof site.siteId !== 'string' || !site.siteId || typeof site.name !== 'string')) {
    throw new ApiError('The service returned an invalid site list.', { kind: 'response' })
  }
  return data
}
