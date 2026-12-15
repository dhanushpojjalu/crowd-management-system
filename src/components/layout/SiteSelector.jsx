import { ChevronDown, LoaderCircle, MapPin } from 'lucide-react'
import { useSites } from '../../hooks/useSites.js'

export function SiteSelector() {
  const { sites, selectedSiteId, selectSite, query } = useSites()

  if (query.isPending) {
    return <span className="inline-flex items-center gap-2 text-sm text-slate-600" role="status">
      <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" /> Loading sites…
    </span>
  }

  if (query.isError && sites.length === 0) {
    return <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span role="alert">Could not load sites.</span>
      <button type="button" className="secondary-button" onClick={() => query.refetch()} disabled={query.isFetching}>
        {query.isFetching ? 'Retrying…' : 'Retry'}
      </button>
    </div>
  }

  if (!sites.length) return <span className="text-sm text-slate-600" role="status">No accessible sites</span>

  return (
    <div className="relative min-w-0">
      <label htmlFor="active-site" className="sr-only">Site</label>
      <MapPin className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-teal-800" aria-hidden="true" />
      <select id="active-site" value={selectedSiteId ?? ''} onChange={(event) => selectSite(event.target.value)}
        className="block min-h-10 w-full max-w-80 appearance-none truncate rounded-md border border-slate-300 bg-white py-2 pr-9 pl-9 text-sm font-medium text-slate-900 hover:border-teal-700">
        {sites.map((site) => <option key={site.siteId} value={site.siteId}>{site.name}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-slate-600" aria-hidden="true" />
    </div>
  )
}
