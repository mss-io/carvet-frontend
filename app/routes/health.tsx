import { useEffect, useRef, useState } from 'react'
import { version } from '../../package.json'
import { HealthDashboard } from '../components/health/HealthDashboard'
import { isCheckDue, parseHealth, pushSample, type HealthSample } from '../components/health/health-view'
import { fetchHealth, fetchMeta } from '../lib/data'
import { pageMeta } from '../lib/seo'
import type { ApiMeta } from '../lib/types'
import type { Route } from './+types/health'

export function meta(_args: Route.MetaArgs) {
  return pageMeta({
    page: 'Health',
    path: '/health',
    description:
      'Live status of the CarVet prediction API and the model behind it: service checks, response time, training date, accuracy and accepted inputs.',
  })
}

const REFRESH_MS = 30_000

export default function Health() {
  const [history, setHistory] = useState<HealthSample[]>([])
  const [checking, setChecking] = useState(true)
  const [autoRefresh, setAutoRefresh] = useState(true)
  const [now, setNow] = useState<number | null>(null)
  const [lastAt, setLastAt] = useState<number | null>(null)
  const [apiMeta, setApiMeta] = useState<ApiMeta | null>(null)
  const [metaUnavailable, setMetaUnavailable] = useState(false)
  // At most one health request at a time, so a hung request can never stack up polls.
  const inFlight = useRef(false)
  const metaInFlight = useRef(false)
  const alive = useRef(false)

  function loadMeta() {
    if (metaInFlight.current) return
    metaInFlight.current = true
    fetchMeta()
      .then((m) => {
        if (!alive.current) return
        setApiMeta(m)
        setMetaUnavailable(false)
      })
      .catch(() => {
        if (alive.current) setMetaUnavailable(true)
      })
      .finally(() => {
        metaInFlight.current = false
      })
  }

  async function check() {
    if (inFlight.current) return
    inFlight.current = true
    setChecking(true)
    const res = await fetchHealth()
    inFlight.current = false
    if (!alive.current) return
    const at = Date.now()
    const sample: HealthSample = {
      at,
      latencyMs: res.latencyMs,
      httpStatus: res.httpStatus,
      payload: parseHealth(res.body),
      raw: res.body,
    }
    setHistory((h) => pushSample(h, sample))
    setChecking(false)
    setNow(at)
    setLastAt(at)
  }

  // Everything below runs after mount only; nothing touches the API during prerender or hydration.
  useEffect(() => {
    alive.current = true
    void check()
    // Model details change only on redeploy, so fetch them once (retried below if that fails).
    loadMeta()
    // A 1 s clock drives the uptime counter, the countdown and the auto-refresh decision.
    // Coming back to a hidden tab updates it at once, so a stale report is re-checked right away.
    const tick = () => setNow(Date.now())
    const id = window.setInterval(tick, 1000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      alive.current = false
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])

  // If model details failed to load, retry after the next health check that got a report back.
  const latestHasReport = history.at(-1)?.payload != null
  useEffect(() => {
    if (metaUnavailable && apiMeta === null && latestHasReport) loadMeta()
  }, [lastAt, metaUnavailable, apiMeta, latestHasReport])

  useEffect(() => {
    if (isCheckDue({ autoRefresh, checking, hidden: document.hidden, lastAt, now, intervalMs: REFRESH_MS })) void check()
  }, [now, autoRefresh, checking, lastAt])

  return (
    <HealthDashboard
      history={history}
      checking={checking}
      now={now}
      nextAt={autoRefresh && lastAt !== null ? lastAt + REFRESH_MS : null}
      autoRefresh={autoRefresh}
      appVersion={version}
      meta={apiMeta}
      metaUnavailable={metaUnavailable}
      onCheckNow={() => void check()}
      onToggleAutoRefresh={() => setAutoRefresh((v) => !v)}
    />
  )
}
