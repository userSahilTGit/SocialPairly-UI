import { formatPhoneStorage, splitPhone } from './phoneFormat'

const NAME_RE = /^[\p{L}][\p{L} .'-]{0,59}$/u
/** Common mailbox formats (includes apostrophe local-parts). Trim before testing. */
const EMAIL_RE = /^[A-Za-z0-9._%+'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/
const SSN_RE = /^\d{3}-\d{2}-\d{4}$/

export const NAME_PREFIXES = ['', 'Mr.', 'Ms.', 'Mrs.', 'Dr.', 'Other']
export const NAME_SUFFIXES = ['', 'None', 'Jr.', 'Sr.', 'II', 'III']
export const PRONOUN_OPTIONS = [
  '',
  'She/Her',
  'He/Him',
  'They/Them',
  'She/They',
  'He/They',
  'Prefer not to say',
  'Self-describe',
]
export const PRONOUN_SELF_DESCRIBE = 'Self-describe'
export const PRONOUN_CUSTOM_MAX = 40

/** Field-relative copy when Co-parenting=Yes but Has children≠Yes. */
export const CO_PARENTING_HAS_CHILDREN_ERROR =
  'Select Yes — required while Co-parenting is Yes'
export const CO_PARENTING_FIELD_ERROR =
  'Requires Has children = Yes in Family (or set Co-parenting to No)'
/** Preset select values that are stored as-is (excludes Self-describe, which needs free text). */
const PRONOUN_PRESETS = new Set(PRONOUN_OPTIONS.filter((p) => p && p !== PRONOUN_SELF_DESCRIBE))

export function isPronounSelfDescribe(value) {
  return String(value ?? '').trim() === PRONOUN_SELF_DESCRIBE
}

/** True when the stored value is free-text (not a preset and not blank). */
export function isCustomPronoun(value) {
  const v = String(value ?? '').trim()
  return !!v && !PRONOUN_PRESETS.has(v) && v !== PRONOUN_SELF_DESCRIBE
}

export function validateCustomPronoun(value, { required = false } = {}) {
  const v = trimValue(value)
  if (!v) return required ? 'Please enter your pronouns' : null
  if (v.length > PRONOUN_CUSTOM_MAX) return `Pronouns must be at most ${PRONOUN_CUSTOM_MAX} characters`
  if (!/^[\p{L}][\p{L}0-9 .'/-]{0,39}$/u.test(v)) {
    return 'Pronouns may use letters, numbers, spaces, slash, apostrophe, or hyphen'
  }
  if (v === PRONOUN_SELF_DESCRIBE) return 'Please enter your pronouns'
  return null
}

/** Select value + optional free-text for Self-describe. */
export function splitPronounsForForm(stored) {
  const raw = strOrEmpty(stored)
  if (!raw) return { pronouns: '', custom: '' }
  if (PRONOUN_PRESETS.has(raw)) return { pronouns: raw, custom: '' }
  if (raw === PRONOUN_SELF_DESCRIBE) return { pronouns: PRONOUN_SELF_DESCRIBE, custom: '' }
  return { pronouns: PRONOUN_SELF_DESCRIBE, custom: raw }
}

/** Value to persist: custom text when Self-describe is selected, otherwise the preset. */
export function resolvePronounsForPayload(pronouns, custom) {
  if (isPronounSelfDescribe(pronouns)) {
    const v = trimValue(custom)
    return v || null
  }
  return toNullableString(pronouns)
}
export const GENDER_OPTIONS = [
  '',
  'Woman',
  'Man',
  'Non-binary',
  'Self-describe',
  'Prefer not to say',
]
export const GENDER_VISIBILITY = [
  { value: 'HIDDEN', label: 'Hidden' },
  { value: 'MATCHES', label: 'Shown to potential matches' },
  { value: 'PUBLIC', label: 'Public' },
]
export const CONTACT_METHODS = [
  { value: '', label: 'Select' },
  { value: 'EMAIL', label: 'Email' },
  { value: 'SMS', label: 'SMS' },
  { value: 'PHONE', label: 'Phone call' },
  { value: 'ANY', label: 'Any' },
]
export const BEST_TIMES = [
  { value: '', label: 'Select' },
  { value: 'MORNING', label: 'Morning' },
  { value: 'AFTERNOON', label: 'Afternoon' },
  { value: 'EVENING', label: 'Evening' },
  { value: 'ANY', label: 'Any time' },
]

export const MIN_AGE = 18
/** Upper bound for date of birth (rejects centuries-old dates while allowing elderly members). */
export const MAX_AGE = 120

export const MAX_PREVIOUS_ADDRESSES = 10
export const MAX_EDUCATIONS = 7
/** Exact years allowed in the numeric field (0–15). */
export const YEARS_IN_PROFESSION_MAX = 15
/** Stored value meaning “15+ years” (hides the numeric field in the UI). */
export const YEARS_IN_PROFESSION_PLUS = 16
/** Max event travel radius in miles (ADO #1547). */
export const MAX_EVENT_TRAVEL_RADIUS_MILES = 100
/** Max children count — own + adopted combined (ADO #1555). */
export const MAX_CHILDREN_COUNT = 10
/** Max number of pets. */
export const MAX_PETS_COUNT = 5
/** Max languages on Identity — each language once. */
export const MAX_LANGUAGES = 15
export const DUPLICATE_LANGUAGE_ERROR = 'Each language can only be added once'
export const MAX_LANGUAGES_ERROR = `A maximum of ${MAX_LANGUAGES} languages is allowed`

export const EMPTY_PREVIOUS_ADDRESS = {
  id: null,
  line1: '',
  line2: '',
  unit: '',
  city: '',
  stateRegion: '',
  countryCode: '',
  postalCode: '',
  residenceType: '',
  fromMonth: '',
  fromYear: '',
  toMonth: '',
  toYear: '',
  reasonForMoving: '',
}

export const EMPTY_EDUCATION = {
  id: null,
  educationLevel: '',
  degree: '',
  fieldOfStudy: '',
  institution: '',
  city: '',
  countryCode: '',
  startMonth: '',
  startYear: '',
  graduationMonth: '',
  graduationYear: '',
  currentlyStudying: false,
  honors: '',
  showInstitutionPublicly: false,
  verificationDocumentId: null,
}

/** Digits 0–9 only (blocks e/E/+/-/.). */
export function formatUnsignedDigits(value, maxLen = 10) {
  const digits = String(value ?? '').replace(/\D/g, '')
  return maxLen != null ? digits.slice(0, maxLen) : digits
}

/** Letters, numbers, and spaces only. */
export function formatAlphanumericText(value) {
  return String(value ?? '')
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s{2,}/g, ' ')
}

/** Letters and spaces only (occupation / career text — no digits). */
export function formatLettersSpacesText(value) {
  return String(value ?? '')
    .replace(/[^\p{L}\s]/gu, '')
    .replace(/\s{2,}/g, ' ')
}

/** Additional nationalities free-text: letters, spaces, commas, hyphens, periods (U.S.A.). */
export function formatNationalityListText(value) {
  return String(value ?? '')
    .replace(/[^\p{L}\s,\-.']/gu, '')
    .replace(/\s{2,}/g, ' ')
}

/** Employer/company name: letters, spaces, and common punctuation only (no digits). */
export function formatEmployerName(value) {
  return String(value ?? '')
    .replace(/[^\p{L} .'-]/gu, '')
    .replace(/\s{2,}/g, ' ')
}

/** Prevent scientific-notation / signed keys on numeric fields. */
export function blockInvalidNumberKeys(e) {
  if (['e', 'E', '+', '-', '.'].includes(e.key)) e.preventDefault()
}

/** Letters, numbers, spaces, / and - (employment type e.g. OPT/CPT, H1B). */
export function formatEmploymentTypeText(value) {
  return String(value ?? '')
    .replace(/[^\p{L}\p{N}\s/\-]/gu, '')
    .replace(/\s{2,}/g, ' ')
}

const CAREER_TEXT_RE = /^[\p{L}][\p{L} ]*$/u
const EMPLOYER_NAME_RE = /^[\p{L}][\p{L} .'-]*$/u
const EMPLOYMENT_TYPE_RE = /^[\p{L}\p{N}][\p{L}\p{N}\s/\-]*$/u

export function validateCareerAlphanumeric(value, label) {
  const v = String(value ?? '').trim()
  if (!v) return null
  if (!CAREER_TEXT_RE.test(v)) return `${label} may contain letters and spaces only`
  return null
}

export const ID_DOCUMENT_DIGIT_LEN = 8
/** State ID / US driver license: exactly 8 alphanumeric characters (A–Z, 0–9). */
export const STATE_OR_DL_NUMBER_RE = /^[A-Za-z0-9]{8}$/

/** Strip special characters; keep letters/digits only, max 8, uppercase. */
export function formatStateOrDlNumber(value) {
  return String(value ?? '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, ID_DOCUMENT_DIGIT_LEN)
}

export function validateIdDocumentNumber(type, number) {
  const docType = String(type ?? '').trim().toUpperCase()
  const v = trimValue(number)
  if (!v) return null
  if (docType === 'DRIVER_LICENSE' || docType === 'STATE_ID') {
    if (!STATE_OR_DL_NUMBER_RE.test(v)) {
      return `${docType === 'STATE_ID' ? 'State ID' : "Driver's license"} number must be exactly 8 letters or numbers (no special characters)`
    }
  }
  if (v.length > 100) return 'Document number is too long'
  return null
}

export function validateEmployerName(value) {
  const v = String(value ?? '').trim()
  if (!v) return null
  if (/\d/.test(v)) return 'Employer name cannot contain numbers'
  if (!EMPLOYER_NAME_RE.test(v)) return 'Employer name may contain letters and spaces only'
  return null
}

export function validateEmploymentType(value) {
  const v = String(value ?? '').trim()
  if (!v) return null
  if (!EMPLOYMENT_TYPE_RE.test(v)) return 'Employment type may contain letters, numbers, spaces, / and - only'
  return null
}

export const EDUCATION_MIN_YEAR = 1970
/** Earliest school/education start relative to birth year (blocks start = DOB year). */
export const MIN_EDUCATION_START_AGE_YEARS = 5

/** Letters and spaces only (city). */
export function formatEducationCity(value) {
  return String(value ?? '').replace(/[^\p{L}\s]/gu, '').replace(/\s{2,}/g, ' ')
}

export const MAX_PREFERRED_FUTURE_STATES = 5
export const MAX_PREFERRED_FUTURE_CITIES = 50
const PREFERRED_LOCATION_TEXT_RE = /^[\p{L}][\p{L} .'-]*$/u

/** Letters, spaces, and common place-name punctuation (preferred future locations). */
export function formatPreferredLocationText(value) {
  return String(value ?? '')
    .replace(/[^\p{L} .'-]/gu, '')
    .replace(/\s{2,}/g, ' ')
}

export function countPreferredFutureCities(locations) {
  return (locations || []).reduce((n, group) => n + (group.cities?.length || 0), 0)
}

/** Normalize API/form preferred future locations (supports legacy string arrays). */
export function normalizePreferredFutureLocations(raw) {
  if (!Array.isArray(raw)) return []
  if (raw.every((item) => typeof item === 'string')) {
    const cities = raw.map((s) => trimValue(s)).filter(Boolean)
    return cities.length ? [{ state: '', cities }] : []
  }
  const result = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const state = trimValue(item.state)
    const cities = Array.isArray(item.cities)
      ? item.cities.map((c) => trimValue(c)).filter(Boolean)
      : []
    if (state || cities.length) result.push({ state, cities })
  }
  return result
}

export function sanitizePreferredFutureLocationsForPayload(locations) {
  const merged = new Map()
  for (const group of normalizePreferredFutureLocations(locations)) {
    const state = trimValue(group.state)
    if (!state) continue
    const key = state.toLowerCase()
    const existing = merged.get(key) || { state, cities: [] }
    const seen = new Set(existing.cities.map((c) => c.toLowerCase()))
    for (const city of group.cities || []) {
      const trimmed = trimValue(city)
      if (!trimmed) continue
      const cityKey = trimmed.toLowerCase()
      if (!seen.has(cityKey)) {
        seen.add(cityKey)
        existing.cities.push(trimmed)
      }
    }
    merged.set(key, existing)
  }
  return [...merged.values()].filter((g) => g.cities.length > 0)
}

/** Normalize address fields for current-vs-previous equality checks. */
export function addressFingerprint(addr = {}) {
  const part = (v) => String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
  return [
    part(addr.line1),
    part(addr.line2),
    part(addr.unit),
    part(addr.city),
    part(addr.stateRegion),
    part(addr.postalCode),
    part(addr.countryCode),
  ].join('|')
}

/** True when the address has enough filled fields to compare meaningfully. */
export function addressHasIdentity(addr = {}) {
  return Boolean(
    trimValue(addr.line1)
    || trimValue(addr.city)
    || trimValue(addr.stateRegion)
    || trimValue(addr.postalCode),
  )
}

/** Stable key used to detect identical education rows. */
export function educationFingerprint(edu = {}) {
  const part = (v) => String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
  return [
    part(edu.educationLevel),
    part(edu.institution),
    part(edu.degree),
    part(edu.fieldOfStudy),
    part(edu.startYear),
    edu.currentlyStudying ? 'current' : part(edu.graduationYear),
  ].join('|')
}

export function isYearsInProfessionPlus(value) {
  const n = toNullableInt(value)
  return n != null && n >= YEARS_IN_PROFESSION_PLUS
}

export function normalizeYearsInProfessionForForm(value) {
  const n = toNullableInt(value)
  if (n == null) return ''
  if (n >= YEARS_IN_PROFESSION_PLUS) return String(YEARS_IN_PROFESSION_PLUS)
  if (n < 0) return ''
  return String(n)
}

export function validatePreferredLocationAdd(state, city, existingLocations) {
  const st = trimValue(state)
  const ct = trimValue(city)
  if (!st) return 'State is required'
  if (!ct) return 'City is required'
  if (!PREFERRED_LOCATION_TEXT_RE.test(st)) return 'State may contain letters and spaces only'
  if (!PREFERRED_LOCATION_TEXT_RE.test(ct)) return 'City may contain letters and spaces only'

  const locations = normalizePreferredFutureLocations(existingLocations)
  const stateKey = st.toLowerCase()
  const existingState = locations.find((g) => trimValue(g.state).toLowerCase() === stateKey)
  const stateCount = locations.filter((g) => trimValue(g.state)).length

  if (!existingState && stateCount >= MAX_PREFERRED_FUTURE_STATES) {
    return `A maximum of ${MAX_PREFERRED_FUTURE_STATES} states is allowed`
  }
  if (countPreferredFutureCities(locations) >= MAX_PREFERRED_FUTURE_CITIES) {
    return `A maximum of ${MAX_PREFERRED_FUTURE_CITIES} cities is allowed across all states`
  }
  if (existingState?.cities?.some((c) => trimValue(c).toLowerCase() === ct.toLowerCase())) {
    return 'This city is already listed for this state'
  }
  return null
}

/** Letters and spaces only (degree, field, institution, honors). */
export function formatEducationText(value) {
  return String(value ?? '').replace(/[^\p{L}\s]/gu, '').replace(/\s{2,}/g, ' ')
}

/** Digits only, max 4 (education years). */
export function formatEducationYear(value) {
  return String(value ?? '').replace(/\D/g, '').slice(0, 4)
}

export const EMPTY_LANGUAGE = {
  languageCode: '',
  proficiency: '',
}

export const EMPTY_IDENTITY_FORM = {
  namePrefix: '',
  firstName: '',
  middleName: '',
  lastName: '',
  nameSuffix: '',
  preferredName: '',
  dateOfBirth: '',
  pronouns: '',
  /** Free-text pronouns when the select is Self-describe. */
  _pronounsCustom: '',
  gender: '',
  genderShownToMatches: 'MATCHES',
  primaryEmail: '',
  emailVerified: false,
  secondaryEmail: '',
    primaryPhone: '',
    phoneVerified: false,
    /** Dial code kept so a national-only field still saves as +CC-number. */
    _primaryPhoneDialCode: '',
    secondaryPhone: '',
    _secondaryPhoneDialCode: '',
    homePhone: '',
    _homePhoneDialCode: '',
  preferredContactMethod: '',
  bestTimeToContact: '',
  currentResidence: {
    line1: '',
    line2: '',
    unit: '',
    city: '',
    stateRegion: '',
    postalCode: '',
    countryCode: '',
    residenceType: '',
    moveInMonth: '',
    moveInYear: '',
    willingToRelocate: '',
    eventTravelRadiusMiles: '',
    preferredFutureLocations: [],
  },
  previousAddresses: [],
  nationality: {
    countryOfBirth: '',
    primaryNationality: '',
    countryOfCitizenship: '',
    additionalNationalities: [],
    languages: [],
  },
  immigration: {
    currentCountryOfResidence: '',
    residencyCategory: '',
    internationalRelocationPref: '',
    futureSponsorshipRequired: '',
    openToPartnerAbroad: '',
    preferredFutureCountries: [],
  },
  relationship: {
    maritalStatus: '',
    previousMarriagesCount: '',
    divorcesCount: '',
    annulmentsCount: '',
    currentlySeparated: false,
    divorceFinalized: false,
    mostRecentDivorceYear: '',
    coParenting: '',
    unresolvedCommitments: '',
    relationshipModelPref: '',
  },
  family: {
    hasChildren: '',
    childrenCount: '',
    childAgeRanges: [],
    childrenLiveWithUser: '',
    custodyArrangement: '',
    futureChildrenPref: '',
    openToPartnerWithChildren: '',
    preferredFutureChildrenCount: '',
    adoptionPref: '',
    fosterPref: '',
    elderCare: '',
    otherDependents: '',
    petsInfo: '',
  },
  educations: [],
  career: {
    employmentStatus: '',
    employmentType: '',
    jobFunction: '',
    industry: '',
    seniority: '',
    companySize: '',
    workArrangement: '',
    workSchedule: '',
    selfEmploymentCategory: '',
    yearsInProfession: '',
    careerSatisfaction: '',
    travelFrequency: '',
    relocationPossibility: '',
    careerAmbitions: '',
    workLifeBalancePref: '',
    employerName: '',
    showEmployerPublicly: false,
  },
  financial: {
    incomeRange: '',
    creditScoreRange: '',
    savingsRange: '',
    housingStatus: '',
    generalDebtRange: '',
    studentLoanRange: '',
    financialGoals: '',
    savingsHabits: '',
    spendingStyle: '',
    budgetConsciousness: '',
    jointFinancePref: '',
    separateFinancePref: '',
    householdContributionExpectation: '',
    extendedFamilySupportPref: '',
  },
  safety: {
    criminalConviction: '',
    pendingCriminalCases: '',
    protectiveRestrainingOrder: '',
    dvStalkingSexualOffense: '',
    governmentOffenderRegistry: '',
    jurisdiction: '',
    approxYear: '',
    caseResolved: false,
    explanation: '',
  },
  civilJudgment: {
    hasJudgment: '',
    categories: '',
    jurisdiction: '',
    approxYear: '',
    resolved: false,
    explanation: '',
  },
  incomeRangeSharePreference: 'PRIVATE',
    ssn: '',
    idDocumentType: '',
    idDocumentNumber: '',
    verificationSummary: null,
  backgroundConsent: null,
  _countryPostalRegex: '',
}

export function trimValue(v) {
  if (v == null) return ''
  return String(v).trim()
}

export function humanizeEnum(value) {
  if (value == null || value === '') return ''
  return String(value).replace(/_/g, ' ')
}

/** Child age chips: 0_2 → 0-2, 18_PLUS → 18+ (not "0 2" / "18 PLUS"). */
export function formatChildAgeRangeLabel(value) {
  if (value == null || value === '') return ''
  const code = String(value).trim().toUpperCase()
  if (code === '18_PLUS' || code === '18PLUS') return '18+'
  if (/^\d+_\d+$/.test(code)) return code.replace('_', '-')
  return humanizeEnum(value)
}

function strOrEmpty(v) {
  return v == null ? '' : String(v)
}

function numOrEmpty(v) {
  return v == null || v === '' ? '' : v
}

function boolOrFalse(v) {
  return v === true
}

function toNullableString(v) {
  const t = trimValue(v)
  return t === '' ? null : t
}

function toNullableInt(v) {
  if (v === '' || v == null) return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function toNullableBool(v) {
  if (v === '' || v == null) return null
  return !!v
}

export function validateName(value, { required = false, field = 'Name' } = {}) {
  const v = trimValue(value)
  if (!v) {
    return required ? `${field} is required` : null
  }
  if (v.length > 60) return `${field} is too long`
  if (!NAME_RE.test(v)) return `${field} contains invalid characters`
  return null
}

export function calcAge(dob) {
  if (!dob) return null
  const d = typeof dob === 'string' ? new Date(`${dob}T00:00:00`) : new Date(dob)
  if (Number.isNaN(d.getTime())) return null
  const today = new Date()
  let age = today.getFullYear() - d.getFullYear()
  const m = today.getMonth() - d.getMonth()
  if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age -= 1
  return age
}

function toIsoDateLocal(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** HTML date input bounds: earliest = MAX_AGE years ago, latest = MIN_AGE years ago. */
export function dobInputBounds(referenceDate = new Date()) {
  const max = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate())
  max.setFullYear(max.getFullYear() - MIN_AGE)
  const min = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate())
  min.setFullYear(min.getFullYear() - MAX_AGE)
  return { min: toIsoDateLocal(min), max: toIsoDateLocal(max) }
}

export function validateDob(dob, { required = false } = {}) {
  const v = trimValue(dob)
  if (!v) return required ? 'Date of birth is required' : null
  const d = new Date(`${v}T00:00:00`)
  if (Number.isNaN(d.getTime())) return 'Invalid date'
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  if (d >= today) return 'Date of birth must be in the past'
  const age = calcAge(v)
  if (age == null) return 'Invalid date'
  if (age < MIN_AGE) return `You must be at least ${MIN_AGE} years old to continue`
  if (age > MAX_AGE) return `Date of birth cannot be more than ${MAX_AGE} years ago`
  return null
}

export function validateEmail(value, { required = false } = {}) {
  const v = trimValue(value)
  if (!v) return required ? 'Email is required' : null
  if (!EMAIL_RE.test(v)) return 'Invalid email format'
  return null
}

/** Strip letters from phone input while typing (#1551). */
export function sanitizePhoneInput(value) {
  return String(value ?? '').replace(/[a-zA-Z]/g, '')
}

export function validatePhoneOptional(value) {
  const v = trimValue(value)
  if (!v) return null
  if (/[a-zA-Z]/.test(v)) return 'Phone number cannot contain letters'
  const digits = v.replace(/\D/g, '')
  if (digits.length === 11 && digits.startsWith('1')) return null
  if (digits.length === 10) return null
  return 'Enter a valid 10-digit phone number (e.g. +(1) 408 123 4567)'
}

export const US_PHONE_ERROR = 'Enter a valid US phone number (+1 followed by 10 digits, e.g. (408) 123-4567)'
export const US_DIAL_CODE = '+1'

function isUsDialCode(dialCode) {
  const cc = String(dialCode ?? '').replace(/\D/g, '')
  return !cc || cc === '1'
}

/** Strips a leading US country digit from an 11-digit number so only the 10 national digits remain. */
function usNationalDigits(raw, dialCode) {
  let digits = String(raw ?? '').replace(/\D/g, '')
  if (isUsDialCode(dialCode) && digits.length === 11 && digits.startsWith('1')) {
    digits = digits.slice(1)
  }
  return digits
}

/** Primary and secondary contact numbers must be US numbers (+1 and exactly 10 digits). */
export function validateUsPhoneOptional(value, dialCode = '') {
  const v = trimValue(value)
  if (!v) return null
  if (/[a-zA-Z]/.test(v)) return 'Phone number cannot contain letters'
  if (!isUsDialCode(dialCode)) return US_PHONE_ERROR
  const plusDigits = v.replace(/\D/g, '')
  if (v.startsWith('+') && !plusDigits.startsWith('1')) return US_PHONE_ERROR
  return usNationalDigits(v, dialCode).length === 10 ? null : US_PHONE_ERROR
}

/**
 * Identity contact fields show the national number only.
 * Storage values such as +91-9836387634 are split so validation sees 10 digits.
 * Non-phone placeholders (for example oauth tokens) become blank.
 */
export function contactPhoneParts(stored) {
  const raw = strOrEmpty(stored)
  if (!raw || /[a-zA-Z]/.test(raw)) return { national: '', dialCode: '' }
  const parts = splitPhone(raw)
  if (!parts.national) return { national: '', dialCode: '' }
  return { national: parts.national, dialCode: parts.countryCode || '' }
}

/** While typing, a pasted +CC-number becomes the national digits and its dial code. */
export function parseContactPhoneInput(value) {
  const cleaned = sanitizePhoneInput(value)
  const trimmed = cleaned.trim()
  const digits = trimmed.replace(/\D/g, '')
  if (/^\+\d{1,4}-/.test(trimmed) || (trimmed.startsWith('+') && digits.length >= 8)) {
    const parts = splitPhone(trimmed)
    if (parts.national) {
      return { value: parts.national, dialCode: parts.countryCode || '' }
    }
  }
  return { value: cleaned, dialCode: null }
}

/** Rebuild CountryCode-PhoneNumber for the API. Blank stays null so the stored number is unchanged. */
export function contactPhoneForPayload(national, dialCode, { usOnly = false } = {}) {
  const raw = trimValue(national)
  if (!raw) return null
  if (/^\+\d/.test(raw)) {
    const parts = splitPhone(raw)
    if (!parts.national) return null
    return formatPhoneStorage(parts.countryCode, parts.national)
  }
  if (usOnly) {
    const digits = usNationalDigits(raw, dialCode)
    if (!digits) return null
    return formatPhoneStorage(dialCode || US_DIAL_CODE, digits)
  }
  const digits = raw.replace(/\D/g, '')
  if (!digits) return null
  return formatPhoneStorage(dialCode || '+91', digits)
}

/** Absolute earliest approx year when DOB is unknown: current year − {@link MAX_AGE}. */
export function minApproxYearBound(now = new Date(), dateOfBirth = null) {
  const max = now instanceof Date ? now.getFullYear() : currentCalendarYear()
  let min = max - MAX_AGE
  if (dateOfBirth) {
    const dobYear = new Date(`${dateOfBirth}T00:00:00`).getFullYear()
    if (Number.isFinite(dobYear)) {
      min = Math.max(min, dobYear)
    }
  }
  return min
}

export function currentCalendarYear() {
  return new Date().getFullYear()
}

/** Max lengths aligned with `user_life_profile` civil columns. */
export const CIVIL_CATEGORIES_MAX_LEN = 255
export const CIVIL_JURISDICTION_MAX_LEN = 120
export const CIVIL_EXPLANATION_MAX_LEN = 2000

/** Validates disclosure / judgment years (#1558, #1559). Rejects 1900-style extremes. */
export function validateApproxYear(value, { required = false, dateOfBirth = null, now = new Date() } = {}) {
  const v = trimValue(value)
  if (!v) return required ? 'Year is required' : null
  const max = now instanceof Date ? now.getFullYear() : currentCalendarYear()
  const min = minApproxYearBound(now instanceof Date ? now : new Date(), dateOfBirth)
  if (!/^\d{4}$/.test(v)) {
    return `Enter a 4-digit year between ${min} and ${max}`
  }
  const year = Number(v)
  if (!Number.isInteger(year) || year < min || year > max) {
    return `Year must be between ${min} and ${max}`
  }
  return null
}

export const PROFICIENCY_LEVELS = [
  { value: 'BASIC', label: 'Basic' },
  { value: 'CONVERSATIONAL', label: 'Conversational' },
  { value: 'FLUENT', label: 'Fluent' },
  { value: 'NATIVE', label: 'Native' },
]

/**
 * Common ISO-3166 aliases (official + everyday names). Used so multi-word and
 * abbreviated forms resolve the same way as industry country pickers.
 */
export const NATIONALITY_ALIASES = {
  US: ['USA', 'U.S.', 'U.S.A.', 'United States of America', 'America'],
  GB: ['UK', 'U.K.', 'Great Britain', 'Britain', 'United Kingdom of Great Britain and Northern Ireland'],
  AE: ['UAE', 'U.A.E.'],
  KR: ['South Korea', 'Republic of Korea'],
  KP: ['North Korea', "Democratic People's Republic of Korea"],
  RU: ['Russia', 'Russian Federation'],
  CZ: ['Czechia', 'Czech Republic'],
  NL: ['Holland', 'Netherlands', 'The Netherlands'],
  VA: ['Vatican', 'Vatican City', 'Holy See'],
  CD: ['DRC', 'Congo-Kinshasa', 'Democratic Republic of the Congo', 'Congo, Democratic Republic of the'],
  CG: ['Congo-Brazzaville', 'Republic of the Congo', 'Congo'],
  TZ: ['Tanzania', 'United Republic of Tanzania'],
  BO: ['Bolivia', 'Plurinational State of Bolivia'],
  IR: ['Iran', 'Islamic Republic of Iran'],
  SY: ['Syria', 'Syrian Arab Republic'],
  LA: ['Laos', "Lao People's Democratic Republic"],
  MD: ['Moldova', 'Republic of Moldova'],
  MK: ['North Macedonia', 'Macedonia'],
  BN: ['Brunei', 'Brunei Darussalam'],
  CI: ["Cote d'Ivoire", "Côte d'Ivoire", 'Ivory Coast'],
  CV: ['Cabo Verde', 'Cape Verde'],
  SZ: ['Eswatini', 'Swaziland'],
  MM: ['Myanmar', 'Burma'],
  TL: ['Timor-Leste', 'East Timor'],
  FM: ['Micronesia', 'Federated States of Micronesia'],
  ST: ['Sao Tome and Principe', 'São Tomé and Príncipe'],
}

function normalizeNationalityKey(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[.’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Build lookup maps: ISO code, official name, and aliases → code. */
export function buildNationalityLookup(countries = []) {
  const byKey = new Map()
  for (const c of countries || []) {
    const code = String(c?.code || '').trim().toUpperCase()
    if (!code) continue
    byKey.set(normalizeNationalityKey(code), code)
    if (c?.name) byKey.set(normalizeNationalityKey(c.name), code)
    for (const alias of NATIONALITY_ALIASES[code] || []) {
      byKey.set(normalizeNationalityKey(alias), code)
    }
  }
  return byKey
}

export function matchNationalityToken(token, lookup) {
  const key = normalizeNationalityKey(token)
  if (!key) return null
  return lookup.get(key) || null
}

/**
 * Split free-text nationalities using industry-standard rules:
 * 1) Comma / semicolon / newline are separators.
 * 2) A whole segment is matched first (preserves "United States", "Trinidad and Tobago").
 * 3) Only if the segment is unknown, fall back to splitting on " and " / "&".
 */
export function splitNationalityTokens(text, countries = []) {
  const lookup = buildNationalityLookup(countries)
  const segments = String(text ?? '')
    .split(/[,;\n]+/)
    .map((t) => trimValue(t))
    .filter(Boolean)

  const tokens = []
  for (const segment of segments) {
    if (matchNationalityToken(segment, lookup)) {
      tokens.push(segment)
      continue
    }
    const parts = segment.split(/\s+and\s+|\s*&\s*/i).map((t) => trimValue(t)).filter(Boolean)
    if (parts.length > 1) {
      // Prefer keeping the whole segment when any part alone is not a country
      // but the combined name might be intended as one multi-word country.
      const allPartsKnown = parts.every((p) => matchNationalityToken(p, lookup))
      if (allPartsKnown) {
        tokens.push(...parts)
      } else {
        tokens.push(segment)
      }
    } else {
      tokens.push(segment)
    }
  }
  return tokens
}

/** Entries in the free-text list that don't match a country name, ISO code, or alias. */
export function unrecognizedNationalityTokens(text, countries = []) {
  const lookup = buildNationalityLookup(countries)
  if (!lookup.size) return []
  return splitNationalityTokens(text, countries).filter((token) => !matchNationalityToken(token, lookup))
}

const NON_CITIZEN_RESIDENCY = ['PERMANENT_RESIDENT', 'WORK_AUTHORIZED', 'STUDENT', 'TEMPORARY_RESIDENT']

/**
 * Cross-checks Nationality vs Immigration. `errors` block saving (mirrors the server);
 * `warnings` are advisory. Keys match form field paths.
 */
export function nationalityImmigrationChecks(form, countries = []) {
  const errors = {}
  const warnings = {}
  const nat = form?.nationality || {}
  const imm = form?.immigration || {}
  const up = (v) => trimValue(v).toUpperCase()
  const nameOf = (code) => (countries || []).find((c) => c.code === code)?.name || code

  const primary = up(nat.primaryNationality)
  const citizenship = up(nat.countryOfCitizenship)
  const additional = (nat.additionalNationalities || []).map(up).filter(Boolean)
  const held = new Set([primary, citizenship, ...additional].filter(Boolean))
  const residence = up(imm.currentCountryOfResidence)
  const category = up(imm.residencyCategory)
  const sponsorship = up(imm.futureSponsorshipRequired)
  const addressCountry = up(form?.currentResidence?.countryCode)

  if (category === 'CITIZEN' && sponsorship === 'YES') {
    errors['immigration.futureSponsorshipRequired'] =
      'Citizens do not need visa sponsorship. Choose No or Prefer not to say.'
  } else if (category === 'PERMANENT_RESIDENT' && sponsorship === 'YES') {
    warnings['immigration.futureSponsorshipRequired'] =
      'Permanent residents usually do not need sponsorship. Double-check this answer.'
  }

  if (residence && category && held.size) {
    const holdsResidence = held.has(residence)
    if (category === 'CITIZEN' && !holdsResidence) {
      errors['immigration.residencyCategory'] =
        `You chose Citizen, but ${nameOf(residence)} is not one of your nationalities. `
        + 'Add it under Additional nationalities or choose another category.'
    } else if (NON_CITIZEN_RESIDENCY.includes(category) && holdsResidence) {
      errors['immigration.residencyCategory'] =
        `You hold ${nameOf(residence)} nationality, so your residency category there should be Citizen.`
    }
  } else if (category === 'CITIZEN' && residence && !held.size) {
    warnings['immigration.residencyCategory'] =
      'Add your nationality above so we can confirm your citizenship.'
  }

  if (primary && citizenship && primary !== citizenship && !additional.includes(citizenship)) {
    warnings['nationality.countryOfCitizenship'] =
      `Country of citizenship (${nameOf(citizenship)}) differs from your primary nationality (${nameOf(primary)}). `
      + `If you hold both, add ${nameOf(citizenship)} to Additional nationalities.`
  }

  if (residence && addressCountry && residence !== addressCountry) {
    warnings['immigration.currentCountryOfResidence'] =
      `Your current address is in ${nameOf(addressCountry)}, but your country of residence is ${nameOf(residence)}.`
  }

  return { errors, warnings }
}

export function resolveAdditionalNationalities(text, countries = []) {
  const tokens = splitNationalityTokens(text, countries)
  if (!tokens.length) return []

  const lookup = buildNationalityLookup(countries)
  const resolved = []
  const seen = new Set()
  for (const token of tokens) {
    const code = matchNationalityToken(token, lookup)
    if (code && !seen.has(code)) {
      seen.add(code)
      resolved.push(code)
    }
  }
  return resolved
}

export function formatAdditionalNationalitiesText(codes, countries = []) {
  if (!Array.isArray(codes) || !codes.length) return ''
  const byCode = new Map((countries || []).map((c) => [c.code, c.name]))
  return codes.map((code) => byCode.get(code) || code).join(', ')
}

/** Format digits as XXX-XX-XXXX while typing. */
export function formatSsnInput(value) {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 9)
  if (digits.length <= 3) return digits
  if (digits.length <= 5) return `${digits.slice(0, 3)}-${digits.slice(3)}`
  return `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`
}

export function validateSsn(value, { required = false } = {}) {
  const v = trimValue(value)
  if (!v) return required ? 'SSN is required' : null
  if (v.includes('*')) return null // already masked from server
  const formatted = formatSsnInput(v)
  if (!SSN_RE.test(formatted)) return 'SSN must be XXX-XX-XXXX'
  return null
}

/** Days from the 1st of move-in month/year through today (inclusive of elapsed days). */
export function residenceDurationLabel(moveInMonth, moveInYear) {
  const month = Number(moveInMonth)
  const year = Number(moveInYear)
  if (!month || !year || month < 1 || month > 12) return ''
  const moveIn = new Date(year, month - 1, 1)
  const now = new Date()
  const start = new Date(moveIn.getFullYear(), moveIn.getMonth(), moveIn.getDate())
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (start > end) return 'Less than 1 day'
  const days = Math.floor((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000))
  if (days < 1) return 'Less than 1 day'
  return `${days.toLocaleString()} day${days === 1 ? '' : 's'}`
}

function resolvePostalRegex(form, countryCode, refData) {
  const code = trimValue(countryCode).toUpperCase()
  if (!code) return trimValue(form?._countryPostalRegex)
  // Phase 1 US: canonical ZIP = 5 digits or ZIP+4
  if (code === 'US') return US_ZIP_REGEX.source
  const fromList = (refData?.countries || []).find((c) => c.code === code)
  if (fromList?.postalRegex) return fromList.postalRegex
  if (trimValue(form?._countryPostalRegex) && form?.currentResidence?.countryCode === code) {
    return form._countryPostalRegex
  }
  return ''
}

/** US ZIP: 12345 or 12345-6789 */
export const US_ZIP_REGEX = /^[0-9]{5}(-[0-9]{4})?$/

/** India PIN: exactly 6 digits, first digit 1-9. */
export const IN_PIN_REGEX = /^[1-9][0-9]{5}$/

/**
 * Format postal input for the selected country.
 * US keeps ZIP / ZIP+4 hyphen formatting; India keeps 6 digits with no hyphen.
 */
export function formatZipInput(value, countryCode) {
  const code = String(countryCode ?? '').trim().toUpperCase()
  const raw = String(value ?? '')

  if (!code || code === 'US') {
    const digits = raw.replace(/\D/g, '').slice(0, 9)
    if (digits.length <= 5) return digits
    return `${digits.slice(0, 5)}-${digits.slice(5)}`
  }

  if (code === 'IN') {
    return raw.replace(/\D/g, '').slice(0, 6)
  }

  if (code === 'CA' || code === 'GB') {
    return raw.replace(/[^A-Za-z0-9 ]/g, '').toUpperCase().slice(0, 10)
  }

  // Most other countries: digits only, no US-style hyphen insertion.
  const compact = raw.replace(/\s+/g, '').replace(/-/g, '')
  if (/^\d+$/.test(compact)) {
    return compact.slice(0, 10)
  }
  return raw.replace(/[^A-Za-z0-9 -]/g, '').slice(0, 12)
}

export function postalPlaceholder(countryCode) {
  const code = String(countryCode ?? '').trim().toUpperCase()
  if (code === 'IN') return 'e.g. 600032'
  if (code === 'CA') return 'e.g. A1A 1A1'
  if (code === 'GB') return 'e.g. SW1A 1AA'
  if (code && code !== 'US') return 'Postal / zip code'
  return '12345 or 12345-6789'
}

export function postalMaxLength(countryCode) {
  const code = String(countryCode ?? '').trim().toUpperCase()
  if (code === 'IN') return 6
  if (code === 'CA' || code === 'GB') return 10
  if (code && code !== 'US') return 12
  return 10
}

function validatePostal(postalCode, countryCode, form, refData, key, errors) {
  const postal = trimValue(postalCode)
  const code = trimValue(countryCode).toUpperCase()
  if (!postal) return
  if (code === 'US' || (!code && postal)) {
    if (!US_ZIP_REGEX.test(postal)) {
      errors[key] = 'Zip code must be 5 digits or 5 digits-4 digits (e.g. 12345 or 12345-6789)'
    }
    return
  }
  if (!code) return
  const regex = resolvePostalRegex(form, code, refData)
  if (!regex) return
  try {
    if (!new RegExp(regex).test(postal)) {
      errors[key] = `Invalid zip code for ${code}`
    }
  } catch {
    // ignore invalid regex from reference data
  }
}

function yearMonthValue(month, year) {
  const y = Number(year)
  if (!Number.isFinite(y)) return null
  const m = month === '' || month == null ? 1 : Number(month)
  if (!Number.isFinite(m) || m < 1 || m > 12) return null
  return y * 12 + m
}

/** Current month as a year*12+month key, read from the clock so limits roll forward automatically. */
function currentYearMonthValue(now = new Date()) {
  return now.getFullYear() * 12 + (now.getMonth() + 1)
}

/** True when month (1-12) of the given year is after the current month. */
export function isFutureYearMonth(month, year, now = new Date()) {
  const y = Number(year)
  const m = Number(month)
  if (!/^\d{4}$/.test(String(year ?? '').trim()) || !Number.isFinite(m) || m < 1 || m > 12) return false
  return y * 12 + m > currentYearMonthValue(now)
}

/**
 * Cross-field education date rules, keyed by field name (startMonth, startYear, graduationMonth,
 * graduationYear). Only complete 4-digit years are compared.
 * @param {object} edu
 * @param {Date} [now]
 * @param {{ dateOfBirth?: string|null }} [opts]
 */
export function educationDateErrors(edu, now = new Date(), opts = {}) {
  const errors = {}
  if (!edu) return errors
  const fullYear = (v) => /^\d{4}$/.test(String(v ?? '').trim())
  const nowYear = now.getFullYear()
  const nowKey = currentYearMonthValue(now)
  const dobYear = opts.dateOfBirth
    ? new Date(`${opts.dateOfBirth}T00:00:00`).getFullYear()
    : null
  const dobYearValid = Number.isFinite(dobYear) ? dobYear : null
  const minStartYear = dobYearValid == null ? null : dobYearValid + MIN_EDUCATION_START_AGE_YEARS

  if (fullYear(edu.startYear)) {
    const sy = Number(edu.startYear)
    if (sy > nowYear) {
      errors.startYear = `Start year cannot be later than ${nowYear}`
    } else if (minStartYear != null && sy < minStartYear) {
      errors.startYear =
        `Start year must be at least ${MIN_EDUCATION_START_AGE_YEARS} years after date of birth`
    } else if (edu.startMonth && yearMonthValue(edu.startMonth, sy) > nowKey) {
      errors.startMonth = 'Start month cannot be in the future'
    }
  }

  if (!edu.currentlyStudying && fullYear(edu.graduationYear)) {
    const gy = Number(edu.graduationYear)
    if (gy > nowYear) {
      errors.graduationYear = `Graduation year cannot be later than ${nowYear}`
    } else if (fullYear(edu.startYear) && gy < Number(edu.startYear)) {
      errors.graduationYear = 'Graduation year cannot be before start year'
    } else if (edu.graduationMonth && yearMonthValue(edu.graduationMonth, gy) > nowKey) {
      errors.graduationMonth = 'Graduation month cannot be in the future'
    } else if (fullYear(edu.startYear)) {
      const startKey = yearMonthValue(edu.startMonth || 1, edu.startYear)
      const endKey = yearMonthValue(edu.graduationMonth || 1, gy)
      const bothMonths = edu.startMonth && edu.graduationMonth
      if (bothMonths && endKey <= startKey) {
        errors.graduationMonth = 'Graduation date must be after start date'
      } else if (!bothMonths && gy <= Number(edu.startYear)) {
        errors.graduationYear = 'Graduation year must be after start year'
      }
    }
  }
  return errors
}

/**
 * @param {object} data
 */
export function mapIdentityResponseToForm(data) {
  if (!data) return { ...EMPTY_IDENTITY_FORM, currentResidence: { ...EMPTY_IDENTITY_FORM.currentResidence }, nationality: { ...EMPTY_IDENTITY_FORM.nationality, additionalNationalities: [], languages: [] }, immigration: { ...EMPTY_IDENTITY_FORM.immigration, preferredFutureCountries: [] }, relationship: { ...EMPTY_IDENTITY_FORM.relationship }, family: { ...EMPTY_IDENTITY_FORM.family, childAgeRanges: [] }, career: { ...EMPTY_IDENTITY_FORM.career }, financial: { ...EMPTY_IDENTITY_FORM.financial }, safety: { ...EMPTY_IDENTITY_FORM.safety }, civilJudgment: { ...EMPTY_IDENTITY_FORM.civilJudgment } }

  const cr = data.currentResidence || {}
  const primaryContact = contactPhoneParts(data.primaryPhone)
  const secondaryContact = contactPhoneParts(data.secondaryPhone)
  const homeContact = contactPhoneParts(data.homePhone)
  const nat = data.nationality || {}
  const imm = data.immigration || {}
  const rel = data.relationship || {}
  const fam = data.family || {}
  const car = data.career || {}
  const fin = data.financial || {}
  const saf = data.safety || {}
  const civ = data.civilJudgment || {}

  return {
    ...EMPTY_IDENTITY_FORM,
    namePrefix: strOrEmpty(data.namePrefix),
    firstName: strOrEmpty(data.firstName),
    middleName: strOrEmpty(data.middleName),
    lastName: strOrEmpty(data.lastName),
    nameSuffix: strOrEmpty(data.nameSuffix),
    preferredName: strOrEmpty(data.preferredName),
    dateOfBirth: strOrEmpty(data.dateOfBirth),
    ...(() => {
      const parts = splitPronounsForForm(data.pronouns)
      return { pronouns: parts.pronouns, _pronounsCustom: parts.custom }
    })(),
    gender: strOrEmpty(data.gender),
    genderShownToMatches: data.genderShownToMatches || 'MATCHES',
    primaryEmail: strOrEmpty(data.primaryEmail),
    emailVerified: !!data.emailVerified,
    secondaryEmail: strOrEmpty(data.secondaryEmail),
    primaryPhone: primaryContact.national,
    phoneVerified: !!data.phoneVerified,
    _primaryPhoneDialCode: primaryContact.dialCode,
    secondaryPhone: secondaryContact.national,
    _secondaryPhoneDialCode: secondaryContact.dialCode,
    homePhone: homeContact.national,
    _homePhoneDialCode: homeContact.dialCode,
    preferredContactMethod: strOrEmpty(data.preferredContactMethod),
    bestTimeToContact: strOrEmpty(data.bestTimeToContact),
    currentResidence: {
      line1: strOrEmpty(cr.line1),
      line2: strOrEmpty(cr.line2),
      unit: strOrEmpty(cr.unit),
      city: strOrEmpty(cr.city),
      stateRegion: strOrEmpty(cr.stateRegion),
      postalCode: strOrEmpty(cr.postalCode),
      countryCode: strOrEmpty(cr.countryCode),
      residenceType: strOrEmpty(cr.residenceType),
      moveInMonth: numOrEmpty(cr.moveInMonth),
      moveInYear: numOrEmpty(cr.moveInYear),
      willingToRelocate: strOrEmpty(cr.willingToRelocate),
      eventTravelRadiusMiles: numOrEmpty(cr.eventTravelRadiusMiles ?? cr.eventTravelRadiusKm),
      preferredFutureLocations: normalizePreferredFutureLocations(cr.preferredFutureLocations),
    },
    previousAddresses: Array.isArray(data.previousAddresses)
      ? data.previousAddresses.map((a) => ({
          id: a.id ?? null,
          line1: strOrEmpty(a.line1),
          line2: strOrEmpty(a.line2),
          unit: strOrEmpty(a.unit),
          city: strOrEmpty(a.city),
          stateRegion: strOrEmpty(a.stateRegion),
          countryCode: strOrEmpty(a.countryCode),
          postalCode: strOrEmpty(a.postalCode),
          residenceType: strOrEmpty(a.residenceType),
          fromMonth: numOrEmpty(a.fromMonth),
          fromYear: numOrEmpty(a.fromYear),
          toMonth: numOrEmpty(a.toMonth),
          toYear: numOrEmpty(a.toYear),
          reasonForMoving: strOrEmpty(a.reasonForMoving),
        }))
      : [],
    nationality: {
      countryOfBirth: strOrEmpty(nat.countryOfBirth),
      primaryNationality: strOrEmpty(nat.primaryNationality),
      countryOfCitizenship: strOrEmpty(nat.countryOfCitizenship),
      additionalNationalities: Array.isArray(nat.additionalNationalities)
        ? [...nat.additionalNationalities]
        : [],
      languages: Array.isArray(nat.languages)
        ? nat.languages.map((l) => ({
            languageCode: strOrEmpty(l.languageCode),
            proficiency: strOrEmpty(l.proficiency),
          }))
        : [],
    },
    immigration: {
      currentCountryOfResidence: strOrEmpty(imm.currentCountryOfResidence),
      residencyCategory: strOrEmpty(imm.residencyCategory),
      internationalRelocationPref: strOrEmpty(imm.internationalRelocationPref),
      futureSponsorshipRequired: strOrEmpty(imm.futureSponsorshipRequired),
      openToPartnerAbroad: strOrEmpty(imm.openToPartnerAbroad),
      preferredFutureCountries: Array.isArray(imm.preferredFutureCountries)
        ? [...imm.preferredFutureCountries]
        : [],
    },
    relationship: {
      maritalStatus: strOrEmpty(rel.maritalStatus),
      previousMarriagesCount: numOrEmpty(rel.previousMarriagesCount),
      divorcesCount: numOrEmpty(rel.divorcesCount),
      annulmentsCount: numOrEmpty(rel.annulmentsCount),
      currentlySeparated: boolOrFalse(rel.currentlySeparated),
      divorceFinalized: boolOrFalse(rel.divorceFinalized),
      mostRecentDivorceYear: numOrEmpty(rel.mostRecentDivorceYear),
      coParenting: strOrEmpty(rel.coParenting),
      unresolvedCommitments: strOrEmpty(rel.unresolvedCommitments),
      relationshipModelPref: strOrEmpty(rel.relationshipModelPref),
    },
    family: {
      hasChildren: strOrEmpty(fam.hasChildren),
      childrenCount: numOrEmpty(fam.childrenCount),
      childAgeRanges: Array.isArray(fam.childAgeRanges) ? [...fam.childAgeRanges] : [],
      childrenLiveWithUser: strOrEmpty(fam.childrenLiveWithUser),
      custodyArrangement: strOrEmpty(fam.custodyArrangement),
      futureChildrenPref: strOrEmpty(fam.futureChildrenPref),
      openToPartnerWithChildren: strOrEmpty(fam.openToPartnerWithChildren),
      preferredFutureChildrenCount: numOrEmpty(fam.preferredFutureChildrenCount),
      adoptionPref: strOrEmpty(fam.adoptionPref),
      fosterPref: strOrEmpty(fam.fosterPref),
      elderCare: strOrEmpty(fam.elderCare),
      otherDependents: strOrEmpty(fam.otherDependents),
      petsInfo: (() => {
        const raw = fam.petsInfo
        if (raw == null || raw === '') return ''
        const digits = String(raw).replace(/\D/g, '')
        if (!digits) return ''
        return String(Math.min(Number(digits), MAX_PETS_COUNT))
      })(),
    },
    educations: Array.isArray(data.educations)
      ? data.educations.map((e) => ({
          id: e.id ?? null,
          educationLevel: strOrEmpty(e.educationLevel),
          degree: strOrEmpty(e.degree),
          fieldOfStudy: strOrEmpty(e.fieldOfStudy),
          institution: strOrEmpty(e.institution),
          city: strOrEmpty(e.city),
          countryCode: strOrEmpty(e.countryCode),
          startMonth: numOrEmpty(e.startMonth),
          startYear: numOrEmpty(e.startYear),
          graduationMonth: numOrEmpty(e.graduationMonth),
          graduationYear: numOrEmpty(e.graduationYear),
          currentlyStudying: boolOrFalse(e.currentlyStudying),
          honors: strOrEmpty(e.honors),
          showInstitutionPublicly: boolOrFalse(e.showInstitutionPublicly),
          verificationDocumentId: e.verificationDocumentId ?? null,
        }))
      : [],
    career: {
      employmentStatus: strOrEmpty(car.employmentStatus),
      employmentType: strOrEmpty(car.employmentType),
      jobFunction: strOrEmpty(car.jobFunction),
      industry: strOrEmpty(car.industry),
      seniority: strOrEmpty(car.seniority),
      companySize: strOrEmpty(car.companySize),
      workArrangement: strOrEmpty(car.workArrangement),
      workSchedule: strOrEmpty(car.workSchedule),
      selfEmploymentCategory: strOrEmpty(car.selfEmploymentCategory),
      yearsInProfession: normalizeYearsInProfessionForForm(car.yearsInProfession),
      careerSatisfaction: strOrEmpty(car.careerSatisfaction),
      travelFrequency: strOrEmpty(car.travelFrequency),
      relocationPossibility: strOrEmpty(car.relocationPossibility),
      careerAmbitions: strOrEmpty(car.careerAmbitions),
      workLifeBalancePref: strOrEmpty(car.workLifeBalancePref),
      employerName: strOrEmpty(car.employerName),
      showEmployerPublicly: boolOrFalse(car.showEmployerPublicly),
    },
    financial: {
      incomeRange: strOrEmpty(fin.incomeRange),
      creditScoreRange: strOrEmpty(fin.creditScoreRange),
      savingsRange: strOrEmpty(fin.savingsRange),
      housingStatus: strOrEmpty(fin.housingStatus),
      generalDebtRange: strOrEmpty(fin.generalDebtRange),
      studentLoanRange: strOrEmpty(fin.studentLoanRange),
      financialGoals: strOrEmpty(fin.financialGoals),
      savingsHabits: strOrEmpty(fin.savingsHabits),
      spendingStyle: strOrEmpty(fin.spendingStyle),
      budgetConsciousness: strOrEmpty(fin.budgetConsciousness),
      jointFinancePref: strOrEmpty(fin.jointFinancePref),
      separateFinancePref: strOrEmpty(fin.separateFinancePref),
      householdContributionExpectation: strOrEmpty(fin.householdContributionExpectation),
      extendedFamilySupportPref: strOrEmpty(fin.extendedFamilySupportPref),
    },
    safety: {
      criminalConviction: strOrEmpty(saf.criminalConviction),
      pendingCriminalCases: strOrEmpty(saf.pendingCriminalCases),
      protectiveRestrainingOrder: strOrEmpty(saf.protectiveRestrainingOrder),
      dvStalkingSexualOffense: strOrEmpty(saf.dvStalkingSexualOffense),
      governmentOffenderRegistry: strOrEmpty(saf.governmentOffenderRegistry),
      jurisdiction: strOrEmpty(saf.jurisdiction),
      approxYear: numOrEmpty(saf.approxYear),
      caseResolved: boolOrFalse(saf.caseResolved),
      explanation: strOrEmpty(saf.explanation),
    },
    civilJudgment: {
      hasJudgment: strOrEmpty(civ.hasJudgment),
      categories: strOrEmpty(civ.categories),
      jurisdiction: strOrEmpty(civ.jurisdiction),
      approxYear: numOrEmpty(civ.approxYear),
      resolved: boolOrFalse(civ.resolved),
      explanation: strOrEmpty(civ.explanation),
    },
    incomeRangeSharePreference: data.incomeRangeSharePreference || 'PRIVATE',
    ssn: data.verificationSummary?.ssn || '',
    idDocumentType: data.verificationSummary?.idDocumentType || '',
    idDocumentNumber: data.verificationSummary?.idDocumentNumber || '',
    verificationSummary: data.verificationSummary || null,
    backgroundConsent: data.backgroundConsent || null,
    _countryPostalRegex: '',
  }
}

/**
 * @param {object} form
 * @param {'SAVE_LATER'|'CONTINUE'} action
 */
export function buildIdentityPayload(form, action) {
  const cr = form.currentResidence || {}
  const nat = form.nationality || {}
  const imm = form.immigration || {}
  const rel = form.relationship || {}
  const fam = form.family || {}
  const car = form.career || {}
  const fin = form.financial || {}
  const saf = form.safety || {}
  const civ = form.civilJudgment || {}

  return {
    action,
    namePrefix: toNullableString(form.namePrefix),
    firstName: toNullableString(form.firstName),
    middleName: toNullableString(form.middleName),
    lastName: toNullableString(form.lastName),
    nameSuffix: form.nameSuffix === 'None' ? null : toNullableString(form.nameSuffix),
    preferredName: toNullableString(form.preferredName),
    dateOfBirth: toNullableString(form.dateOfBirth),
    pronouns: resolvePronounsForPayload(form.pronouns, form._pronounsCustom),
    gender: toNullableString(form.gender),
    genderShownToMatches: form.genderShownToMatches || 'MATCHES',
    secondaryEmail: toNullableString(form.secondaryEmail),
    primaryPhone: contactPhoneForPayload(form.primaryPhone, form._primaryPhoneDialCode, { usOnly: true }),
    secondaryPhone: contactPhoneForPayload(form.secondaryPhone, form._secondaryPhoneDialCode, { usOnly: true }),
    homePhone: contactPhoneForPayload(form.homePhone, form._homePhoneDialCode),
    preferredContactMethod: toNullableString(form.preferredContactMethod),
    bestTimeToContact: toNullableString(form.bestTimeToContact),
    currentResidence: {
      line1: toNullableString(cr.line1),
      line2: toNullableString(cr.line2),
      unit: toNullableString(cr.unit),
      city: toNullableString(cr.city),
      stateRegion: toNullableString(cr.stateRegion),
      postalCode: toNullableString(cr.postalCode),
      countryCode: toNullableString(cr.countryCode),
      residenceType: toNullableString(cr.residenceType),
      moveInMonth: toNullableInt(cr.moveInMonth),
      moveInYear: toNullableInt(cr.moveInYear),
      willingToRelocate: toNullableString(cr.willingToRelocate),
      eventTravelRadiusMiles: toNullableInt(cr.eventTravelRadiusMiles),
      preferredFutureLocations: String(cr.willingToRelocate || '').toUpperCase() === 'NO'
        ? []
        : sanitizePreferredFutureLocationsForPayload(cr.preferredFutureLocations),
    },
    previousAddresses: (form.previousAddresses || []).map((a) => ({
      id: a.id ?? null,
      line1: toNullableString(a.line1),
      line2: toNullableString(a.line2),
      unit: toNullableString(a.unit),
      city: toNullableString(a.city),
      stateRegion: toNullableString(a.stateRegion),
      countryCode: toNullableString(a.countryCode),
      postalCode: toNullableString(a.postalCode),
      residenceType: toNullableString(a.residenceType),
      fromMonth: toNullableInt(a.fromMonth),
      fromYear: toNullableInt(a.fromYear),
      toMonth: toNullableInt(a.toMonth),
      toYear: toNullableInt(a.toYear),
      reasonForMoving: toNullableString(a.reasonForMoving),
    })),
    nationality: {
      countryOfBirth: toNullableString(nat.countryOfBirth),
      primaryNationality: toNullableString(nat.primaryNationality),
      countryOfCitizenship: toNullableString(nat.countryOfCitizenship),
      additionalNationalities: (nat.additionalNationalities || []).filter(Boolean),
      languages: (nat.languages || [])
        .filter((l) => trimValue(l.languageCode))
        .map((l) => ({
          languageCode: toNullableString(l.languageCode),
          proficiency: toNullableString(l.proficiency),
        })),
    },
    immigration: {
      currentCountryOfResidence: toNullableString(imm.currentCountryOfResidence),
      residencyCategory: toNullableString(imm.residencyCategory),
      internationalRelocationPref: toNullableString(imm.internationalRelocationPref),
      futureSponsorshipRequired: toNullableString(imm.futureSponsorshipRequired),
      openToPartnerAbroad: toNullableString(imm.openToPartnerAbroad),
      preferredFutureCountries: (imm.preferredFutureCountries || []).filter(Boolean),
    },
    relationship: {
      maritalStatus: toNullableString(rel.maritalStatus),
      previousMarriagesCount: toNullableInt(rel.previousMarriagesCount),
      divorcesCount: toNullableInt(rel.divorcesCount),
      annulmentsCount: toNullableInt(rel.annulmentsCount),
      currentlySeparated: !!rel.currentlySeparated,
      divorceFinalized: !!rel.divorceFinalized,
      mostRecentDivorceYear: toNullableInt(rel.mostRecentDivorceYear),
      coParenting: toNullableString(rel.coParenting),
      unresolvedCommitments: toNullableString(rel.unresolvedCommitments),
      relationshipModelPref: toNullableString(rel.relationshipModelPref),
    },
    family: {
      hasChildren: toNullableString(fam.hasChildren),
      childrenCount: toNullableInt(fam.childrenCount),
      childAgeRanges: (fam.childAgeRanges || []).filter(Boolean),
      childrenLiveWithUser: toNullableString(fam.childrenLiveWithUser),
      custodyArrangement: toNullableString(fam.custodyArrangement),
      futureChildrenPref: toNullableString(fam.futureChildrenPref),
      openToPartnerWithChildren: toNullableString(fam.openToPartnerWithChildren),
      preferredFutureChildrenCount: toNullableInt(fam.preferredFutureChildrenCount),
      adoptionPref: toNullableString(fam.adoptionPref),
      fosterPref: toNullableString(fam.fosterPref),
      elderCare: toNullableString(fam.elderCare),
      otherDependents: toNullableString(fam.otherDependents),
      petsInfo: toNullableString(fam.petsInfo),
    },
    educations: (form.educations || []).map((e) => ({
      id: e.id ?? null,
      educationLevel: toNullableString(e.educationLevel),
      degree: toNullableString(e.degree),
      fieldOfStudy: toNullableString(e.fieldOfStudy),
      institution: toNullableString(e.institution),
      city: toNullableString(e.city),
      countryCode: toNullableString(e.countryCode),
      startMonth: toNullableInt(e.startMonth),
      startYear: toNullableInt(e.startYear),
      graduationMonth: e.currentlyStudying ? null : toNullableInt(e.graduationMonth),
      graduationYear: e.currentlyStudying ? null : toNullableInt(e.graduationYear),
      currentlyStudying: !!e.currentlyStudying,
      honors: toNullableString(e.honors),
      showInstitutionPublicly: !!e.showInstitutionPublicly,
      verificationDocumentId: e.verificationDocumentId ?? null,
    })),
    career: {
      employmentStatus: toNullableString(car.employmentStatus),
      employmentType: toNullableString(car.employmentType),
      jobFunction: toNullableString(car.jobFunction),
      industry: toNullableString(car.industry),
      seniority: toNullableString(car.seniority),
      companySize: toNullableString(car.companySize),
      workArrangement: toNullableString(car.workArrangement),
      workSchedule: toNullableString(car.workSchedule),
      selfEmploymentCategory: toNullableString(car.selfEmploymentCategory),
      yearsInProfession: toNullableInt(car.yearsInProfession),
      careerSatisfaction: toNullableString(car.careerSatisfaction),
      travelFrequency: toNullableString(car.travelFrequency),
      relocationPossibility: toNullableString(car.relocationPossibility),
      careerAmbitions: toNullableString(car.careerAmbitions),
      workLifeBalancePref: toNullableString(car.workLifeBalancePref),
      employerName: toNullableString(car.employerName),
      showEmployerPublicly: !!car.showEmployerPublicly,
    },
    financial: {
      incomeRange: toNullableString(fin.incomeRange),
      creditScoreRange: toNullableString(fin.creditScoreRange),
      savingsRange: toNullableString(fin.savingsRange),
      housingStatus: toNullableString(fin.housingStatus),
      generalDebtRange: toNullableString(fin.generalDebtRange),
      studentLoanRange: toNullableString(fin.studentLoanRange),
      financialGoals: toNullableString(fin.financialGoals),
      savingsHabits: toNullableString(fin.savingsHabits),
      spendingStyle: toNullableString(fin.spendingStyle),
      budgetConsciousness: toNullableString(fin.budgetConsciousness),
      jointFinancePref: toNullableString(fin.jointFinancePref),
      separateFinancePref: toNullableString(fin.separateFinancePref),
      householdContributionExpectation: toNullableString(fin.householdContributionExpectation),
      extendedFamilySupportPref: toNullableString(fin.extendedFamilySupportPref),
    },
    safety: {
      criminalConviction: toNullableString(saf.criminalConviction),
      pendingCriminalCases: toNullableString(saf.pendingCriminalCases),
      protectiveRestrainingOrder: toNullableString(saf.protectiveRestrainingOrder),
      dvStalkingSexualOffense: toNullableString(saf.dvStalkingSexualOffense),
      governmentOffenderRegistry: toNullableString(saf.governmentOffenderRegistry),
      jurisdiction: toNullableString(saf.jurisdiction),
      approxYear: toNullableInt(saf.approxYear),
      caseResolved: toNullableBool(saf.caseResolved),
      explanation: toNullableString(saf.explanation),
    },
    civilJudgment: {
      hasJudgment: toNullableString(civ.hasJudgment),
      categories: toNullableString(civ.categories),
      jurisdiction: toNullableString(civ.jurisdiction),
      approxYear: toNullableInt(civ.approxYear),
      resolved: toNullableBool(civ.resolved),
      explanation: toNullableString(civ.explanation),
    },
    incomeRangeSharePreference: toNullableString(form.incomeRangeSharePreference) || 'PRIVATE',
    ssn: (() => {
      const raw = trimValue(form.ssn)
      if (!raw || raw.includes('*')) return null
      return formatSsnInput(raw)
    })(),
    idDocumentType: toNullableString(form.idDocumentType),
    idDocumentNumber: toNullableString(form.idDocumentNumber),
  }
}

/**
 * @param {object} form
 * @param {'SAVE_LATER'|'CONTINUE'} action
 * @param {object} [refData]
 * @returns {Record<string, string>}
 */
export function validateIdentityForm(form, action, refData) {
  const strict = action === 'CONTINUE'
  const errors = {}

  const firstErr = validateName(form.firstName, { required: strict, field: 'First name' })
  if (firstErr) errors.firstName = firstErr

  const lastErr = validateName(form.lastName, { required: strict, field: 'Last name' })
  if (lastErr) errors.lastName = lastErr

  const middleErr = validateName(form.middleName, { field: 'Middle name' })
  if (middleErr) errors.middleName = middleErr

  const prefErr = validateName(form.preferredName, { field: 'Preferred name' })
  if (prefErr) errors.preferredName = prefErr

  const dobErr = validateDob(form.dateOfBirth, { required: strict })
  if (dobErr) errors.dateOfBirth = dobErr

  const secEmailErr = validateEmail(form.secondaryEmail)
  if (secEmailErr) errors.secondaryEmail = secEmailErr

  if (isPronounSelfDescribe(form.pronouns)) {
    const customPronounErr = validateCustomPronoun(form._pronounsCustom, { required: true })
    if (customPronounErr) errors._pronounsCustom = customPronounErr
  }

  // An already-established primary number is locked (read-only here), so legacy non-US values stay untouched.
  const p1 = form._primaryPhoneLocked
    ? validatePhoneOptional(form.primaryPhone)
    : validateUsPhoneOptional(form.primaryPhone, form._primaryPhoneDialCode)
  if (p1) errors.primaryPhone = p1
  const p2 = validateUsPhoneOptional(form.secondaryPhone, form._secondaryPhoneDialCode)
  if (p2) errors.secondaryPhone = p2
  const p3 = validatePhoneOptional(form.homePhone)
  if (p3) errors.homePhone = p3

  // Phase 1: background screening is not offered — do not require or surface consent on save.
  // Phase 2 will re-enable backgroundConsent validation when screening ships.

  const ssnErr = validateSsn(form.ssn)
  if (ssnErr) errors.ssn = ssnErr

  const cr = form.currentResidence || {}
  if (strict) {
    if (!trimValue(cr.line1)) errors['currentResidence.line1'] = 'Address line 1 is required'
    if (!trimValue(cr.city)) errors['currentResidence.city'] = 'City is required'
    if (!trimValue(cr.stateRegion)) errors['currentResidence.stateRegion'] = 'State / region is required'
    if (!trimValue(cr.postalCode)) errors['currentResidence.postalCode'] = 'Zip code is required'
    if (!trimValue(cr.countryCode)) errors['currentResidence.countryCode'] = 'Country is required'

    if (!trimValue(form.relationship?.maritalStatus)) {
      errors['relationship.maritalStatus'] = 'Marital status is required'
    }
  }

  if (trimValue(cr.postalCode) || trimValue(cr.countryCode)) {
    validatePostal(cr.postalCode, cr.countryCode, form, refData, 'currentResidence.postalCode', errors)
  }

  const travelRadius = toNullableInt(cr.eventTravelRadiusMiles)
  if (travelRadius != null && (travelRadius < 0 || travelRadius > MAX_EVENT_TRAVEL_RADIUS_MILES)) {
    errors['currentResidence.eventTravelRadiusMiles'] =
      `Event travel radius must be between 0 and ${MAX_EVENT_TRAVEL_RADIUS_MILES} miles`
  }

  const hasChildren = String(form.family?.hasChildren || '').trim().toUpperCase()
  const coParenting = String(form.relationship?.coParenting || '').trim().toUpperCase()
  const childrenCount = toNullableInt(form.family?.childrenCount)

  if (coParenting === 'YES') {
    if (hasChildren !== 'YES') {
      errors['family.hasChildren'] = CO_PARENTING_HAS_CHILDREN_ERROR
      errors['relationship.coParenting'] = CO_PARENTING_FIELD_ERROR
    }
    if (childrenCount == null || childrenCount < 1) {
      errors['family.childrenCount'] = 'Number of children must be at least 1 when co-parenting'
    }
  }

  if (hasChildren === 'YES') {
    if (childrenCount == null) {
      errors['family.childrenCount'] = 'Enter number of children when Has children is Yes'
    } else if (childrenCount < 1) {
      errors['family.childrenCount'] = 'Number of children must be at least 1 when Has children is Yes'
    }
  }

  if (childrenCount != null && (childrenCount < 0 || childrenCount > MAX_CHILDREN_COUNT)) {
    errors['family.childrenCount'] =
      `Number of children (own and adopted combined) cannot exceed ${MAX_CHILDREN_COUNT}`
  }

  const petsCount = toNullableInt(form.family?.petsInfo)
  if (petsCount != null && (petsCount < 0 || petsCount > MAX_PETS_COUNT)) {
    errors['family.petsInfo'] = `Number of pets cannot exceed ${MAX_PETS_COUNT}`
  }

  const currentFp = addressHasIdentity(cr) ? addressFingerprint(cr) : null
  const seenPreviousFp = new Set()
  ;(form.previousAddresses || []).forEach((addr, i) => {
    const from = yearMonthValue(addr.fromMonth, addr.fromYear)
    const to = yearMonthValue(addr.toMonth, addr.toYear)
    if (from != null && to != null && to < from) {
      errors[`previousAddresses.${i}`] = 'To date cannot precede from date'
    }
    if (trimValue(addr.postalCode) && trimValue(addr.countryCode)) {
      validatePostal(
        addr.postalCode,
        addr.countryCode,
        form,
        refData,
        `previousAddresses.${i}.postalCode`,
        errors,
      )
    }
    if (addressHasIdentity(addr)) {
      const fp = addressFingerprint(addr)
      if (currentFp && fp === currentFp) {
        errors[`previousAddresses.${i}`] =
          'Previous address cannot be the same as your current residence'
      } else if (seenPreviousFp.has(fp)) {
        errors[`previousAddresses.${i}`] = 'Duplicate previous addresses are not allowed'
      } else {
        seenPreviousFp.add(fp)
      }
    }
  })
  if ((form.previousAddresses || []).length > MAX_PREVIOUS_ADDRESSES) {
    errors.previousAddresses = `A maximum of ${MAX_PREVIOUS_ADDRESSES} previous addresses is allowed`
  }

  const languageRows = form.nationality?.languages || []
  if (languageRows.length > MAX_LANGUAGES) {
    errors['nationality.languages'] = MAX_LANGUAGES_ERROR
  }
  const seenLanguageCodes = new Set()
  languageRows.forEach((row, i) => {
    const code = String(row?.languageCode || '').trim().toLowerCase()
    if (!code) return
    if (seenLanguageCodes.has(code)) {
      errors[`nationality.languages.${i}.languageCode`] = DUPLICATE_LANGUAGE_ERROR
    } else {
      seenLanguageCodes.add(code)
    }
  })

  const educationRows = form.educations || []
  if (educationRows.length > MAX_EDUCATIONS) {
    errors.educations = `A maximum of ${MAX_EDUCATIONS} education entries is allowed`
  }
  const seenEducationFp = new Set()
  educationRows.forEach((edu, i) => {
    const currentYear = new Date().getFullYear()
    const dobYear = form.dateOfBirth
      ? new Date(`${form.dateOfBirth}T00:00:00`).getFullYear()
      : null
    const dobYearValid = Number.isFinite(dobYear) ? dobYear : null

    if (trimValue(edu.institution) || trimValue(edu.degree) || trimValue(edu.fieldOfStudy)) {
      const fp = educationFingerprint(edu)
      if (seenEducationFp.has(fp)) {
        errors[`educations.${i}`] = 'Identical education entries are not allowed'
      } else {
        seenEducationFp.add(fp)
      }
    }

    const validateEduText = (field, value, label) => {
      const v = trimValue(value)
      if (!v) return
      if (!/^[\p{L}][\p{L} ]*$/u.test(v)) {
        errors[`educations.${i}.${field}`] = `${label} may contain letters and spaces only`
      }
    }
    validateEduText('degree', edu.degree, 'Degree')
    validateEduText('fieldOfStudy', edu.fieldOfStudy, 'Field of study')
    validateEduText('institution', edu.institution, 'Institution')
    validateEduText('city', edu.city, 'City')
    validateEduText('honors', edu.honors, 'Honors')

    const validateEduYear = (field, year, label) => {
      if (year === '' || year == null) return null
      const y = toNullableInt(year)
      if (y == null || !/^\d{4}$/.test(String(year).trim())) {
        errors[`educations.${i}.${field}`] = `${label} must be a 4-digit year`
        return null
      }
      if (y < EDUCATION_MIN_YEAR || y > currentYear) {
        errors[`educations.${i}.${field}`] = `${label} must be between ${EDUCATION_MIN_YEAR} and ${currentYear}`
        return null
      }
      if (field === 'startYear' && dobYearValid != null && y < dobYearValid + MIN_EDUCATION_START_AGE_YEARS) {
        errors[`educations.${i}.${field}`] =
          `Start year must be at least ${MIN_EDUCATION_START_AGE_YEARS} years after date of birth`
        return null
      }
      if (field !== 'startYear' && dobYearValid != null && y < dobYearValid) {
        errors[`educations.${i}.${field}`] = `${label} cannot be earlier than date of birth`
        return null
      }
      return y
    }

    const start = validateEduYear('startYear', edu.startYear, 'Start year')
    const currentlyStudying = !!edu.currentlyStudying
    const grad = currentlyStudying
      ? null
      : validateEduYear('graduationYear', edu.graduationYear, 'Graduation year')

    const startMonth = toNullableInt(edu.startMonth)
    const gradMonth = currentlyStudying ? null : toNullableInt(edu.graduationMonth)
    if (startMonth != null && (startMonth < 1 || startMonth > 12)) {
      errors[`educations.${i}.startMonth`] = 'Start month must be between 1 and 12'
    }
    if (!currentlyStudying && gradMonth != null && (gradMonth < 1 || gradMonth > 12)) {
      errors[`educations.${i}.graduationMonth`] = 'Graduation month must be between 1 and 12'
    }

    if (start != null || grad != null) {
      Object.entries(educationDateErrors(edu, new Date(), { dateOfBirth: form.dateOfBirth })).forEach(([field, message]) => {
        const key = `educations.${i}.${field}`
        if (!errors[key]) errors[key] = message
      })
    }
  })

  const career = form.career || {}
  const careerAlnumErr = (field, label) => {
    const err = validateCareerAlphanumeric(career[field], label)
    if (err) errors[`career.${field}`] = err
  }
  careerAlnumErr('jobFunction', 'Job function')
  careerAlnumErr('industry', 'Industry')
  const employerErr = validateEmployerName(career.employerName)
  if (employerErr) errors['career.employerName'] = employerErr
  careerAlnumErr('careerAmbitions', 'Career ambitions')
  const empTypeErr = validateEmploymentType(career.employmentType)
  if (empTypeErr) errors['career.employmentType'] = empTypeErr
  if (trimValue(career.yearsInProfession)) {
    if (!/^\d+$/.test(String(career.yearsInProfession).trim())) {
      errors['career.yearsInProfession'] = 'Years in profession must be numbers only'
    } else {
      const years = Number(career.yearsInProfession)
      if (years < 0 || years > YEARS_IN_PROFESSION_PLUS) {
        errors['career.yearsInProfession'] =
          `Years in profession must be between 0 and ${YEARS_IN_PROFESSION_MAX}, or choose 15+`
      }
    }
  }

  const civilApproxErr = validateApproxYear(form.civilJudgment?.approxYear, {
    dateOfBirth: form.dateOfBirth,
  })
  if (civilApproxErr) errors['civilJudgment.approxYear'] = civilApproxErr
  const safetyApproxErr = validateApproxYear(form.safety?.approxYear, {
    dateOfBirth: form.dateOfBirth,
  })
  if (safetyApproxErr) errors['safety.approxYear'] = safetyApproxErr

  const civil = form.civilJudgment || {}
  if (trimValue(civil.categories).length > CIVIL_CATEGORIES_MAX_LEN) {
    errors['civilJudgment.categories'] =
      `Categories must be at most ${CIVIL_CATEGORIES_MAX_LEN} characters`
  }
  if (trimValue(civil.jurisdiction).length > CIVIL_JURISDICTION_MAX_LEN) {
    errors['civilJudgment.jurisdiction'] =
      `Jurisdiction must be at most ${CIVIL_JURISDICTION_MAX_LEN} characters`
  }
  if (trimValue(civil.explanation).length > CIVIL_EXPLANATION_MAX_LEN) {
    errors['civilJudgment.explanation'] =
      `Explanation must be at most ${CIVIL_EXPLANATION_MAX_LEN} characters`
  }

  const idDocErr = validateIdDocumentNumber(form.idDocumentType, form.idDocumentNumber)
  if (idDocErr) errors.idDocumentNumber = idDocErr

  const primary = trimValue(form.nationality?.primaryNationality).toUpperCase()
  const additional = (form.nationality?.additionalNationalities || [])
    .map((c) => trimValue(c).toUpperCase())
    .filter(Boolean)
  if (primary && additional.includes(primary)) {
    errors['nationality.additionalNationalities'] = 'Additional nationalities cannot duplicate primary'
  }
  Object.assign(errors, nationalityImmigrationChecks(form, refData?.countries || []).errors)
  const seen = new Set()
  for (const code of additional) {
    if (seen.has(code)) {
      errors['nationality.additionalNationalities'] = 'Duplicate nationality codes are not allowed'
      break
    }
    seen.add(code)
  }

  const relocatePref = String(cr.willingToRelocate || '').toUpperCase()
  const preferredLocations = relocatePref === 'NO'
    ? []
    : normalizePreferredFutureLocations(cr.preferredFutureLocations)
  if (preferredLocations.length > MAX_PREFERRED_FUTURE_STATES) {
    errors['currentResidence.preferredFutureLocations'] =
      `A maximum of ${MAX_PREFERRED_FUTURE_STATES} states is allowed`
  }
  const totalPreferredCities = countPreferredFutureCities(preferredLocations)
  if (totalPreferredCities > MAX_PREFERRED_FUTURE_CITIES) {
    errors['currentResidence.preferredFutureLocations'] =
      `A maximum of ${MAX_PREFERRED_FUTURE_CITIES} cities is allowed across all states`
  }
  const seenStates = new Set()
  preferredLocations.forEach((group, groupIdx) => {
    const state = trimValue(group.state)
    const cities = group.cities || []
    if (!state && cities.length) {
      errors['currentResidence.preferredFutureLocations'] = 'Each city must be paired with a US state'
      return
    }
    if (!state) return
    if (!PREFERRED_LOCATION_TEXT_RE.test(state)) {
      errors['currentResidence.preferredFutureLocations'] = 'State may contain letters and spaces only'
      return
    }
    const stateKey = state.toLowerCase()
    if (seenStates.has(stateKey)) {
      errors['currentResidence.preferredFutureLocations'] = 'Duplicate states are not allowed'
      return
    }
    seenStates.add(stateKey)
    if (!cities.length) {
      errors['currentResidence.preferredFutureLocations'] = 'Add at least one city for each selected state'
      return
    }
    const seenCities = new Set()
    cities.forEach((city, cityIdx) => {
      const trimmed = trimValue(city)
      if (!trimmed) return
      if (!PREFERRED_LOCATION_TEXT_RE.test(trimmed)) {
        errors[`currentResidence.preferredFutureLocations.${groupIdx}.${cityIdx}`] =
          'City may contain letters and spaces only'
        return
      }
      const cityKey = trimmed.toLowerCase()
      if (seenCities.has(cityKey)) {
        errors['currentResidence.preferredFutureLocations'] = 'Duplicate cities are not allowed within the same state'
        return
      }
      seenCities.add(cityKey)
    })
  })

  return errors
}
