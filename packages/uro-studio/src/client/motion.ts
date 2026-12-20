import { useEffect, useState } from 'react'

export const EXIT_DURATION = 160
export const PREVIEW_EXIT_DURATION = 240
export const FRAME_DURATION = 460

// Retain modal content until its exit transition completes, including native focus trapping.
export function useExitingValue<T>(value: T | null, duration = EXIT_DURATION): T | null {
  const [retained, setRetained] = useState(value)
  useEffect(() => {
    if (value !== null) { setRetained(value); return }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setRetained(null); return }
    const timer = setTimeout(() => setRetained(null), duration)
    return () => clearTimeout(timer)
  }, [value, duration])
  return value ?? retained
}
