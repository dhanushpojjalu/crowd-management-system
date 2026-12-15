import { useEffect, useState } from 'react'
import { useAuth } from '../hooks/useAuth.js'
import { SiteContext, useSitesQuery } from '../hooks/useSites.js'
import { readSiteSelection, saveSiteSelection } from '../services/sessionService.js'

const emptySites = []

export function SiteProvider({ children }) {
  const { session } = useAuth()
  const query = useSitesQuery(session)
  const [preferredId, setPreferredId] = useState(readSiteSelection)
  const sites = query.data ?? emptySites
  const selectedSite = sites.find((site) => site.siteId === preferredId) ?? sites[0] ?? null
  const selectedSiteId = selectedSite?.siteId ?? null

  useEffect(() => {
    if (query.isSuccess) saveSiteSelection(selectedSiteId)
  }, [query.isSuccess, selectedSiteId])

  function selectSite(siteId) {
    if (sites.some((site) => site.siteId === siteId)) {
      saveSiteSelection(siteId)
      setPreferredId(siteId)
    }
  }

  return (
    <SiteContext.Provider value={{ sites, selectedSite, selectedSiteId, selectSite, query }}>
      {children}
    </SiteContext.Provider>
  )
}
