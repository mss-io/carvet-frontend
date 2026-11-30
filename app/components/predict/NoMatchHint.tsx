import { Icon } from '../Icon'

/** Screen-reader text for the hint; kept beside the visible copy so the two cannot drift. */
export const NO_MATCH_ANNOUNCEMENT =
  "No match in our data. That's fine. Fill in the specs in Your vehicle and click Predict for an estimate, even for cars that were never tested."

/** Shown when Find a car has no match: the manual form is the real way to predict an untested car. */
export function NoMatchHint({ onFillForm }: { onFillForm: () => void }) {
  return (
    <div className="rounded-lg bg-surface-container-low p-3 flex gap-2">
      <Icon name="info" className="text-primary shrink-0 mt-0.5" />
      <div className="flex flex-col gap-2">
        <p className="font-label-md text-label-md text-on-surface">No match in our data.</p>
        <p className="font-body-sm text-body-sm text-on-surface-variant">
          That&apos;s fine. Fill in the specs in <strong>Your vehicle</strong> and click <strong>Predict</strong> for an
          estimate, even for cars that were never tested.
        </p>
        <button type="button" className="btn-secondary h-9 px-3 text-body-sm w-fit" onClick={onFillForm}>
          Fill in Your vehicle
        </button>
      </div>
    </div>
  )
}
