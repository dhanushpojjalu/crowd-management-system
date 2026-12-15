import { QueryClient } from '@tanstack/react-query'

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (attempt, error) => attempt < 1 && ['network', 'server', 'timeout'].includes(error.kind),
        refetchOnWindowFocus: false,
      },
    },
  })
}
