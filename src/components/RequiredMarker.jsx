/**
 * Red asterisk for mandatory form fields. Keep aria-hidden; pair with aria-required on the control.
 */
export default function RequiredMarker() {
  return (
    <>
      {' '}
      <span className="ob-required-marker" aria-hidden="true">*</span>
      <span className="sr-only">(required)</span>
    </>
  )
}

/** Renders `label` plus a red asterisk when `required` is true. */
export function RequiredLabel({ children, required = false }) {
  return (
    <>
      {children}
      {required ? <RequiredMarker /> : null}
    </>
  )
}
