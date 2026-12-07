"use client"

import { useEffect, useState } from "react"

// Explicit readiness avoids Suspense's retry delay when data reveals a chart.
export function useChartModule<T>(load: () => Promise<T>, enabled: boolean) {
  const [module, setModule] = useState<T | null>(null)
  const [error, setError] = useState<unknown>(null)

  useEffect(() => {
    if (!enabled || module) return
    let active = true
    load().then(
      value => { if (active) setModule(() => value) },
      reason => { if (active) setError(reason) },
    )
    return () => { active = false }
  }, [enabled, load, module])

  if (error !== null) throw error
  return module
}
