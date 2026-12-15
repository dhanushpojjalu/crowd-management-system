import { createContext, useContext } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getSites } from '../api/sitesApi.js'

export const SiteContext = createContext(null)

export function useSitesQuery(session) {
  return useQuery({
    queryKey: ['sites', session?.id],
    queryFn: ({ signal }) => getSites(session, signal),
    enabled: Boolean(session),
    staleTime: 5 * 60_000,
  })
}

export function useSites() {
  const sites = useContext(SiteContext)
  if (sites === null) throw new Error('useSites requires a SiteProvider.')
  return sites
}
