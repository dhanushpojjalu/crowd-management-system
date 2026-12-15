import { useLayoutEffect, useMemo, useRef } from 'react'
import { beginDashboardTiming, createDashboardTiming, recordDashboardTiming } from './performanceStore.js'

export function useDashboardTiming(range) {
  const dashboard = useRef(null)
  const run = useMemo(() => import.meta.env.DEV && range ? createDashboardTiming() : null, [range])

  useLayoutEffect(() => {
    const root = dashboard.current
    if (!run || !root) return undefined

    beginDashboardTiming(run)
    const chartStarts = new Map()
    const charts = {}
    let firstDataMs = null

    function inspectPanels() {
      const elapsed = performance.now() - run.startedAt
      const panels = [...root.querySelectorAll('[data-analytics-panel]')]
      let pending = panels.length !== 4
      let changed = false
      for (const panel of panels) {
        const { analyticsPanel: label, analyticsState: state, analyticsComparison } = panel.dataset
        let showsData = state === 'data'
        if (state === 'chart') {
          if (!chartStarts.has(label)) chartStarts.set(label, elapsed)
          showsData = Boolean(panel.querySelector('svg.recharts-surface[role="application"]'))
          if (showsData && charts[label] === undefined) {
            charts[label] = elapsed - chartStarts.get(label)
            changed = true
          }
        }
        if (showsData && firstDataMs === null) {
          firstDataMs = elapsed
          changed = true
        }
        pending ||= state === 'loading' || (state === 'chart' && !showsData) || analyticsComparison === 'loading'
      }
      if (changed || !pending) recordDashboardTiming(run, {
        firstDataMs,
        allPanelsMs: pending ? null : elapsed,
        charts: { ...charts },
      })
      if (!pending) observer.disconnect()
    }

    // A chart can appear after its panel commits because Recharts is loaded on demand.
    const observer = new MutationObserver(inspectPanels)
    observer.observe(root, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-analytics-state', 'data-analytics-comparison'],
    })
    inspectPanels()
    return () => observer.disconnect()
  }, [run])

  return { dashboard, runId: run?.id }
}
