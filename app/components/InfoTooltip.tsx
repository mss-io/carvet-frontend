import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { CLOSED, clampShift, nextTooltipState, type TooltipEvent } from './info-tooltip-state'

const SM_QUERY = '(min-width: 640px)'

/**
 * A small "?" button that explains a term. Opens on mouse hover or keyboard focus, pins open on
 * click or tap, and closes on a second click, Escape, blur or a press anywhere else. The text stays
 * in the DOM (hidden) so screen readers get it through aria-describedby. On small screens the
 * bubble is pinned to the bottom of the viewport; on wider screens it sits above the "?" and is
 * nudged sideways so it never leaves the viewport.
 */
export function InfoTooltip({ label, name }: { label: string; name: string }) {
  const id = useId()
  const [state, setState] = useState(CLOSED)
  const rootRef = useRef<HTMLSpanElement>(null)
  const bubbleRef = useRef<HTMLSpanElement>(null)
  const send = (event: TooltipEvent) => setState((current) => nextTooltipState(current, event))
  const { open } = state

  // Keep the sm+ bubble inside the viewport. Runs before paint, so it never flashes off-screen.
  useLayoutEffect(() => {
    const bubble = bubbleRef.current
    if (!bubble) return
    bubble.style.marginLeft = ''
    if (!open || !window.matchMedia(SM_QUERY).matches) return
    const rect = bubble.getBoundingClientRect()
    const shift = clampShift(rect.left, rect.right, document.documentElement.clientWidth)
    if (shift) bubble.style.marginLeft = `${shift}px`
  }, [open])

  // While open, Escape anywhere or a press outside closes it (iOS Safari never blurs a tapped button).
  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) send('outside')
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') send('escape')
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <span
      ref={rootRef}
      className="relative ml-1 inline-flex align-middle normal-case tracking-normal"
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') send('hover-in')
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') send('hover-out')
      }}
    >
      <button
        type="button"
        aria-label={name}
        aria-describedby={id}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-slate-300 text-[10px] font-semibold leading-none text-tertiary hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        onFocus={(e) => {
          if (e.currentTarget.matches(':focus-visible')) send('keyboard-focus')
        }}
        onBlur={() => send('blur')}
        onClick={() => send('click')}
      >
        ?
      </button>
      {/* Outer span positions the bubble; its sm:pb-2 padding bridges the gap to the "?" so hover survives. */}
      <span
        ref={bubbleRef}
        id={id}
        role="tooltip"
        hidden={!open}
        className="fixed inset-x-4 bottom-4 z-50 sm:absolute sm:inset-x-auto sm:bottom-full sm:left-1/2 sm:w-56 sm:-translate-x-1/2 sm:pb-2"
      >
        <span className="block rounded-md bg-inverse-surface px-3 py-2 text-left font-body-sm text-body-sm text-surface shadow-lg">
          {label}
        </span>
      </span>
    </span>
  )
}
