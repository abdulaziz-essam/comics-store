import { useCallback, useEffect, useState } from 'react'
import { api } from './api.js'

/** Reward points for the signed-in user (guests get the milestones with zero). null while unavailable. */
export function usePoints(userId, view) {
  const [points, setPoints] = useState(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let live = true
    api('/api/points')
      .then((p) => live && setPoints(p))
      .catch(() => live && setPoints(null))
    return () => {
      live = false
    }
  }, [userId, view, tick]) // view: pick up orders the shop marked as collected
  const refresh = useCallback(() => setTick((n) => n + 1), [])
  return [points, refresh]
}
