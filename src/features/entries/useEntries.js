import { useQuery } from '@tanstack/react-query'
import { getEntries, isPositiveInteger } from './entriesApi.js'

export function useEntries(session, { siteId, fromUtc, toUtc, pageNumber, pageSize }) {
  const scope = ['entries', session?.id, siteId, fromUtc, toUtc, pageSize]
  const valid = Boolean(session && siteId && Number.isSafeInteger(fromUtc) && Number.isSafeInteger(toUtc)
    && fromUtc < toUtc && isPositiveInteger(pageNumber) && isPositiveInteger(pageSize))

  return useQuery({
    queryKey: [...scope, pageNumber],
    queryFn: ({ signal }) => getEntries(session, { siteId, fromUtc, toUtc, pageNumber, pageSize }, signal),
    enabled: valid,
    staleTime: 30_000,
    refetchOnReconnect: false,
    retry: (attempt, error) => attempt < 1 && ['network', 'server'].includes(error.kind),
    placeholderData: (previous, query) => scope.every((value, index) => query?.queryKey[index] === value) ? previous : undefined,
  })
}
