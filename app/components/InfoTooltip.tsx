import { useId, useState } from 'react'
import { nextTooltipOpen, type TooltipEvent } from './info-tooltip-state'

/**
 * A small "?" button that explains a term. Opens on mouse hover or keyboard focus, toggles on
 * click or tap, and closes on Escape. The text stays in the DOM (hidden) so screen readers get it
 * through aria-describedby. On small screens the bubble is pinned to the bottom of the viewport so
 * it never causes horizontal scroll.
 */
export function InfoTooltip({ label, name }: { label: string; name: string }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const send = (event: TooltipEvent) => setOpen((current) => nextTooltipOpen(current, event))

  return (
    <span
      className="relative ml-1 inline-flex align-middle normal-case tracking-normal"
      onKeyDown={(e) => {
        if (e.key === 'Escape') send('escape')
      }}
    >
      <button
        type="button"
        aria-label={name}
        aria-describedby={id}
        aria-expanded={open}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-slate-300 text-[10px] font-semibold leading-none text-tertiary hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') send('hover-in')
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') send('hover-out')
        }}
        onFocus={(e) => {
          if (e.currentTarget.matches(':focus-visible')) send('keyboard-focus')
        }}
        onBlur={() => send('blur')}
        onClick={() => send('click')}
      >
        ?
      </button>
      <span
        id={id}
        role="tooltip"
        hidden={!open}
        className="fixed inset-x-4 bottom-4 z-50 rounded-md bg-inverse-surface px-3 py-2 text-left font-body-sm text-body-sm text-surface shadow-lg sm:absolute sm:inset-x-auto sm:bottom-full sm:left-1/2 sm:mb-2 sm:w-56 sm:-translate-x-1/2"
      >
        {label}
      </span>
    </span>
  )
}
