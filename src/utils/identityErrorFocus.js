/** Maps identity form error keys to accordion section ids. */
export const SECTION_FOR_ERROR = {
  firstName: 'legal',
  lastName: 'legal',
  middleName: 'legal',
  preferredName: 'preferred',
  dateOfBirth: 'dob',
  pronouns: 'gender',
  _pronounsCustom: 'gender',
  secondaryEmail: 'contact',
  primaryPhone: 'contact',
  secondaryPhone: 'contact',
  homePhone: 'contact',
  'currentResidence.line1': 'address',
  'currentResidence.city': 'address',
  'currentResidence.stateRegion': 'address',
  'currentResidence.postalCode': 'address',
  'currentResidence.countryCode': 'address',
  'currentResidence.preferredFutureLocations': 'address',
  'relationship.maritalStatus': 'relationship',
  // Co-parenting consistency is fixed in Family (Has children).
  'relationship.coParenting': 'family',
  'family.hasChildren': 'family',
  'family.childrenCount': 'family',
  'nationality.additionalNationalities': 'nationality',
  ssn: 'verification',
}

/** Focus order for related Family / Relationship consistency errors. */
export const FOCUS_FIELD_PRIORITY = [
  'family.hasChildren',
  'family.childrenCount',
  'relationship.coParenting',
]

export function sectionIdForErrorKey(key) {
  if (SECTION_FOR_ERROR[key]) return SECTION_FOR_ERROR[key]
  if (key.startsWith('currentResidence')) return 'address'
  if (key.startsWith('previousAddresses')) return 'previousAddresses'
  if (key.startsWith('nationality')) return 'nationality'
  if (key.startsWith('immigration')) return 'immigration'
  if (key.startsWith('relationship')) return 'relationship'
  if (key.startsWith('educations')) return 'education'
  if (key.startsWith('family')) return 'family'
  if (key.startsWith('career')) return 'career'
  if (key.startsWith('financial')) return 'financial'
  if (key.startsWith('safety')) return 'safety'
  if (key.startsWith('civil')) return 'civil'
  if (key === 'ssn' || key.startsWith('verification')) return 'verification'
  if (key === 'pronouns' || key === '_pronounsCustom' || key === 'gender') return 'gender'
  return null
}

export function openSectionForErrors(errors) {
  const keys = Object.keys(errors || {})
  for (const key of keys) {
    const section = sectionIdForErrorKey(key)
    if (section) return section
  }
  return 'legal'
}

/** Open every section that has an error so related fields stay visible together. */
export function sectionsForErrors(errors) {
  const sections = new Set()
  for (const key of Object.keys(errors || {})) {
    const section = sectionIdForErrorKey(key)
    if (section) sections.add(section)
  }
  if (errors?.['relationship.coParenting'] || errors?.['family.hasChildren']) {
    sections.add('relationship')
    sections.add('family')
  }
  if (sections.size === 0) sections.add('legal')
  return sections
}

export function preferredFocusField(errors) {
  for (const key of FOCUS_FIELD_PRIORITY) {
    if (errors?.[key]) return key
  }
  return Object.keys(errors || {})[0] || null
}

export function findFieldForErrorKey(errorKey, root = document) {
  if (!errorKey || !root) return null
  const safe = errorKey.replace(/\./g, '-')
  const byDescribed = root.getElementById?.(`${safe}-error`) || root.querySelector?.(`#${safe}-error`)
  const fromError = byDescribed?.closest?.('.ob-field, .ob-check-field')
    ?.querySelector('input, select, textarea, button')
  if (fromError) return fromError
  const byData = root.querySelector?.(`[data-error-key="${errorKey}"]`)
  if (byData) {
    if (byData.matches?.('input, select, textarea, button')) return byData
    return byData.querySelector?.('input, select, textarea, button') || byData
  }
  return root.querySelector?.(`[name="${errorKey}"]`)
    || root.querySelector?.(`[name="${errorKey.split('.').pop()}"]`)
    || null
}
