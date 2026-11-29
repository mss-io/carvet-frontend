import { useEffect, useState } from 'react'
import { version } from '../../package.json'
import { HealthDashboard } from '../components/health/HealthDashboard'
import {
  parseHealth,
  pushSample,
  type HealthSample,
} from '../components/health/health-view'
import { fetchHealth, fetchMeta } from '../lib/data'
import type { ApiMeta } from '../lib/types'
import type { Route } from './+types/health'

export function meta(_args: Route.MetaArgs) {
  return [
    { title: 'CarVet · Health' },
    {
      name: 'description',
      content: 'Live status of the CarVet prediction API and the model behind it: service checks, response time, training date, accuracy and accepted inputs.',
    },
  ]
}

const REFRESH_MS = 30_000

export default function Health() {
  const [history, setHistory] = useState<HealthSample[]>([])
  const [checking, setChecking] = useState(true)
  const [autoRefresh, setAutoRefresh] = useState(true)
  const [nonce, setNonce] = useState(0)
  const [now, setNow] = useState<number | null>(null)
  const [nextAt, setNextAt] = useState<number | null>(null)
  const [apiMeta, setApiMeta] = useState<ApiMeta | null>(null)
  const [metaUnavailable, setMetaUnavailable] = useState(false)

  // Model details change only on redeploy, so fetch them once after mount.
  useEffect(() => {
    let cancelled = false
    fetchMeta()
      .then((m) => {
        if (!cancelled) setApiMeta(m)
      })
      .catch(() => {
        if (!cancelled) setMetaUnavailable(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Polls after mount only; nothing here runs during prerender or hydration.
  useEffect(() => {
    let cancelled = false
    const run = async () => {
      setChecking(true)
      const res = await fetchHealth()
      if (cancelled) return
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
      setNextAt(autoRefresh ? at + REFRESH_MS : null)
    }
    void run()
    if (!autoRefresh) {
      return () => {
        cancelled = true
      }
    }
    // Skip checks while the tab is hidden to stay well inside the API rate limit.
    const id = window.setInterval(() => {
      if (!document.hidden) void run()
    }, REFRESH_MS)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [nonce, autoRefresh])

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  return (
    <HealthDashboard
      history={history}
      checking={checking}
      now={now}
      nextAt={nextAt}
      autoRefresh={autoRefresh}
      appVersion={version}
      meta={apiMeta}
      metaUnavailable={metaUnavailable}
      onCheckNow={() => setNonce((n) => n + 1)}
      onToggleAutoRefresh={() => setAutoRefresh((v) => !v)}
    />
  )
}
