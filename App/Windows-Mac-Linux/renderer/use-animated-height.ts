import { useEffect, useLayoutEffect, useRef, type DependencyList } from 'react'

const PANEL_DURATION = 360
const PANEL_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)'

export function useAnimatedHeight<T extends HTMLElement>(deps: DependencyList) {
  const ref = useRef<T | null>(null)
  const lastHeightRef = useRef<number | null>(null)
  const animationRef = useRef<Animation | null>(null)

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    let from = lastHeightRef.current
    if (animationRef.current) {
      const runningHeight = element.getBoundingClientRect().height
      animationRef.current.cancel()
      animationRef.current = null
      from = runningHeight
    }
    const next = element.getBoundingClientRect().height
    lastHeightRef.current = next
    if (from == null || Math.abs(next - from) < 0.5) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const animation = element.animate(
      [{ height: `${from}px` }, { height: `${next}px` }],
      { duration: PANEL_DURATION, easing: PANEL_EASING }
    )
    animationRef.current = animation
    animation.onfinish = () => {
      if (animationRef.current === animation) animationRef.current = null
    }
  }, deps)

  useEffect(() => {
    const element = ref.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver((entries) => {
      if (animationRef.current) return
      const entry = entries[0]
      if (!entry) return
      const box = entry.borderBoxSize?.[0]
      lastHeightRef.current = box ? box.blockSize : element.getBoundingClientRect().height
    })
    observer.observe(element, { box: 'border-box' })
    return () => observer.disconnect()
  }, [])

  return ref
}
