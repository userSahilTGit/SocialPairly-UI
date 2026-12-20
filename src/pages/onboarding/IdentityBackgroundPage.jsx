import { useDeferredValue, useEffect, useMemo, useRef, useState, startTransition } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  BadgeCheck, Briefcase, Calendar, Check, Eye, Globe2, Info,
  MapPin, PhoneCall, ShieldAlert, ShieldCheck, Sparkles, UserCheck, Users,
  Home, Landmark, HeartHandshake, Wallet, Scale, Baby, Lock, AlertTriangle,
} from 'lucide-react'
import api from '../../api/axios'
import { useAuth, IDENTITY_CONTINUE_LATER_KEY } from '../../context/AuthContext'
import { readCompletionPercentage } from '../../utils/profileCompletion'
import { hasUsablePhoneNumber } from '../../utils/verification'
import OnboardingShell from '../../components/onboarding/OnboardingShell'
import AccordionSection from '../../components/onboarding/AccordionSection'
import PreferredFutureLocations from '../../components/onboarding/PreferredFutureLocations'
import { RequiredLabel } from '../../components/RequiredMarker'
import {
  BEST_TIMES,
  CONTACT_METHODS,
  EMPTY_EDUCATION,
  EMPTY_IDENTITY_FORM,
  EMPTY_LANGUAGE,
  EMPTY_PREVIOUS_ADDRESS,
  MAX_PREVIOUS_ADDRESSES,
  MAX_EDUCATIONS,
  MAX_EVENT_TRAVEL_RADIUS_MILES,
  MAX_CHILDREN_COUNT,
  MAX_PETS_COUNT,
  MAX_LANGUAGES,
  YEARS_IN_PROFESSION_MAX,
  YEARS_IN_PROFESSION_PLUS,
  isYearsInProfessionPlus,
  dobInputBounds,
  DUPLICATE_LANGUAGE_ERROR,
  formatChildAgeRangeLabel,
  GENDER_OPTIONS,
  GENDER_VISIBILITY,
  NAME_PREFIXES,
  NAME_SUFFIXES,
  PRONOUN_OPTIONS,
  PRONOUN_SELF_DESCRIBE,
  PRONOUN_CUSTOM_MAX,
  isPronounSelfDescribe,
  buildIdentityPayload,
  parseContactPhoneInput,
  calcAge,
  formatEducationCity,
  formatEducationText,
  formatEducationYear,
  formatLettersSpacesText,
  formatNationalityListText,
  formatStateOrDlNumber,
  formatEmployerName,
  formatEmploymentTypeText,
  formatUnsignedDigits,
  blockInvalidNumberKeys,
  validateApproxYear,
  formatSsnInput,
  humanizeEnum,
  mapIdentityResponseToForm,
  residenceDurationLabel,
  validateIdentityForm,
  CO_PARENTING_HAS_CHILDREN_ERROR,
  CO_PARENTING_FIELD_ERROR,
  formatZipInput,
  postalPlaceholder,
  postalMaxLength,
  US_ZIP_REGEX,
  resolveAdditionalNationalities,
  formatAdditionalNationalitiesText,
  currentCalendarYear,
  educationDateErrors,
  isFutureYearMonth,
  nationalityImmigrationChecks,
  unrecognizedNationalityTokens,
  minApproxYearBound,
  CIVIL_CATEGORIES_MAX_LEN,
  CIVIL_JURISDICTION_MAX_LEN,
  CIVIL_EXPLANATION_MAX_LEN,
  PROFICIENCY_LEVELS,
} from '../../utils/identityValidation'
import {
  identityRequestConfig,
  isTimeoutError,
  markIdentityEnd,
  markIdentityStart,
  readServerDuration,
} from '../../utils/identityPerf'
import {
  sectionsForErrors,
  preferredFocusField,
  findFieldForErrorKey,
} from '../../utils/identityErrorFocus'

const MONTHS = [
  { value: '', label: 'Month' },
  ...Array.from({ length: 12 }, (_, i) => ({
    value: String(i + 1),
    label: new Date(2000, i, 1).toLocaleString('en', { month: 'long' }),
  })),
]

const LEGAL_NAME_FIELDS = ['firstName', 'middleName', 'lastName']

const NAT_IMM_CHECK_KEYS = [
  'nationality.countryOfCitizenship',
  'immigration.currentCountryOfResidence',
  'immigration.residencyCategory',
  'immigration.futureSponsorshipRequired',
]

function unknownNationalitiesMessage(tokens) {
  const list = tokens.slice(0, 3).map((t) => `"${t.length > 24 ? `${t.slice(0, 24)}…` : t}"`).join(', ')
  const more = tokens.length > 3 ? ` and ${tokens.length - 3} more` : ''
  return `Not recognized as a country: ${list}${more}. Use country names such as Canada or Germany (not "Canadian").`
}

const EDUCATION_DATE_FIELDS = ['startMonth', 'startYear', 'graduationMonth', 'graduationYear']
/** Messages produced by educationDateErrors (not the per-field 1970–current range checks). */
const EDUCATION_DATE_RULE_PATTERN =
  /cannot be (later than|before|in the future)|must be (after|at least)/

function enumOptions(list) {
  return (list || []).map((value) => ({ value, label: humanizeEnum(value) }))
}

export default function IdentityBackgroundPage() {
  const navigate = useNavigate()
  const { refreshUser, user } = useAuth()
  const [form, setForm] = useState(() => ({
    ...EMPTY_IDENTITY_FORM,
    currentResidence: { ...EMPTY_IDENTITY_FORM.currentResidence },
    nationality: {
      ...EMPTY_IDENTITY_FORM.nationality,
      additionalNationalities: [],
      languages: [],
    },
    immigration: {
      ...EMPTY_IDENTITY_FORM.immigration,
      preferredFutureCountries: [],
    },
    relationship: { ...EMPTY_IDENTITY_FORM.relationship },
    family: { ...EMPTY_IDENTITY_FORM.family, childAgeRanges: [] },
    career: { ...EMPTY_IDENTITY_FORM.career },
    financial: { ...EMPTY_IDENTITY_FORM.financial },
    safety: { ...EMPTY_IDENTITY_FORM.safety },
    civilJudgment: { ...EMPTY_IDENTITY_FORM.civilJudgment },
  }))
  const [refData, setRefData] = useState(null)
  const ALL_SECTIONS = [
    'legal', 'preferred', 'dob', 'gender', 'contact', 'address', 'previousAddresses',
    'nationality', 'immigration', 'relationship', 'family', 'education', 'career',
    'financial', 'safety', 'civil', 'verification',
  ]
  const [openSections, setOpenSections] = useState(() => new Set(['legal']))
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [nameLock, setNameLock] = useState({ used: false, changedAt: null, original: null })
  const [primaryPhoneLocked, setPrimaryPhoneLocked] = useState(false)
  const [pendingNameChangeAction, setPendingNameChangeAction] = useState(null)
  const [editMode, setEditMode] = useState(!!user?.identityPage1Complete)
  const [verifyBusy, setVerifyBusy] = useState(false)
  const [uploadFeedback, setUploadFeedback] = useState({})
  const [completionPct, setCompletionPct] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')
  const deferredSearchQuery = useDeferredValue(searchQuery)
  const [showPreview, setShowPreview] = useState(false)
  const [additionalNationalitiesText, setAdditionalNationalitiesText] = useState('')
  const formErrorRef = useRef(null)
  /** Error key to focus after accordion sections that contain it have mounted. */
  const pendingFocusKeyRef = useRef(null)
  const workspaceTopRef = useRef(null)
  const formRef = useRef(form)
  formRef.current = form

  const age = useMemo(() => calcAge(form.dateOfBirth), [form.dateOfBirth])
  const dobBounds = useMemo(() => dobInputBounds(), [])
  const durationLabel = useMemo(
    () => residenceDurationLabel(form.currentResidence.moveInMonth, form.currentResidence.moveInYear),
    [form.currentResidence.moveInMonth, form.currentResidence.moveInYear],
  )

  const countries = refData?.countries || []
  const natImmChecks = nationalityImmigrationChecks(form, countries)
  const showRelationshipCounts = ['DIVORCED', 'SEPARATED', 'WIDOWED'].includes(
    form.relationship.maritalStatus,
  )
  const showSafetyDetails = [
    form.safety.criminalConviction,
    form.safety.pendingCriminalCases,
    form.safety.protectiveRestrainingOrder,
    form.safety.dvStalkingSexualOffense,
    form.safety.governmentOffenderRegistry,
  ].some((v) => v === 'YES' || v === 'PREFER_PRIVATE_DISCUSSION')
  const showCivilDetails = form.civilJudgment.hasJudgment === 'YES'
    || form.civilJudgment.hasJudgment === 'PREFER_PRIVATE_DISCUSSION'
  const showFamilyChildren =
    form.family.hasChildren === 'YES' || form.relationship.coParenting === 'YES'

  const load = async () => {
    setLoading(true)
    setLoadError('')
    const started = markIdentityStart('pageLoad')
    try {
      const cfg = identityRequestConfig()
      const [identityRes, refRes, completionRes] = await Promise.all([
        api.get('/onboarding/identity', cfg),
        api.get('/onboarding/identity/reference-data', cfg),
        api.get('/profile/completion', cfg).catch(() => ({ data: null })),
      ])
      const data = identityRes.data
      const mapped = mapIdentityResponseToForm(data)
      const country = (refRes.data?.countries || []).find(
        (c) => c.code === mapped.currentResidence.countryCode,
      )
      if (country?.postalRegex) mapped._countryPostalRegex = country.postalRegex
      if (mapped?.currentResidence) {
        mapped.currentResidence.postalCode = formatZipInput(
          mapped.currentResidence.postalCode,
          mapped.currentResidence.countryCode,
        )
      }
      if (Array.isArray(mapped?.previousAddresses)) {
        mapped.previousAddresses = mapped.previousAddresses.map((row) => ({
          ...row,
          postalCode: formatZipInput(row.postalCode, row.countryCode),
        }))
      }
      setRefData(refRes.data || {})
      setEditMode(!!data.identityPage1Complete)
      setForm(mapped)
      setPrimaryPhoneLocked(hasUsablePhoneNumber({ phoneNumber: data.primaryPhone }))
      setNameLock({
        used: !!data.legalNameChangeUsed,
        changedAt: data.legalNameChangedAt || null,
        original: {
          firstName: mapped.firstName,
          middleName: mapped.middleName,
          lastName: mapped.lastName,
        },
      })
      setAdditionalNationalitiesText(
        formatAdditionalNationalitiesText(
          mapped.nationality?.additionalNationalities,
          refRes.data?.countries || [],
        ),
      )
      setCompletionPct(readCompletionPercentage(completionRes))
      markIdentityEnd('pageLoad', started, {
        serverIdentityMs: readServerDuration(identityRes),
        serverReferenceMs: readServerDuration(refRes),
      })
    } catch (err) {
      markIdentityEnd('pageLoad', started, { error: true })
      if (isTimeoutError(err)) {
        setLoadError('Identity & Background is taking too long to load. Check your connection and try again.')
      } else {
        setLoadError(err.response?.data?.message || 'Could not load Identity & Background. Please try again.')
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const onChange = (e) => {
    const { name, value, type, checked } = e.target
    setForm((prev) => {
      if (name === 'pronouns') {
        return {
          ...prev,
          pronouns: value,
          // Leaving Self-describe clears the free-text box so a preset is not mixed with stale custom text.
          _pronounsCustom: isPronounSelfDescribe(value) ? prev._pronounsCustom : '',
        }
      }
      return { ...prev, [name]: type === 'checkbox' ? checked : value }
    })
  }

  const patchSection = (section, patch) => {
    setForm((prev) => ({
      ...prev,
      [section]: { ...prev[section], ...patch },
    }))
  }

  const setFieldError = (name, message) => {
    setFieldErrors((prev) => {
      if (!message) {
        if (!prev[name]) return prev
        const next = { ...prev }
        delete next[name]
        return next
      }
      if (prev[name] === message) return prev
      return { ...prev, [name]: message }
    })
  }

  const onSectionChange = (section) => (e) => {
    const { name, value, type, checked } = e.target
    const next = type === 'checkbox' ? checked : value
    if (section === 'relationship' && name === 'coParenting' && String(next).toUpperCase() === 'YES') {
      setForm((prev) => ({
        ...prev,
        relationship: { ...prev.relationship, coParenting: next },
        family: {
          ...prev.family,
          hasChildren: 'YES',
          childrenCount:
            prev.family.childrenCount === '' || prev.family.childrenCount == null
              ? '1'
              : prev.family.childrenCount,
        },
      }))
      setFieldError('family.hasChildren', null)
      setFieldError('relationship.coParenting', null)
      setFieldError('family.childrenCount', null)
      // Keep Family open so the auto-synced Has children value is visible (avoids “cached” confusion).
      setOpenSections((prev) => new Set([...prev, 'relationship', 'family']))
      return
    }
    // Prefer the value being typed; otherwise read the latest form snapshot (avoids stale closures).
    const latest = formRef.current
    const coParentingNow = section === 'relationship' && name === 'coParenting'
      ? next
      : latest.relationship?.coParenting
    const hasChildrenNow = section === 'family' && name === 'hasChildren'
      ? next
      : latest.family?.hasChildren
    if (section === 'currentResidence' && name === 'willingToRelocate' && String(next).toUpperCase() === 'NO') {
      setForm((prev) => ({
        ...prev,
        currentResidence: {
          ...prev.currentResidence,
          willingToRelocate: next,
          preferredFutureLocations: [],
        },
      }))
      setFieldError('currentResidence.preferredFutureLocations', null)
      setFieldError('currentResidence.willingToRelocate', null)
      return
    }
    patchSection(section, { [name]: next })
    if (section === 'nationality' || section === 'immigration') {
      NAT_IMM_CHECK_KEYS.forEach((key) => setFieldError(key, null))
    }
    // Live co-parenting ↔ Has children consistency so Save is not the first time the conflict appears.
    if (section === 'family' && name === 'hasChildren') {
      const coYes = String(coParentingNow || '').toUpperCase() === 'YES'
      const hasYes = String(next || '').toUpperCase() === 'YES'
      if (coYes && !hasYes) {
        setFieldError('family.hasChildren', CO_PARENTING_HAS_CHILDREN_ERROR)
        setFieldError('relationship.coParenting', CO_PARENTING_FIELD_ERROR)
        setOpenSections((prev) => new Set([...prev, 'relationship', 'family']))
      } else {
        setFieldError('family.hasChildren', null)
        setFieldError('relationship.coParenting', null)
      }
    }
    if (section === 'relationship' && name === 'coParenting') {
      const coYes = String(next || '').toUpperCase() === 'YES'
      const hasYes = String(hasChildrenNow || '').toUpperCase() === 'YES'
      if (coYes && !hasYes) {
        setFieldError('family.hasChildren', CO_PARENTING_HAS_CHILDREN_ERROR)
        setFieldError('relationship.coParenting', CO_PARENTING_FIELD_ERROR)
        setOpenSections((prev) => new Set([...prev, 'relationship', 'family']))
      } else if (!coYes) {
        setFieldError('family.hasChildren', null)
        setFieldError('relationship.coParenting', null)
      }
    }
  }

  const onApproxYearChange = (section) => (e) => {
    const raw = formatUnsignedDigits(e.target.value, 4)
    if (raw === '') {
      patchSection(section, { approxYear: '' })
      return
    }
    const maxYear = currentCalendarYear()
    const minYear = minApproxYearBound(new Date(), form.dateOfBirth)
    if (raw.length === 4) {
      const year = Number(raw)
      if (year < minYear || year > maxYear) return
    }
    patchSection(section, { approxYear: raw })
  }

  const onApproxYearBlur = (section) => () => {
    const raw = String(form[section]?.approxYear ?? '').trim()
    const key = `${section}.approxYear`
    if (!raw) {
      setFieldError(key, null)
      return
    }
    setFieldError(key, validateApproxYear(raw, { dateOfBirth: form.dateOfBirth }))
  }

  const onCountryChange = (e) => {
    const countryCode = e.target.value
    const country = countries.find((c) => c.code === countryCode)
    setForm((prev) => ({
      ...prev,
      currentResidence: {
        ...prev.currentResidence,
        countryCode,
        postalCode: formatZipInput(prev.currentResidence.postalCode, countryCode),
      },
      _countryPostalRegex: country?.postalRegex || '',
    }))
  }

  const toggleArrayValue = (section, field, value) => {
    setForm((prev) => {
      const current = prev[section][field] || []
      const next = current.includes(value)
        ? current.filter((v) => v !== value)
        : [...current, value]
      return { ...prev, [section]: { ...prev[section], [field]: next } }
    })
  }

  const updatePreferredFutureLocations = (locations) => {
    setForm((prev) => ({
      ...prev,
      currentResidence: {
        ...prev.currentResidence,
        preferredFutureLocations: locations,
      },
    }))
    setFieldErrors((prev) => {
      if (!prev['currentResidence.preferredFutureLocations']) return prev
      const next = { ...prev }
      delete next['currentResidence.preferredFutureLocations']
      return next
    })
  }

  const updatePreviousAddress = (index, field, value) => {
    setForm((prev) => {
      const rows = [...prev.previousAddresses]
      const nextRow = { ...rows[index], [field]: value }
      if (field === 'countryCode') {
        nextRow.postalCode = formatZipInput(nextRow.postalCode, value)
      }
      rows[index] = nextRow
      return { ...prev, previousAddresses: rows }
    })
  }

  const syncEducationDateErrors = (index, edu) => {
    const rules = educationDateErrors(edu, new Date(), { dateOfBirth: form.dateOfBirth })
    setFieldErrors((prev) => {
      let changed = false
      const next = { ...prev }
      EDUCATION_DATE_FIELDS.forEach((field) => {
        const key = `educations.${index}.${field}`
        const message = rules[field]
        if (message) {
          if (next[key] !== message) {
            next[key] = message
            changed = true
          }
        } else if (next[key] && EDUCATION_DATE_RULE_PATTERN.test(next[key])) {
          delete next[key]
          changed = true
        }
      })
      return changed ? next : prev
    })
  }

  const updateEducation = (index, field, value) => {
    const base = form.educations?.[index] || {}
    const merged = { ...base, [field]: value }
    if (field === 'currentlyStudying' && value) {
      merged.graduationMonth = ''
      merged.graduationYear = ''
    }
    setForm((prev) => {
      const rows = [...prev.educations]
      const next = { ...rows[index], [field]: value }
      if (field === 'currentlyStudying' && value) {
        next.graduationMonth = ''
        next.graduationYear = ''
      }
      rows[index] = next
      return { ...prev, educations: rows }
    })
    if (EDUCATION_DATE_FIELDS.includes(field) || field === 'currentlyStudying') {
      syncEducationDateErrors(index, merged)
    }
  }

  const updateLanguage = (index, field, value) => {
    if (field === 'languageCode') {
      const code = String(value || '').trim().toLowerCase()
      const dup = code && (form.nationality.languages || []).some(
        (row, i) => i !== index && String(row.languageCode || '').trim().toLowerCase() === code,
      )
      setFieldError(
        `nationality.languages.${index}.languageCode`,
        dup ? DUPLICATE_LANGUAGE_ERROR : null,
      )
    }
    setForm((prev) => {
      const rows = [...(prev.nationality.languages || [])]
      rows[index] = { ...rows[index], [field]: value }
      return {
        ...prev,
        nationality: { ...prev.nationality, languages: rows },
      }
    })
  }

  const fieldClass = (name) => (fieldErrors[name] ? 'ob-field has-error' : 'ob-field')

  const focusFirstError = (errors) => {
    const focusKey = preferredFocusField(errors)
    if (!focusKey) {
      formErrorRef.current?.focus?.()
      return
    }
    pendingFocusKeyRef.current = focusKey
    setOpenSections(sectionsForErrors(errors))
  }

  // Accordion bodies unmount when closed — wait until the target section is open, then focus/scroll.
  useEffect(() => {
    const focusKey = pendingFocusKeyRef.current
    if (!focusKey || Object.keys(fieldErrors).length === 0) return undefined

    let attempts = 0
    let timer = 0
    const tryFocus = () => {
      attempts += 1
      const field = findFieldForErrorKey(focusKey)
      if (field && typeof field.focus === 'function') {
        pendingFocusKeyRef.current = null
        field.focus({ preventScroll: true })
        field.scrollIntoView({ behavior: 'smooth', block: 'center' })
        return
      }
      if (attempts < 12) {
        timer = window.setTimeout(tryFocus, 50)
      } else {
        pendingFocusKeyRef.current = null
        formErrorRef.current?.focus?.()
      }
    }
    timer = window.setTimeout(tryFocus, 30)
    return () => window.clearTimeout(timer)
  }, [openSections, fieldErrors])

  const inputA11y = (name, { required = false } = {}) => ({
    'aria-invalid': fieldErrors[name] ? true : undefined,
    'aria-required': required || undefined,
    'aria-describedby': fieldErrors[name] ? `${name.replace(/\./g, '-')}-error` : undefined,
  })

  /** Live nationality/immigration consistency notes; hidden when the same key already shows a submit error. */
  const ConsistencyNotes = ({ keys }) => {
    const notes = keys
      .filter((key) => !fieldErrors[key])
      .map((key) => {
        if (natImmChecks.errors[key]) return { key, tone: 'error', text: natImmChecks.errors[key] }
        if (natImmChecks.warnings[key]) return { key, tone: 'warn', text: natImmChecks.warnings[key] }
        return null
      })
      .filter(Boolean)
    if (!notes.length) return null
    return (
      <div className="ob-consistency-notes">
        {notes.map((n) => (
          <div
            key={n.key}
            className={`ob-consistency-note is-${n.tone}`}
            role={n.tone === 'error' ? 'alert' : 'status'}
          >
            {n.tone === 'error'
              ? <ShieldAlert className="w-4 h-4" style={{ flexShrink: 0, marginTop: 2 }} />
              : <AlertTriangle className="w-4 h-4" style={{ flexShrink: 0, marginTop: 2 }} />}
            <span>{n.text}</span>
          </div>
        ))}
      </div>
    )
  }

  const FieldError = ({ name }) => (
    fieldErrors[name]
      ? (
        <em id={`${name.replace(/\./g, '-')}-error`} className="ob-field-error" role="alert">
          {fieldErrors[name]}
        </em>
      )
      : null
  )

  const CountrySelect = ({ name, value, onChange: onSel, required = false, errorKey }) => (
    <label className={fieldClass(errorKey || name)}>
      <span><RequiredLabel required={required}>Country</RequiredLabel></span>
      <select
        name={name}
        value={value}
        onChange={onSel}
        {...inputA11y(errorKey || name, { required })}
      >
        <option value="">Select</option>
        {countries.map((c) => (
          <option key={c.code} value={c.code}>{c.name}</option>
        ))}
      </select>
      <FieldError name={errorKey || name} />
    </label>
  )

  const EnumSelect = ({
    label,
    name,
    value,
    options,
    onChange: onSel,
    section,
    required = false,
    errorKey,
  }) => (
    <label
      className={fieldClass(errorKey || (section ? `${section}.${name}` : name))}
      data-error-key={errorKey || (section ? `${section}.${name}` : name)}
    >
      <span><RequiredLabel required={required}>{label}</RequiredLabel></span>
      <select
        name={name}
        value={value}
        onChange={onSel}
        data-error-key={errorKey || (section ? `${section}.${name}` : name)}
        {...inputA11y(errorKey || (section ? `${section}.${name}` : name), { required })}
      >
        <option value="">Select</option>
        {enumOptions(options).map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <FieldError name={errorKey || (section ? `${section}.${name}` : name)} />
    </label>
  )

  const onPhoneChange = (field) => (e) => {
    const parsed = parseContactPhoneInput(e.target.value)
    const dialKey = field === 'primaryPhone'
      ? '_primaryPhoneDialCode'
      : field === 'secondaryPhone'
        ? '_secondaryPhoneDialCode'
        : '_homePhoneDialCode'
    const usOnly = field === 'primaryPhone' || field === 'secondaryPhone'
    setForm((prev) => ({
      ...prev,
      [field]: parsed.value,
      // Primary/secondary are US-only: typing plain digits means +1; a pasted +CC stays so validation can reject it.
      ...(parsed.dialCode
        ? { [dialKey]: parsed.dialCode }
        : usOnly ? { [dialKey]: '+1' } : {}),
    }))
  }

  const syncAdditionalNationalities = (text) => {
    const codes = resolveAdditionalNationalities(text, countries)
    patchSection('nationality', { additionalNationalities: codes })
    return codes
  }

  const legalNameChanged = () => {
    const original = nameLock.original
    if (!original) return false
    return LEGAL_NAME_FIELDS.some(
      (field) => String(form[field] ?? '').trim() !== String(original[field] ?? '').trim(),
    )
  }

  const submit = async (action, { nameChangeConfirmed = false } = {}) => {
    if (!nameLock.used && !nameChangeConfirmed && legalNameChanged()) {
      setPendingNameChangeAction(action)
      return
    }
    setFormError('')
    const additionalNationalities = syncAdditionalNationalities(additionalNationalitiesText)
    const formForSubmit = {
      ...form,
      _primaryPhoneLocked: primaryPhoneLocked,
      nationality: {
        ...form.nationality,
        additionalNationalities,
      },
    }
    const errors = validateIdentityForm(formForSubmit, action, refData)
    const unknownNationalities = unrecognizedNationalityTokens(additionalNationalitiesText, countries)
    if (unknownNationalities.length && !errors['nationality.additionalNationalities']) {
      errors['nationality.additionalNationalities'] = unknownNationalitiesMessage(unknownNationalities)
    }
    setFieldErrors(errors)
    if (Object.keys(errors).length) {
      setFormError('Please fix the highlighted fields before continuing.')
      focusFirstError(errors)
      return
    }

    setSaving(true)
    const started = markIdentityStart(action === 'SAVE_LATER' ? 'saveLater' : 'saveContinue')
    try {
      const response = await api.put(
        '/onboarding/identity',
        buildIdentityPayload(formForSubmit, action),
        identityRequestConfig(),
      )
      markIdentityEnd(action === 'SAVE_LATER' ? 'saveLater' : 'saveContinue', started, {
        serverMs: readServerDuration(response),
        action,
      })
      await refreshUser()
      if (editMode) {
        navigate('/profile', { replace: true })
        return
      }
      if (action === 'SAVE_LATER') {
        sessionStorage.setItem(IDENTITY_CONTINUE_LATER_KEY, '1')
        navigate('/', { replace: true })
      } else {
        sessionStorage.removeItem(IDENTITY_CONTINUE_LATER_KEY)
        navigate('/onboarding/personality', { replace: true })
      }
    } catch (err) {
      markIdentityEnd(action === 'SAVE_LATER' ? 'saveLater' : 'saveContinue', started, {
        error: true,
        action,
      })
      if (isTimeoutError(err)) {
        setFormError('Save is taking too long. Your connection may be slow — please try again. The form was not submitted.')
      } else {
        const msg = err.response?.data?.message || 'Unable to save. Please try again.'
        const fields = err.response?.data?.fields
        if (fields && typeof fields === 'object') setFieldErrors(fields)
        setFormError(msg)
      }
      window.setTimeout(() => formErrorRef.current?.focus?.(), 50)
    } finally {
      setSaving(false)
    }
  }

  const handleCancelOrLater = () => {
    if (editMode) {
      navigate('/profile')
      return
    }
    submit('SAVE_LATER')
  }

  const handleBack = () => {
    if (editMode) {
      navigate('/profile')
      return
    }
    navigate(-1)
  }

  const uploadDocument = async (file, docPurpose) => {
    if (!file) return null
    const body = new FormData()
    body.append('file', file)
    body.append('docPurpose', docPurpose)
    // Let the browser set multipart Content-Type (with boundary).
    const { data } = await api.post('/onboarding/identity/documents', body)
    return data
  }

  const purposeForSide = (side) => {
    if (form.idDocumentType === 'PASSPORT') return 'PASSPORT'
    if (form.idDocumentType === 'STATE_ID') return side === 'back' ? 'ID_BACK' : 'ID_FRONT'
    return side === 'back' ? 'DL_BACK' : 'DL_FRONT'
  }

  const onDocUpload = async (e, side) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!form.idDocumentType) {
      setFormError('Select a document type (Driver’s License, State ID, or Passport) before uploading.')
      return
    }
    const docPurpose = purposeForSide(side)
    setVerifyBusy(true)
    setFormError('')
    try {
      const uploaded = await uploadDocument(file, docPurpose)
      if (!uploaded?.id) {
        setFormError('Document upload failed. Please try again.')
        return
      }
      setUploadFeedback((prev) => ({
        ...prev,
        [uploaded.docPurpose || docPurpose]: { id: uploaded.id, name: file.name },
      }))
      setForm((prev) => {
        const vs = { ...(prev.verificationSummary || {}) }
        const purpose = uploaded.docPurpose || docPurpose
        // Primary ID image FK (DL/State front or Passport) → compliance.dl_front_blob_id
        if (purpose === 'DL_FRONT' || purpose === 'ID_FRONT' || purpose === 'PASSPORT') {
          vs.dlFrontDocumentId = uploaded.id
          if (purpose === 'PASSPORT') vs.passportDocumentId = uploaded.id
        }
        if (purpose === 'DL_BACK' || purpose === 'ID_BACK') {
          vs.dlBackDocumentId = uploaded.id
        }
        return { ...prev, verificationSummary: vs }
      })
    } catch (err) {
      setFormError(err.response?.data?.message || err.message || 'Document upload failed.')
    } finally {
      setVerifyBusy(false)
    }
  }

  const toggleSection = (id) => {
    setOpenSections((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const expandAll = () => setOpenSections(new Set(ALL_SECTIONS))
  const collapseAll = () => setOpenSections(new Set())

  const sectionVisible = (id, keywords = []) => {
    const q = deferredSearchQuery.trim().toLowerCase()
    if (!q) return true
    return [id, ...keywords].some((k) => String(k).toLowerCase().includes(q))
  }

  const isOpen = (id) => openSections.has(id)

  if (loading) {
    return (
      <div className="ob-state-screen" role="status" aria-live="polite" aria-busy="true">
        <div className="ob-state-card">
          <div className="ob-spinner" aria-hidden="true" />
          <h1>Loading Identity & Background</h1>
          <p>Fetching your registration details…</p>
        </div>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="ob-state-screen" role="alert">
        <div className="ob-state-card">
          <h1>Something went wrong</h1>
          <p>{loadError}</p>
          <button type="button" className="btn auth-primary-btn" onClick={load}>
            Try again
          </button>
        </div>
      </div>
    )
  }

  const vs = form.verificationSummary
  const displayName = form.preferredName || form.firstName || 'Member'
  const locationSummary = [
    form.currentResidence?.city,
    form.currentResidence?.stateRegion,
  ].filter(Boolean).join(', ') || 'Location not set'
  const jumpLinks = [
    { id: 'legal', label: 'Legal Identity', icon: 'lock' },
    { id: 'address', label: 'Contact & Location', status: 'ok' },
    { id: 'nationality', label: 'Languages & Citizenship', status: 'active' },
    { id: 'career', label: 'Career Background', status: 'muted' },
    { id: 'verification', label: 'Identity Documents', icon: 'badge' },
  ]
  const searchMatchCount = ALL_SECTIONS.filter((id) => sectionVisible(id, [id])).length

  return (
    <OnboardingShell
      currentStepId="identity"
      saving={saving}
      editMode={editMode}
      continueLabel={editMode ? 'Save changes' : 'Save & Continue to Step 2'}
      saveLaterLabel={editMode ? 'Cancel' : 'Save & continue later'}
      onBack={handleBack}
      onSaveLater={handleCancelOrLater}
      onContinue={() => submit('CONTINUE')}
      completionPct={completionPct}
      jumpLinks={jumpLinks}
      onJump={(id) => setOpenSections((prev) => new Set([...prev, id]))}
      onPreview={() => setShowPreview(true)}
      searchEnabled
      searchQuery={searchQuery}
      onSearch={(value) => startTransition(() => setSearchQuery(value))}
      searchMatchCount={searchMatchCount}
      expandAll={expandAll}
      collapseAll={collapseAll}
    >
      <div ref={workspaceTopRef} tabIndex={-1} className="sr-only">Identity and background form</div>
      {pendingNameChangeAction && (
        <div className="modal-overlay" onClick={() => setPendingNameChangeAction(null)}>
          <div
            className="modal ob-name-change-modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="ob-name-change-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="ob-name-change-title">Change your legal name?</h2>
            <p>
              Your name will change from <strong>{[nameLock.original?.firstName, nameLock.original?.middleName, nameLock.original?.lastName].filter(Boolean).join(' ') || '—'}</strong>{' '}
              to <strong>{[form.firstName, form.middleName, form.lastName].map((v) => String(v || '').trim()).filter(Boolean).join(' ') || '—'}</strong>.
            </p>
            <p className="ob-name-change-warn">
              This is a one-time change. After saving, your first, middle, and last name cannot be edited again.
            </p>
            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setPendingNameChangeAction(null)}>
                Go back
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  const action = pendingNameChangeAction
                  setPendingNameChangeAction(null)
                  submit(action, { nameChangeConfirmed: true })
                }}
              >
                Yes, change my name
              </button>
            </div>
          </div>
        </div>
      )}

      {formError && (
        <div
          ref={formErrorRef}
          className="error ob-form-error"
          role="alert"
          aria-live="assertive"
          tabIndex={-1}
        >
          {formError}
        </div>
      )}

      <AccordionSection
        id="legal"
        title="Legal Identity"
        icon={UserCheck}
        iconTone="indigo"
        subtitle="Your official full name for identity verification and account trust."
        badge={{ label: 'Strictly Confidential', tone: 'amber' }}
        summary={form.firstName && form.lastName ? 'Details Saved' : 'Required'}
        tone="confidential"
        open={isOpen('legal')}
        onToggle={toggleSection}
        hidden={!sectionVisible('legal', ['legal identity', 'first name', 'last name', 'prefix', 'suffix'])}
      >        <div className="ob-grid ob-grid-4">
          <label className={fieldClass('namePrefix')}>
            <span>Prefix</span>
            <select name="namePrefix" value={form.namePrefix} onChange={onChange}>
              {NAME_PREFIXES.map((p) => (
                <option key={p || 'none'} value={p}>{p || 'Select'}</option>
              ))}
            </select>
          </label>
          <label className={fieldClass('firstName')}>
            <span><RequiredLabel required>First name</RequiredLabel></span>
            <input name="firstName" value={form.firstName} onChange={onChange} autoComplete="given-name" readOnly={nameLock.used} aria-readonly={nameLock.used} className={nameLock.used ? 'ob-input-locked' : undefined} {...inputA11y('firstName', { required: true })} />
            <FieldError name="firstName" />
          </label>
          <label className={fieldClass('middleName')}>
            <span>Middle name</span>
            <input name="middleName" value={form.middleName} onChange={onChange} autoComplete="additional-name" readOnly={nameLock.used} aria-readonly={nameLock.used} className={nameLock.used ? 'ob-input-locked' : undefined} {...inputA11y('middleName')} />
            <FieldError name="middleName" />
          </label>
          <label className={fieldClass('lastName')}>
            <span><RequiredLabel required>Last name</RequiredLabel></span>
            <input name="lastName" value={form.lastName} onChange={onChange} autoComplete="family-name" readOnly={nameLock.used} aria-readonly={nameLock.used} className={nameLock.used ? 'ob-input-locked' : undefined} {...inputA11y('lastName', { required: true })} />
            <FieldError name="lastName" />
          </label>
          <label className={fieldClass('nameSuffix')}>
            <span>Suffix</span>
            <select name="nameSuffix" value={form.nameSuffix} onChange={onChange}>
              {NAME_SUFFIXES.map((p) => (
                <option key={p || 'none'} value={p}>{p || 'Select'}</option>
              ))}
            </select>
          </label>
        </div>
        <p className="ob-hint">Legal name is stored privately and is not shown to other members.</p>
        {nameLock.used ? (
          <div className="ob-info-callout ob-name-lock-note is-locked" role="note">
            <Lock className="w-4 h-4" style={{ flexShrink: 0, marginTop: 2 }} />
            <span>
              Your first, middle, and last name were already changed
              {nameLock.changedAt ? ` on ${new Date(nameLock.changedAt).toLocaleDateString()}` : ''}. Names can be
              changed only once per account. Contact support if your legal name needs a correction.
            </span>
          </div>
        ) : (
          <div className="ob-info-callout ob-name-lock-note" role="note">
            <AlertTriangle className="w-4 h-4" style={{ flexShrink: 0, marginTop: 2 }} />
            <span>
              You can change your first, middle, or last name <strong>only once</strong> for the lifetime of your
              account. Please double-check spelling before saving.
            </span>
          </div>
        )}
        <div className="ob-info-callout">
          <Info className="w-4 h-4" style={{ flexShrink: 0, marginTop: 2 }} />
          <span>
            Legal names are verified against government IDs and stored securely. Other members will only see your chosen <strong>Preferred Display Name</strong>.
          </span>
        </div>
      </AccordionSection>

      <AccordionSection
        id="preferred"
        title="Preferred Display Name"
        icon={Sparkles}
        iconTone="purple"
        subtitle="How your matches will see your name on Socialpairly."
        badge={{ label: 'Public Display', tone: 'purple' }}
        summary={form.preferredName || form.firstName || '—'}
        open={isOpen('preferred')}
        onToggle={toggleSection}
        hidden={!sectionVisible('preferred', ['preferred name', 'nickname', 'display'])}
      >        <div className="ob-grid">
          <label className={fieldClass('preferredName')}>
            <span>Preferred name</span>
            <input name="preferredName" value={form.preferredName} onChange={onChange} placeholder="How should we greet you?" {...inputA11y('preferredName')} />
            <FieldError name="preferredName" />
          </label>
        </div>
        <p className="ob-hint">
          Preferred name does not overwrite your legal first name. Clear it anytime to fall back to your legal first name.
        </p>
      </AccordionSection>

      <AccordionSection
        id="dob"
        title="Date of Birth & Age Privacy"
        icon={Calendar}
        iconTone="pink"
        subtitle="Your birthdate determines age calculation and star signs."
        summary={age != null ? `${form.dateOfBirth || ''} (${age} yrs)` : 'Required'}
        open={isOpen('dob')}
        onToggle={toggleSection}
        hidden={!sectionVisible('dob', ['date of birth', 'age', 'birthday'])}
      >        <div className="ob-grid">
          <label className={fieldClass('dateOfBirth')}>
            <span><RequiredLabel required>Date of birth</RequiredLabel></span>
            <input
              type="date"
              name="dateOfBirth"
              value={form.dateOfBirth}
              min={dobBounds.min}
              max={dobBounds.max}
              onChange={onChange}
              {...inputA11y('dateOfBirth', { required: true })}
            />
            <FieldError name="dateOfBirth" />
          </label>
          <div className="ob-age-preview">
            <span>Calculated age</span>
            <strong>{age != null ? `${age} years` : '—'}</strong>
          </div>
        </div>
        <p className="ob-hint">Exact date of birth is never shown on member-facing profiles—only approved age information.</p>
      </AccordionSection>

      <AccordionSection
        id="gender"
        title="Pronouns & Gender Identity"
        icon={Users}
        iconTone="blue"
        subtitle="How you identify and prefer to be addressed."
        summary={[
          isPronounSelfDescribe(form.pronouns) ? (form._pronounsCustom || PRONOUN_SELF_DESCRIBE) : form.pronouns,
          form.gender,
        ].filter(Boolean).join(' • ') || '—'}
        open={isOpen('gender')}
        onToggle={toggleSection}
        hidden={!sectionVisible('gender', ['pronouns', 'gender identity', 'self-describe'])}
      >        <div className="ob-grid">
          <label className={fieldClass('pronouns')}>
            <span>Pronouns</span>
            <select
              name="pronouns"
              value={form.pronouns}
              onChange={onChange}
              aria-describedby={isPronounSelfDescribe(form.pronouns) ? 'pronouns-custom-hint' : undefined}
            >
              {PRONOUN_OPTIONS.map((p) => (
                <option key={p || 'none'} value={p}>{p || 'Select'}</option>
              ))}
            </select>
            <FieldError name="pronouns" />
          </label>
          {isPronounSelfDescribe(form.pronouns) && (
            <label className={fieldClass('_pronounsCustom')}>
              <span><RequiredLabel required>Describe your pronouns</RequiredLabel></span>
              <input
                name="_pronounsCustom"
                value={form._pronounsCustom}
                onChange={onChange}
                maxLength={PRONOUN_CUSTOM_MAX}
                placeholder="e.g. Xe/Xem, Ze/Hir"
                autoComplete="off"
                aria-required="true"
                aria-describedby="pronouns-custom-hint"
                {...inputA11y('_pronounsCustom', { required: true })}
              />
              <small id="pronouns-custom-hint" className="ob-hint">
                Required when Self-describe is selected (max {PRONOUN_CUSTOM_MAX} characters).
              </small>
              <FieldError name="_pronounsCustom" />
            </label>
          )}
          <label className="ob-field">
            <span>Gender identity</span>
            <select name="gender" value={form.gender} onChange={onChange}>
              {GENDER_OPTIONS.map((p) => (
                <option key={p || 'none'} value={p}>{p || 'Select'}</option>
              ))}
            </select>
          </label>
          <label className="ob-field">
            <span>Show gender to potential matches</span>
            <select name="genderShownToMatches" value={form.genderShownToMatches} onChange={onChange}>
              {GENDER_VISIBILITY.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </label>
        </div>
      </AccordionSection>

      <AccordionSection
        id="contact"
        title="Contact Details"
        icon={PhoneCall}
        iconTone="teal"
        subtitle="Used for security notifications and match request updates."
        badge={{ label: 'Private', tone: 'slate' }}
        summary={form.emailVerified || form.phoneVerified ? 'Verified contact' : 'Contact info'}
        open={isOpen('contact')}
        onToggle={toggleSection}
        hidden={!sectionVisible('contact', ['email', 'phone', 'contact'])}
      >
        <div className="ob-contact-grid">
          <div className="ob-contact-row">
            <label className="ob-contact-field">
              <span>Primary email</span>
              <input value={form.primaryEmail} readOnly disabled />
              <div className="ob-contact-meta">
                <small className={`ob-badge ${form.emailVerified ? 'ok' : 'warn'}`}>
                  {form.emailVerified ? 'Verified' : 'Unverified'}
                </small>
              </div>
            </label>
            <label className={`ob-contact-field ${fieldErrors.secondaryEmail ? 'has-error' : ''}`}>
              <span>Secondary email</span>
              <input name="secondaryEmail" value={form.secondaryEmail} onChange={onChange} {...inputA11y('secondaryEmail')} />
              <div className="ob-contact-meta">
                <FieldError name="secondaryEmail" />
              </div>
            </label>
          </div>
          <div className="ob-contact-row">
            <label className={`ob-contact-field ${fieldErrors.primaryPhone ? 'has-error' : ''}`}>
              <span>Primary contact number</span>
              <input
                name="primaryPhone"
                value={form.primaryPhone}
                onChange={onPhoneChange('primaryPhone')}
                inputMode="tel"
                autoComplete="tel"
                placeholder="US number (+1), 10 digits"
                readOnly={primaryPhoneLocked}
                aria-readonly={primaryPhoneLocked}
                className={primaryPhoneLocked ? 'ob-input-locked' : undefined}
                {...inputA11y('primaryPhone')}
              />
              <div className="ob-contact-meta ob-contact-meta--tall">
                <small className={`ob-badge ${form.phoneVerified ? 'ok' : 'warn'}`}>
                  {form.phoneVerified ? 'Verified' : 'Unverified'}
                </small>
                {primaryPhoneLocked && (
                  <small className="ob-phone-lock-note">
                    <Lock size={12} aria-hidden="true" /> To change this number, go to{' '}
                    <Link to="/profile">Profile &gt; Contact</Link>; you&apos;ll confirm with a code sent to your email.
                  </small>
                )}
                <FieldError name="primaryPhone" />
              </div>
            </label>
            <label className={`ob-contact-field ${fieldErrors.secondaryPhone ? 'has-error' : ''}`}>
              <span>Secondary contact number</span>
              <input
                name="secondaryPhone"
                value={form.secondaryPhone}
                onChange={onPhoneChange('secondaryPhone')}
                inputMode="tel"
                autoComplete="tel"
                placeholder="US number (+1), 10 digits"
                {...inputA11y('secondaryPhone')}
              />
              <div className="ob-contact-meta ob-contact-meta--tall">
                <FieldError name="secondaryPhone" />
              </div>
            </label>
          </div>
          <div className="ob-contact-row">
            <label className={`ob-contact-field ${fieldErrors.homePhone ? 'has-error' : ''}`}>
              <span>Home phone (optional)</span>
              <input
                name="homePhone"
                value={form.homePhone}
                onChange={onPhoneChange('homePhone')}
                inputMode="tel"
                autoComplete="tel"
                placeholder="10-digit phone number"
                {...inputA11y('homePhone')}
              />
              <FieldError name="homePhone" />
            </label>
            <label className="ob-contact-field">
              <span>Preferred contact method</span>
              <select name="preferredContactMethod" value={form.preferredContactMethod} onChange={onChange}>
                {CONTACT_METHODS.map((o) => (
                  <option key={o.value || 'none'} value={o.value}>{o.label}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="ob-contact-row">
            <label className="ob-contact-field">
              <span>Best time to contact</span>
              <select name="bestTimeToContact" value={form.bestTimeToContact} onChange={onChange}>
                {BEST_TIMES.map((o) => (
                  <option key={o.value || 'none'} value={o.value}>{o.label}</option>
                ))}
              </select>
            </label>
            <div className="ob-contact-field ob-contact-field-spacer" aria-hidden="true" />
          </div>
        </div>
        <p className="ob-hint">Contact details never appear on public event or member profiles.</p>
      </AccordionSection>

      <AccordionSection
        id="address"
        title="Current Residence & Location"
        icon={MapPin}
        iconTone="orange"
        subtitle="Where you currently live and previous hometowns."
        summary={locationSummary}
        open={isOpen('address')}
        onToggle={toggleSection}
        hidden={!sectionVisible('address', ['residence', 'location', 'city', 'address'])}
      >        <p className="ob-hint">Your exact address is never shown publicly—only city and country may appear.</p>
        <div className="ob-grid">
          <label className={fieldClass('currentResidence.line1')}>
            <span><RequiredLabel required>Address line 1</RequiredLabel></span>
            <input
              name="line1"
              value={form.currentResidence.line1}
              onChange={onSectionChange('currentResidence')}
              autoComplete="address-line1"
              {...inputA11y('currentResidence.line1', { required: true })}
            />
            <FieldError name="currentResidence.line1" />
          </label>
          <label className="ob-field">
            <span>Address line 2</span>
            <input name="line2" value={form.currentResidence.line2} onChange={onSectionChange('currentResidence')} autoComplete="address-line2" />
          </label>
          <label className="ob-field">
            <span>Unit / apt</span>
            <input name="unit" value={form.currentResidence.unit} onChange={onSectionChange('currentResidence')} />
          </label>
          <label className={fieldClass('currentResidence.city')}>
            <span><RequiredLabel required>City</RequiredLabel></span>
            <input name="city" value={form.currentResidence.city} onChange={onSectionChange('currentResidence')} autoComplete="address-level2" {...inputA11y('currentResidence.city', { required: true })} />
            <FieldError name="currentResidence.city" />
          </label>
          <label className={fieldClass('currentResidence.stateRegion')}>
            <span><RequiredLabel required>State / region</RequiredLabel></span>
            <input name="stateRegion" value={form.currentResidence.stateRegion} onChange={onSectionChange('currentResidence')} autoComplete="address-level1" {...inputA11y('currentResidence.stateRegion', { required: true })} />
            <FieldError name="currentResidence.stateRegion" />
          </label>
          <label className={fieldClass('currentResidence.postalCode')}>
            <span><RequiredLabel required>Zip code</RequiredLabel></span>
            <input
              name="postalCode"
              value={form.currentResidence.postalCode}
              onChange={(e) => patchSection('currentResidence', {
                postalCode: formatZipInput(e.target.value, form.currentResidence.countryCode),
              })}
              autoComplete="postal-code"
              inputMode={['CA', 'GB'].includes(form.currentResidence.countryCode) ? 'text' : 'numeric'}
              maxLength={postalMaxLength(form.currentResidence.countryCode)}
              placeholder={postalPlaceholder(form.currentResidence.countryCode)}
              aria-label="Zip code"
              {...inputA11y('currentResidence.postalCode', { required: true })}
            />
            <FieldError name="currentResidence.postalCode" />
          </label>
          <CountrySelect
            name="countryCode"
            value={form.currentResidence.countryCode}
            onChange={onCountryChange}
            required
            errorKey="currentResidence.countryCode"
          />
          <EnumSelect
            label="Residence type"
            name="residenceType"
            value={form.currentResidence.residenceType}
            options={refData?.residenceTypes}
            onChange={onSectionChange('currentResidence')}
            section="currentResidence"
          />
          <label className="ob-field">
            <span>Moved in (month)</span>
            <select name="moveInMonth" value={String(form.currentResidence.moveInMonth ?? '')} onChange={onSectionChange('currentResidence')}>
              {MONTHS.map((m) => (
                <option key={m.value || 'none'} value={m.value}>{m.label}</option>
              ))}
            </select>
          </label>
          <label className="ob-field">
            <span>Moved in (year)</span>
            <input
              name="moveInYear"
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={form.currentResidence.moveInYear}
              onChange={(e) => patchSection('currentResidence', { moveInYear: formatUnsignedDigits(e.target.value, 4) })}
              onKeyDown={blockInvalidNumberKeys}
            />
          </label>
          <div className="ob-age-preview">
            <span>Time at residence</span>
            <strong>{durationLabel || '—'}</strong>
          </div>
          <EnumSelect
            label="Willing to relocate"
            name="willingToRelocate"
            value={form.currentResidence.willingToRelocate}
            options={refData?.relocatePrefs}
            onChange={onSectionChange('currentResidence')}
            section="currentResidence"
          />
          <label className={fieldClass('currentResidence.eventTravelRadiusMiles')}>
            <span>Event travel radius (Miles)</span>
            <input
              name="eventTravelRadiusMiles"
              type="text"
              inputMode="numeric"
              maxLength={3}
              value={form.currentResidence.eventTravelRadiusMiles}
              onChange={(e) => {
                const digits = formatUnsignedDigits(e.target.value, 3)
                patchSection('currentResidence', { eventTravelRadiusMiles: digits })
                const n = digits === '' ? null : Number(digits)
                setFieldError(
                  'currentResidence.eventTravelRadiusMiles',
                  n != null && (n < 0 || n > MAX_EVENT_TRAVEL_RADIUS_MILES)
                    ? `Event travel radius must be between 0 and ${MAX_EVENT_TRAVEL_RADIUS_MILES} miles`
                    : '',
                )
              }}
              onKeyDown={blockInvalidNumberKeys}
              placeholder="e.g. 25"
              aria-label="Event travel radius in miles"
            />
            {fieldErrors['currentResidence.eventTravelRadiusMiles'] && (
              <span className="ob-field-error">{fieldErrors['currentResidence.eventTravelRadiusMiles']}</span>
            )}
          </label>
        </div>
        {String(form.currentResidence.willingToRelocate || '').toUpperCase() !== 'NO' && (
          <div className={fieldClass('currentResidence.preferredFutureLocations')} style={{ marginTop: 12 }}>
            <PreferredFutureLocations
              locations={form.currentResidence.preferredFutureLocations}
              countryCode={form.currentResidence.countryCode}
              onChange={updatePreferredFutureLocations}
              error={fieldErrors['currentResidence.preferredFutureLocations'] || ''}
            />
          </div>
        )}
      </AccordionSection>

      <AccordionSection
        id="previousAddresses"
        title="Previous Addresses"
        icon={Home}
        iconTone="slate"
        subtitle="Earlier residences for background consistency."
        open={isOpen('previousAddresses')}
        onToggle={toggleSection}
        hidden={!sectionVisible('previousAddresses', ['previous addresses', 'prior residence'])}
      >        <p className="ob-hint">
          Enter earlier residences using the same field format as current residence
          (door number, street, unit, city, etc.). A previous address cannot be identical
          to your current residence. You can add up to {MAX_PREVIOUS_ADDRESSES} previous addresses.
        </p>
        {(form.previousAddresses || []).map((row, idx) => (
          <div key={row.id || idx} className="ob-repeat-card">
            <div className="ob-grid">
              <label className="ob-field">
                <span>Address line 1</span>
                <input
                  value={row.line1}
                  onChange={(e) => updatePreviousAddress(idx, 'line1', e.target.value)}
                  placeholder="Door number and street name"
                  autoComplete="address-line1"
                  aria-label={`Previous address ${idx + 1} address line 1`}
                />
              </label>
              <label className="ob-field">
                <span>Address line 2</span>
                <input
                  value={row.line2}
                  onChange={(e) => updatePreviousAddress(idx, 'line2', e.target.value)}
                  autoComplete="address-line2"
                  aria-label={`Previous address ${idx + 1} address line 2`}
                />
              </label>
              <label className="ob-field">
                <span>Unit / apt</span>
                <input
                  value={row.unit}
                  onChange={(e) => updatePreviousAddress(idx, 'unit', e.target.value)}
                  aria-label={`Previous address ${idx + 1} unit or apartment`}
                />
              </label>
              <label className="ob-field">
                <span>City</span>
                <input value={row.city} onChange={(e) => updatePreviousAddress(idx, 'city', e.target.value)} />
              </label>
              <label className="ob-field">
                <span>State / region</span>
                <input value={row.stateRegion} onChange={(e) => updatePreviousAddress(idx, 'stateRegion', e.target.value)} />
              </label>
              <label className="ob-field">
                <span>Zip code</span>
                <input
                  value={row.postalCode}
                  onChange={(e) => updatePreviousAddress(
                    idx,
                    'postalCode',
                    formatZipInput(e.target.value, row.countryCode),
                  )}
                  autoComplete="postal-code"
                  inputMode={['CA', 'GB'].includes(row.countryCode) ? 'text' : 'numeric'}
                  maxLength={postalMaxLength(row.countryCode)}
                  placeholder={postalPlaceholder(row.countryCode)}
                  aria-label={`Previous address ${idx + 1} zip code`}
                  {...inputA11y(`previousAddresses.${idx}.postalCode`)}
                />
                <FieldError name={`previousAddresses.${idx}.postalCode`} />
              </label>
              <label className="ob-field">
                <span>Country</span>
                <select value={row.countryCode} onChange={(e) => updatePreviousAddress(idx, 'countryCode', e.target.value)}>
                  <option value="">Select</option>
                  {countries.map((c) => (
                    <option key={c.code} value={c.code}>{c.name}</option>
                  ))}
                </select>
              </label>
              <label className="ob-field">
                <span>Residence type</span>
                <select
                  value={row.residenceType}
                  onChange={(e) => updatePreviousAddress(idx, 'residenceType', e.target.value)}
                  aria-label={`Previous address ${idx + 1} residence type`}
                >
                  <option value="">Select</option>
                  {(refData?.residenceTypes || []).map((value) => (
                    <option key={value} value={value}>{humanizeEnum(value)}</option>
                  ))}
                </select>
              </label>
              <label className="ob-field">
                <span>From month</span>
                <select value={String(row.fromMonth ?? '')} onChange={(e) => updatePreviousAddress(idx, 'fromMonth', e.target.value)}>
                  {MONTHS.map((m) => (
                    <option key={m.value || 'none'} value={m.value}>{m.label}</option>
                  ))}
                </select>
              </label>
              <label className="ob-field">
                <span>From year</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={row.fromYear}
                  onChange={(e) => updatePreviousAddress(idx, 'fromYear', formatUnsignedDigits(e.target.value, 4))}
                  onKeyDown={blockInvalidNumberKeys}
                />
              </label>
              <label className="ob-field">
                <span>To month</span>
                <select value={String(row.toMonth ?? '')} onChange={(e) => updatePreviousAddress(idx, 'toMonth', e.target.value)}>
                  {MONTHS.map((m) => (
                    <option key={m.value || 'none'} value={m.value}>{m.label}</option>
                  ))}
                </select>
              </label>
              <label className="ob-field">
                <span>To year</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={row.toYear}
                  onChange={(e) => updatePreviousAddress(idx, 'toYear', formatUnsignedDigits(e.target.value, 4))}
                  onKeyDown={blockInvalidNumberKeys}
                />
              </label>
              <label className="ob-field">
                <span>Reason for moving</span>
                <input value={row.reasonForMoving} onChange={(e) => updatePreviousAddress(idx, 'reasonForMoving', e.target.value)} />
              </label>
            </div>
            <FieldError name={`previousAddresses.${idx}`} />
            <div className="ob-row-actions">
              <button
                type="button"
                className="btn ob-secondary"
                onClick={() => setForm((prev) => ({
                  ...prev,
                  previousAddresses: prev.previousAddresses.filter((_, i) => i !== idx),
                }))}
              >
                Remove
              </button>
            </div>
          </div>
        ))}
        <div className="ob-row-actions">
          <button
            type="button"
            className="btn ob-secondary"
            disabled={(form.previousAddresses || []).length >= MAX_PREVIOUS_ADDRESSES}
            onClick={() => setForm((prev) => {
              if ((prev.previousAddresses || []).length >= MAX_PREVIOUS_ADDRESSES) return prev
              return {
                ...prev,
                previousAddresses: [...prev.previousAddresses, { ...EMPTY_PREVIOUS_ADDRESS }],
              }
            })}
          >
            Add previous address
          </button>
          <span className="ob-age-preview">
            {(form.previousAddresses || []).length} / {MAX_PREVIOUS_ADDRESSES}
          </span>
        </div>
        {fieldErrors.previousAddresses && (
          <p className="ob-field-error" role="alert">{fieldErrors.previousAddresses}</p>
        )}
      </AccordionSection>

      <AccordionSection
        id="nationality"
        title="Nationality, Citizenship & Languages"
        icon={Globe2}
        iconTone="cyan"
        subtitle="Cultural origins and languages spoken fluently."
        summary={(form.nationality?.languages || []).map((l) => l.language).filter(Boolean).slice(0, 2).join(', ') || '—'}
        open={isOpen('nationality')}
        onToggle={toggleSection}
        hidden={!sectionVisible('nationality', ['nationality', 'languages', 'citizenship', 'culture'])}
      >        <div className="ob-grid">
          <label className="ob-field">
            <span>Country of birth</span>
            <select name="countryOfBirth" value={form.nationality.countryOfBirth} onChange={onSectionChange('nationality')}>
              <option value="">Select</option>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>{c.name}</option>
              ))}
            </select>
          </label>
          <label className="ob-field">
            <span>Primary nationality</span>
            <select name="primaryNationality" value={form.nationality.primaryNationality} onChange={onSectionChange('nationality')}>
              <option value="">Select</option>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>{c.name}</option>
              ))}
            </select>
          </label>
          <label className="ob-field">
            <span>Country of citizenship</span>
            <select name="countryOfCitizenship" value={form.nationality.countryOfCitizenship} onChange={onSectionChange('nationality')}>
              <option value="">Select</option>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>{c.name}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="ob-field" style={{ marginTop: 12 }}>
          <span>Additional nationalities</span>
          <input
            value={additionalNationalitiesText}
            onChange={(e) => setAdditionalNationalitiesText(formatNationalityListText(e.target.value))}
            onBlur={() => {
              syncAdditionalNationalities(additionalNationalitiesText)
              const unknown = unrecognizedNationalityTokens(additionalNationalitiesText, countries)
              setFieldError(
                'nationality.additionalNationalities',
                unknown.length ? unknownNationalitiesMessage(unknown) : null,
              )
            }}
            placeholder="e.g. Canada, Mexico (comma-separated country names)"
            aria-describedby="nationality-additional-hint"
            aria-invalid={fieldErrors['nationality.additionalNationalities'] ? true : undefined}
            inputMode="text"
            autoComplete="off"
          />
          <p id="nationality-additional-hint" className="ob-hint">
            Enter country names separated by commas (multi-word names are fine), e.g. United States, United Kingdom, Canada.
            ISO codes and common aliases (USA, UK) also work. Unrecognized entries must be fixed before saving.
          </p>
          <FieldError name="nationality.additionalNationalities" />
        </div>
        <ConsistencyNotes keys={['nationality.countryOfCitizenship']} />
        <div style={{ marginTop: 14 }}>
          <span className="ob-hint">Languages</span>
          <p className="ob-hint">You can add up to {MAX_LANGUAGES} languages. Each language once.</p>
          <FieldError name="nationality.languages" />
          {(form.nationality.languages || []).map((lang, idx) => {
            const takenCodes = new Set(
              (form.nationality.languages || [])
                .map((row, i) => (i === idx ? '' : String(row.languageCode || '').trim().toLowerCase()))
                .filter(Boolean),
            )
            const currentCode = String(lang.languageCode || '').trim().toLowerCase()
            return (
            <div key={idx} className="ob-repeat-card">
              <div className="ob-grid">
                <label className={fieldClass(`nationality.languages.${idx}.languageCode`)}>
                  <span>Language</span>
                  <select
                    value={lang.languageCode}
                    onChange={(e) => updateLanguage(idx, 'languageCode', e.target.value)}
                    data-error-key={`nationality.languages.${idx}.languageCode`}
                    {...inputA11y(`nationality.languages.${idx}.languageCode`)}
                  >
                    <option value="">Select</option>
                    {(refData?.languages || [])
                      .filter((l) => {
                        const code = String(l.code || '').trim().toLowerCase()
                        return !takenCodes.has(code) || code === currentCode
                      })
                      .map((l) => (
                        <option key={l.code} value={l.code}>{l.name}</option>
                      ))}
                  </select>
                  <FieldError name={`nationality.languages.${idx}.languageCode`} />
                </label>
                <label className="ob-field">
                  <span>Proficiency</span>
                  <select
                    value={lang.proficiency || ''}
                    onChange={(e) => updateLanguage(idx, 'proficiency', e.target.value)}
                  >
                    <option value="">Select</option>
                    {(refData?.proficiencyLevels || PROFICIENCY_LEVELS.map((p) => p.value)).map((level) => (
                      <option key={level} value={level}>
                        {PROFICIENCY_LEVELS.find((p) => p.value === level)?.label || humanizeEnum(level)}
                      </option>
                    ))}
                  </select>
                  <FieldError name={`nationality.languages.${idx}.proficiency`} />
                </label>
              </div>
              <div className="ob-row-actions">
                <button
                  type="button"
                  className="btn ob-secondary"
                  onClick={() => {
                    setFieldError(`nationality.languages.${idx}.languageCode`, null)
                    setFieldError('nationality.languages', null)
                    setForm((prev) => ({
                      ...prev,
                      nationality: {
                        ...prev.nationality,
                        languages: prev.nationality.languages.filter((_, i) => i !== idx),
                      },
                    }))
                  }}
                >
                  Remove
                </button>
              </div>
            </div>
            )
          })}
          <div className="ob-row-actions">
            <button
              type="button"
              className="btn ob-secondary"
              disabled={(form.nationality.languages || []).length >= MAX_LANGUAGES}
              onClick={() => setForm((prev) => {
                if ((prev.nationality.languages || []).length >= MAX_LANGUAGES) return prev
                return {
                  ...prev,
                  nationality: {
                    ...prev.nationality,
                    languages: [...(prev.nationality.languages || []), { ...EMPTY_LANGUAGE }],
                  },
                }
              })}
            >
              Add language
            </button>
            <span className="ob-hint">
              {(form.nationality.languages || []).length} / {MAX_LANGUAGES}
            </span>
          </div>
        </div>
      </AccordionSection>

      <AccordionSection
        id="immigration"
        title="Immigration (Optional)"
        icon={Landmark}
        iconTone="blue"
        subtitle="Optional immigration and relocation preferences."
        open={isOpen('immigration')}
        onToggle={toggleSection}
        hidden={!sectionVisible('immigration', ['immigration', 'visa', 'status'])}
      >        <div className="ob-grid">
          <label className="ob-field">
            <span>Current country of residence</span>
            <select name="currentCountryOfResidence" value={form.immigration.currentCountryOfResidence} onChange={onSectionChange('immigration')}>
              <option value="">Select</option>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>{c.name}</option>
              ))}
            </select>
          </label>
          <EnumSelect
            label="Residency category"
            name="residencyCategory"
            value={form.immigration.residencyCategory}
            options={refData?.residencyCategories}
            onChange={onSectionChange('immigration')}
            section="immigration"
          />
          <EnumSelect
            label="Open to international relocation"
            name="internationalRelocationPref"
            value={form.immigration.internationalRelocationPref}
            options={refData?.yesNoPrefer}
            onChange={onSectionChange('immigration')}
            section="immigration"
          />
          <EnumSelect
            label="Future sponsorship required"
            name="futureSponsorshipRequired"
            value={form.immigration.futureSponsorshipRequired}
            options={refData?.yesNoPrefer}
            onChange={onSectionChange('immigration')}
            section="immigration"
          />
          <EnumSelect
            label="Open to partner abroad"
            name="openToPartnerAbroad"
            value={form.immigration.openToPartnerAbroad}
            options={refData?.yesNoPrefer}
            onChange={onSectionChange('immigration')}
            section="immigration"
          />
        </div>
        <ConsistencyNotes
          keys={[
            'immigration.currentCountryOfResidence',
            'immigration.residencyCategory',
            'immigration.futureSponsorshipRequired',
          ]}
        />
        <p className="ob-hint">You may select Prefer not to say for any immigration field.</p>
      </AccordionSection>

      <AccordionSection
        id="relationship"
        title="Relationship History"
        icon={HeartHandshake}
        iconTone="rose"
        subtitle="Marital status and relationship background."
        summary={form.relationship?.maritalStatus ? humanizeEnum(form.relationship.maritalStatus) : '—'}
        open={isOpen('relationship')}
        onToggle={toggleSection}
        hidden={!sectionVisible('relationship', ['relationship', 'marital', 'divorced'])}
      >        <div className="ob-grid">
          <EnumSelect
            label="Marital status"
            name="maritalStatus"
            value={form.relationship.maritalStatus}
            options={refData?.maritalStatuses}
            onChange={onSectionChange('relationship')}
            section="relationship"
            required
            errorKey="relationship.maritalStatus"
          />
          {showRelationshipCounts && (
            <>
              <label className="ob-field">
                <span>Previous marriages</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={3}
                  name="previousMarriagesCount"
                  value={form.relationship.previousMarriagesCount}
                  onChange={(e) => patchSection('relationship', {
                    previousMarriagesCount: formatUnsignedDigits(e.target.value, 3),
                  })}
                  onKeyDown={blockInvalidNumberKeys}
                />
              </label>
              <label className="ob-field">
                <span>Divorces</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={3}
                  name="divorcesCount"
                  value={form.relationship.divorcesCount}
                  onChange={(e) => patchSection('relationship', {
                    divorcesCount: formatUnsignedDigits(e.target.value, 3),
                  })}
                  onKeyDown={blockInvalidNumberKeys}
                />
              </label>
              <label className="ob-field">
                <span>Annulments</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={3}
                  name="annulmentsCount"
                  value={form.relationship.annulmentsCount}
                  onChange={(e) => patchSection('relationship', {
                    annulmentsCount: formatUnsignedDigits(e.target.value, 3),
                  })}
                  onKeyDown={blockInvalidNumberKeys}
                />
              </label>
              <label className={fieldClass('relationship.mostRecentDivorceYear')}>
                <span>Most recent divorce year</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  name="mostRecentDivorceYear"
                  value={form.relationship.mostRecentDivorceYear}
                  onChange={(e) => patchSection('relationship', {
                    mostRecentDivorceYear: formatUnsignedDigits(e.target.value, 4),
                  })}
                  onKeyDown={blockInvalidNumberKeys}
                />
              </label>
              <label className="ob-check-field">
                <input type="checkbox" name="currentlySeparated" checked={!!form.relationship.currentlySeparated} onChange={onSectionChange('relationship')} />
                <span>Currently separated</span>
              </label>
              <label className="ob-check-field">
                <input type="checkbox" name="divorceFinalized" checked={!!form.relationship.divorceFinalized} onChange={onSectionChange('relationship')} />
                <span>Divorce finalized</span>
              </label>
            </>
          )}
          <EnumSelect
            label="Co-parenting"
            name="coParenting"
            value={form.relationship.coParenting}
            options={refData?.yesNoPrefer}
            onChange={onSectionChange('relationship')}
            section="relationship"
            errorKey="relationship.coParenting"
          />
          <label className="ob-field">
            <span>Unresolved commitments</span>
            <input name="unresolvedCommitments" value={form.relationship.unresolvedCommitments} onChange={onSectionChange('relationship')} />
          </label>
          <EnumSelect
            label="Relationship model preference"
            name="relationshipModelPref"
            value={form.relationship.relationshipModelPref}
            options={refData?.relationshipModelPrefs}
            onChange={onSectionChange('relationship')}
            section="relationship"
          />
        </div>
      </AccordionSection>

      <AccordionSection
        id="family"
        title="Family"
        icon={Baby}
        iconTone="pink"
        subtitle="Family structure and children details."
        open={isOpen('family')}
        onToggle={toggleSection}
        hidden={!sectionVisible('family', ['family', 'children', 'kids'])}
      >
        <p className="ob-hint">Do not enter children’s names. Age ranges only.</p>
        <div className="ob-grid">
          <EnumSelect
            label="Has children"
            name="hasChildren"
            value={form.family.hasChildren}
            options={refData?.yesNoPrefer}
            onChange={onSectionChange('family')}
            section="family"
            errorKey="family.hasChildren"
          />
          {showFamilyChildren && (
            <label className={fieldClass('family.childrenCount')} data-error-key="family.childrenCount">
              <span><RequiredLabel required>Number of children</RequiredLabel></span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={2}
                name="childrenCount"
                data-error-key="family.childrenCount"
                value={form.family.childrenCount}
                onChange={(e) => {
                  const digits = formatUnsignedDigits(e.target.value, 2)
                  patchSection('family', { childrenCount: digits })
                  const n = digits === '' ? null : Number(digits)
                  setFieldError(
                    'family.childrenCount',
                    n != null && (n < 0 || n > MAX_CHILDREN_COUNT)
                      ? `Number of children (own and adopted combined) cannot exceed ${MAX_CHILDREN_COUNT}`
                      : '',
                  )
                }}
                onPaste={(e) => {
                  e.preventDefault()
                  const pasted = e.clipboardData?.getData('text') || ''
                  const digits = formatUnsignedDigits(pasted, 2)
                  patchSection('family', { childrenCount: digits })
                  const n = digits === '' ? null : Number(digits)
                  setFieldError(
                    'family.childrenCount',
                    n != null && (n < 0 || n > MAX_CHILDREN_COUNT)
                      ? `Number of children (own and adopted combined) cannot exceed ${MAX_CHILDREN_COUNT}`
                      : '',
                  )
                }}
                onKeyDown={blockInvalidNumberKeys}
                aria-label="Number of children own and adopted combined"
                aria-required="true"
              />
              {fieldErrors['family.childrenCount'] && (
                <span className="ob-field-error">{fieldErrors['family.childrenCount']}</span>
              )}
            </label>
          )}
        </div>
        {showFamilyChildren && (
          <div className="ob-family-follow">
            <div className="ob-field">
              <span>Children age ranges</span>
              <div className="ob-chip-row">
                {(refData?.childAgeRanges || []).map((code) => (
                  <label key={code} className="ob-status-chip" style={{ cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={(form.family.childAgeRanges || []).includes(code)}
                      onChange={() => toggleArrayValue('family', 'childAgeRanges', code)}
                      style={{ marginRight: 6 }}
                    />
                    {formatChildAgeRangeLabel(code)}
                  </label>
                ))}
              </div>
            </div>
            <div className="ob-grid">
              <EnumSelect
                label="Children live with you"
                name="childrenLiveWithUser"
                value={form.family.childrenLiveWithUser}
                options={refData?.yesNoPrefer}
                onChange={onSectionChange('family')}
                section="family"
              />
              <label className="ob-field">
                <span>Custody arrangement</span>
                <input name="custodyArrangement" value={form.family.custodyArrangement} onChange={onSectionChange('family')} />
              </label>
            </div>
          </div>
        )}
        <div className="ob-grid" style={{ marginTop: showFamilyChildren ? '0.85rem' : 0 }}>
          <EnumSelect
            label="Want children in future"
            name="futureChildrenPref"
            value={form.family.futureChildrenPref}
            options={refData?.yesNoPrefer}
            onChange={onSectionChange('family')}
            section="family"
          />
          <EnumSelect
            label="Open to partner with children"
            name="openToPartnerWithChildren"
            value={form.family.openToPartnerWithChildren}
            options={refData?.yesNoPrefer}
            onChange={onSectionChange('family')}
            section="family"
          />
          <label className="ob-field">
            <span>Other dependents</span>
            <input name="otherDependents" value={form.family.otherDependents} onChange={onSectionChange('family')} />
          </label>
          <label className={fieldClass('family.petsInfo')}>
            <span>Number of pets</span>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={2}
              name="petsInfo"
              value={form.family.petsInfo}
              onChange={(e) => {
                const digits = formatUnsignedDigits(e.target.value, 2)
                patchSection('family', { petsInfo: digits })
                const n = digits === '' ? null : Number(digits)
                setFieldError(
                  'family.petsInfo',
                  n != null && (n < 0 || n > MAX_PETS_COUNT)
                    ? `Number of pets cannot exceed ${MAX_PETS_COUNT}`
                    : '',
                )
              }}
              onPaste={(e) => {
                e.preventDefault()
                const pasted = e.clipboardData?.getData('text') || ''
                const digits = formatUnsignedDigits(pasted, 2)
                patchSection('family', { petsInfo: digits })
                const n = digits === '' ? null : Number(digits)
                setFieldError(
                  'family.petsInfo',
                  n != null && (n < 0 || n > MAX_PETS_COUNT)
                    ? `Number of pets cannot exceed ${MAX_PETS_COUNT}`
                    : '',
                )
              }}
              onKeyDown={blockInvalidNumberKeys}
              aria-label="Number of pets"
            />
            {fieldErrors['family.petsInfo'] && (
              <span className="ob-field-error">{fieldErrors['family.petsInfo']}</span>
            )}
          </label>
        </div>
      </AccordionSection>

      <AccordionSection
        id="education"
        title="Education"
        icon={Landmark}
        iconTone="violet"
        subtitle="Schools, degrees, and fields of study."
        open={isOpen('education')}
        onToggle={toggleSection}
        hidden={!sectionVisible('education', ['education', 'degree', 'school', 'university'])}
      >        {(form.educations || []).map((edu, idx) => (
          <div key={edu.id || idx} className="ob-repeat-card">
            <FieldError name={`educations.${idx}`} />
            <div className="ob-grid">
              <label className="ob-field">
                <span>Level</span>
                <select value={edu.educationLevel} onChange={(e) => updateEducation(idx, 'educationLevel', e.target.value)}>
                  <option value="">Select</option>
                  {enumOptions(refData?.educationLevels).map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </label>
              <label className={fieldClass(`educations.${idx}.degree`)}>
                <span>Degree</span>
                <input
                  value={edu.degree}
                  onChange={(e) => updateEducation(idx, 'degree', formatEducationText(e.target.value))}
                  {...inputA11y(`educations.${idx}.degree`)}
                />
                <FieldError name={`educations.${idx}.degree`} />
              </label>
              <label className={fieldClass(`educations.${idx}.fieldOfStudy`)}>
                <span>Field of study</span>
                <input
                  value={edu.fieldOfStudy}
                  onChange={(e) => updateEducation(idx, 'fieldOfStudy', formatEducationText(e.target.value))}
                  {...inputA11y(`educations.${idx}.fieldOfStudy`)}
                />
                <FieldError name={`educations.${idx}.fieldOfStudy`} />
              </label>
              <label className={fieldClass(`educations.${idx}.institution`)}>
                <span>Institution</span>
                <input
                  value={edu.institution}
                  onChange={(e) => updateEducation(idx, 'institution', formatEducationText(e.target.value))}
                  {...inputA11y(`educations.${idx}.institution`)}
                />
                <FieldError name={`educations.${idx}.institution`} />
              </label>
              <label className={fieldClass(`educations.${idx}.city`)}>
                <span>City</span>
                <input
                  value={edu.city}
                  onChange={(e) => updateEducation(idx, 'city', formatEducationCity(e.target.value))}
                  {...inputA11y(`educations.${idx}.city`)}
                />
                <FieldError name={`educations.${idx}.city`} />
              </label>
              <label className="ob-field">
                <span>Country</span>
                <select value={edu.countryCode} onChange={(e) => updateEducation(idx, 'countryCode', e.target.value)}>
                  <option value="">Select</option>
                  {countries.map((c) => (
                    <option key={c.code} value={c.code}>{c.name}</option>
                  ))}
                </select>
              </label>
              <label className={fieldClass(`educations.${idx}.startMonth`)}>
                <span>Start month</span>
                <select
                  value={String(edu.startMonth ?? '')}
                  onChange={(e) => updateEducation(idx, 'startMonth', e.target.value)}
                  {...inputA11y(`educations.${idx}.startMonth`)}
                >
                  {MONTHS.map((m) => (
                    <option
                      key={m.value || 'none'}
                      value={m.value}
                      disabled={!!m.value && isFutureYearMonth(m.value, edu.startYear)}
                    >
                      {m.label}
                    </option>
                  ))}
                </select>
                <FieldError name={`educations.${idx}.startMonth`} />
              </label>
              <label className={fieldClass(`educations.${idx}.startYear`)}>
                <span>Start year</span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={4}
                  placeholder="YYYY"
                  value={edu.startYear}
                  onChange={(e) => {
                    setFieldError(`educations.${idx}.startYear`, null)
                    updateEducation(idx, 'startYear', formatEducationYear(e.target.value))
                  }}
                  onBlur={() => {
                    const raw = String(form.educations?.[idx]?.startYear ?? '').trim()
                    if (!raw) return
                    const y = Number(raw)
                    const maxY = currentCalendarYear()
                    if (!/^\d{4}$/.test(raw) || y < 1970 || y > maxY) {
                      setFieldError(
                        `educations.${idx}.startYear`,
                        `Start year must be between 1970 and ${maxY}`,
                      )
                    }
                  }}
                  onKeyDown={blockInvalidNumberKeys}
                  {...inputA11y(`educations.${idx}.startYear`)}
                />
                <FieldError name={`educations.${idx}.startYear`} />
              </label>
              <label className={fieldClass(`educations.${idx}.graduationMonth`)}>
                <span>Graduation month</span>
                <select
                  value={edu.currentlyStudying ? '' : String(edu.graduationMonth ?? '')}
                  onChange={(e) => updateEducation(idx, 'graduationMonth', e.target.value)}
                  disabled={!!edu.currentlyStudying}
                  aria-disabled={!!edu.currentlyStudying}
                  {...inputA11y(`educations.${idx}.graduationMonth`)}
                >
                  {MONTHS.map((m) => (
                    <option
                      key={m.value || 'none'}
                      value={m.value}
                      disabled={!!m.value && isFutureYearMonth(m.value, edu.graduationYear)}
                    >
                      {m.label}
                    </option>
                  ))}
                </select>
                <FieldError name={`educations.${idx}.graduationMonth`} />
              </label>
              <label className={fieldClass(`educations.${idx}.graduationYear`)}>
                <span>Graduation year</span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={4}
                  placeholder="YYYY"
                  value={edu.currentlyStudying ? '' : edu.graduationYear}
                  onChange={(e) => {
                    setFieldError(`educations.${idx}.graduationYear`, null)
                    updateEducation(idx, 'graduationYear', formatEducationYear(e.target.value))
                  }}
                  onBlur={() => {
                    if (edu.currentlyStudying) return
                    const raw = String(form.educations?.[idx]?.graduationYear ?? '').trim()
                    if (!raw) return
                    const y = Number(raw)
                    const maxY = currentCalendarYear()
                    if (!/^\d{4}$/.test(raw) || y < 1970 || y > maxY) {
                      setFieldError(
                        `educations.${idx}.graduationYear`,
                        `Graduation year must be between 1970 and ${maxY}`,
                      )
                    }
                  }}
                  onKeyDown={blockInvalidNumberKeys}
                  disabled={!!edu.currentlyStudying}
                  aria-disabled={!!edu.currentlyStudying}
                  {...inputA11y(`educations.${idx}.graduationYear`)}
                />
                <FieldError name={`educations.${idx}.graduationYear`} />
              </label>
              <label className="ob-check-field">
                <input
                  type="checkbox"
                  checked={!!edu.currentlyStudying}
                  onChange={(e) => updateEducation(idx, 'currentlyStudying', e.target.checked)}
                />
                <span>Currently studying</span>
              </label>
              <label className={fieldClass(`educations.${idx}.honors`)}>
                <span>Honors</span>
                <input
                  value={edu.honors}
                  onChange={(e) => updateEducation(idx, 'honors', formatEducationText(e.target.value))}
                  {...inputA11y(`educations.${idx}.honors`)}
                />
                <FieldError name={`educations.${idx}.honors`} />
              </label>
            </div>
            <div className="ob-row-actions">
              <button
                type="button"
                className="btn ob-secondary"
                onClick={() => setForm((prev) => ({
                  ...prev,
                  educations: prev.educations.filter((_, i) => i !== idx),
                }))}
              >
                Remove
              </button>
            </div>
          </div>
        ))}
        <div className="ob-row-actions">
          <button
            type="button"
            className="btn ob-secondary"
            disabled={(form.educations || []).length >= MAX_EDUCATIONS}
            onClick={() => setForm((prev) => {
              if ((prev.educations || []).length >= MAX_EDUCATIONS) return prev
              return {
                ...prev,
                educations: [...prev.educations, { ...EMPTY_EDUCATION }],
              }
            })}
          >
            Add education
          </button>
          <span className="ob-hint">
            {(form.educations || []).length} / {MAX_EDUCATIONS}
          </span>
        </div>
        {fieldErrors.educations && (
          <p className="ob-field-error" role="alert">{fieldErrors.educations}</p>
        )}
      </AccordionSection>

      <AccordionSection
        id="career"
        title="Career Background"
        icon={Briefcase}
        iconTone="violet"
        subtitle="Your profession, employer type, and career stage."
        summary={form.career?.jobFunction || form.career?.employerName || '—'}
        open={isOpen('career')}
        onToggle={toggleSection}
        hidden={!sectionVisible('career', ['career', 'job', 'occupation', 'work', 'employer'])}
      >        <div className="ob-grid">
          <EnumSelect
            label="Employment status"
            name="employmentStatus"
            value={form.career.employmentStatus}
            options={refData?.employmentStatuses}
            onChange={onSectionChange('career')}
            section="career"
          />
          <label className={fieldClass('career.employmentType')}>
            <span>Employment type</span>
            <input
              name="employmentType"
              value={form.career.employmentType}
              onChange={(e) => patchSection('career', { employmentType: formatEmploymentTypeText(e.target.value) })}
              placeholder="e.g. OPT, CPT, Intern, H1B"
              {...inputA11y('career.employmentType')}
            />
            <FieldError name="career.employmentType" />
          </label>
          <label className={fieldClass('career.jobFunction')}>
            <span>Job function</span>
            <input
              name="jobFunction"
              value={form.career.jobFunction}
              onChange={(e) => patchSection('career', { jobFunction: formatLettersSpacesText(e.target.value) })}
              {...inputA11y('career.jobFunction')}
            />
            <FieldError name="career.jobFunction" />
          </label>
          <label className={fieldClass('career.industry')}>
            <span>Industry</span>
            <input
              name="industry"
              value={form.career.industry}
              onChange={(e) => patchSection('career', { industry: formatLettersSpacesText(e.target.value) })}
              {...inputA11y('career.industry')}
            />
            <FieldError name="career.industry" />
          </label>
          <div className="ob-field-with-check">
            <label className={fieldClass('career.employerName')}>
              <span>Employer name</span>
              <input
                name="employerName"
                value={form.career.employerName}
                onChange={(e) => patchSection('career', { employerName: formatEmployerName(e.target.value) })}
                {...inputA11y('career.employerName')}
              />
              <FieldError name="career.employerName" />
            </label>
            <label className="ob-check-field">
              <input
                type="checkbox"
                name="showEmployerPublicly"
                checked={!!form.career.showEmployerPublicly}
                onChange={onSectionChange('career')}
              />
              <span>Show employer publicly</span>
            </label>
          </div>
          <div className={fieldClass('career.yearsInProfession')}>
            <span>Years in profession</span>
            <div className="ob-inline-radios" role="radiogroup" aria-label="Years in profession">
              <label className="ob-check-field">
                <input
                  type="radio"
                  name="yearsInProfessionMode"
                  checked={!isYearsInProfessionPlus(form.career.yearsInProfession)}
                  onChange={() => {
                    const current = form.career.yearsInProfession
                    patchSection('career', {
                      yearsInProfession: isYearsInProfessionPlus(current) ? '' : current,
                    })
                    setFieldError('career.yearsInProfession', null)
                  }}
                />
                <span>0–{YEARS_IN_PROFESSION_MAX}</span>
              </label>
              <label className="ob-check-field">
                <input
                  type="radio"
                  name="yearsInProfessionMode"
                  checked={isYearsInProfessionPlus(form.career.yearsInProfession)}
                  onChange={() => {
                    patchSection('career', { yearsInProfession: String(YEARS_IN_PROFESSION_PLUS) })
                    setFieldError('career.yearsInProfession', null)
                  }}
                />
                <span>15+</span>
              </label>
            </div>
            {!isYearsInProfessionPlus(form.career.yearsInProfession) && (
              <input
                type="text"
                inputMode="numeric"
                name="yearsInProfession"
                maxLength={2}
                value={form.career.yearsInProfession}
                onChange={(e) => {
                  const digits = formatUnsignedDigits(e.target.value, 2)
                  if (digits !== '' && Number(digits) > YEARS_IN_PROFESSION_MAX) {
                    setFieldError(
                      'career.yearsInProfession',
                      `Enter 0–${YEARS_IN_PROFESSION_MAX}, or choose 15+`,
                    )
                    return
                  }
                  patchSection('career', { yearsInProfession: digits })
                  setFieldError('career.yearsInProfession', null)
                }}
                onKeyDown={blockInvalidNumberKeys}
                placeholder={`0–${YEARS_IN_PROFESSION_MAX}`}
                {...inputA11y('career.yearsInProfession')}
              />
            )}
            {isYearsInProfessionPlus(form.career.yearsInProfession) && (
              <p className="ob-hint">15 or more years selected. Exact number is not required.</p>
            )}
            <FieldError name="career.yearsInProfession" />
          </div>
          <label className={fieldClass('career.careerAmbitions')} style={{ gridColumn: '1 / -1' }}>
            <span>Career ambitions</span>
            <input
              name="careerAmbitions"
              value={form.career.careerAmbitions}
              onChange={(e) => patchSection('career', { careerAmbitions: formatLettersSpacesText(e.target.value) })}
              {...inputA11y('career.careerAmbitions')}
            />
            <FieldError name="career.careerAmbitions" />
          </label>
        </div>
      </AccordionSection>

      <AccordionSection
        id="financial"
        title="Financial Lifestyle"
        icon={Wallet}
        iconTone="amber"
        subtitle="Optional financial lifestyle preferences."
        open={isOpen('financial')}
        onToggle={toggleSection}
        hidden={!sectionVisible('financial', ['financial', 'income', 'money'])}
      >        <div className="ob-grid">
          <EnumSelect label="Income range" name="incomeRange" value={form.financial.incomeRange} options={refData?.incomeRanges} onChange={onSectionChange('financial')} section="financial" />
          <EnumSelect label="Credit score range" name="creditScoreRange" value={form.financial.creditScoreRange} options={refData?.creditScoreRanges} onChange={onSectionChange('financial')} section="financial" />
          <EnumSelect label="Savings range" name="savingsRange" value={form.financial.savingsRange} options={refData?.savingsRanges} onChange={onSectionChange('financial')} section="financial" />
          <EnumSelect label="Housing status" name="housingStatus" value={form.financial.housingStatus} options={refData?.housingStatuses} onChange={onSectionChange('financial')} section="financial" />
          <EnumSelect label="General debt range" name="generalDebtRange" value={form.financial.generalDebtRange} options={refData?.debtRanges} onChange={onSectionChange('financial')} section="financial" />
          <EnumSelect label="Student loan range" name="studentLoanRange" value={form.financial.studentLoanRange} options={refData?.debtRanges} onChange={onSectionChange('financial')} section="financial" />
          <EnumSelect
            label="Income share preference"
            name="incomeRangeSharePreference"
            value={form.incomeRangeSharePreference}
            options={refData?.sharePreferences}
            onChange={onChange}
          />
          <label className="ob-field">
            <span>Financial goals</span>
            <input name="financialGoals" value={form.financial.financialGoals} onChange={onSectionChange('financial')} />
          </label>
          <label className="ob-field">
            <span>Spending style</span>
            <input name="spendingStyle" value={form.financial.spendingStyle} onChange={onSectionChange('financial')} />
          </label>
        </div>
      </AccordionSection>

      <AccordionSection
        id="safety"
        title="Safety Disclosure"
        icon={ShieldAlert}
        iconTone="rose"
        subtitle="Safety and criminal history disclosures."
        open={isOpen('safety')}
        onToggle={toggleSection}
        hidden={!sectionVisible('safety', ['safety', 'criminal', 'disclosure'])}
      >        <div className="ob-private-banner" role="note">
          These answers are private and reviewed only by authorized staff. They are never shown on your public profile.
        </div>
        <div className="ob-grid">
          <EnumSelect label="Criminal conviction" name="criminalConviction" value={form.safety.criminalConviction} options={refData?.safetyAnswers} onChange={onSectionChange('safety')} section="safety" />
          <EnumSelect label="Pending criminal cases" name="pendingCriminalCases" value={form.safety.pendingCriminalCases} options={refData?.safetyAnswers} onChange={onSectionChange('safety')} section="safety" />
          <EnumSelect label="Protective / restraining order" name="protectiveRestrainingOrder" value={form.safety.protectiveRestrainingOrder} options={refData?.safetyAnswers} onChange={onSectionChange('safety')} section="safety" />
          <EnumSelect label="DV / stalking / sexual offense" name="dvStalkingSexualOffense" value={form.safety.dvStalkingSexualOffense} options={refData?.safetyAnswers} onChange={onSectionChange('safety')} section="safety" />
          <EnumSelect label="Government offender registry" name="governmentOffenderRegistry" value={form.safety.governmentOffenderRegistry} options={refData?.safetyAnswers} onChange={onSectionChange('safety')} section="safety" />
          {showSafetyDetails && (
            <>
              <label className="ob-field">
                <span>Jurisdiction</span>
                <input name="jurisdiction" value={form.safety.jurisdiction} onChange={onSectionChange('safety')} />
              </label>
              <label className={fieldClass('safety.approxYear')}>
                <span>Approx. year</span>
                <input
                  type="text"
                  inputMode="numeric"
                  name="approxYear"
                  maxLength={4}
                  value={form.safety.approxYear}
                  onChange={onApproxYearChange('safety')}
                  onBlur={onApproxYearBlur('safety')}
                  onKeyDown={blockInvalidNumberKeys}
                  aria-label="Approximate year of safety disclosure"
                  {...inputA11y('safety.approxYear')}
                />
                <FieldError name="safety.approxYear" />
              </label>
              <label className="ob-check-field">
                <input type="checkbox" name="caseResolved" checked={!!form.safety.caseResolved} onChange={onSectionChange('safety')} />
                <span>Case resolved</span>
              </label>
              <label className="ob-field">
                <span>Explanation</span>
                <textarea name="explanation" rows={3} value={form.safety.explanation} onChange={onSectionChange('safety')} />
              </label>
            </>
          )}
        </div>
      </AccordionSection>

      <AccordionSection
        id="civil"
        title="Civil Judgment"
        icon={Scale}
        iconTone="slate"
        subtitle="Civil judgments and related disclosures."
        open={isOpen('civil')}
        onToggle={toggleSection}
        hidden={!sectionVisible('civil', ['civil', 'judgment', 'court'])}
      >        <div className="ob-grid">
          <EnumSelect
            label="Has civil judgment"
            name="hasJudgment"
            value={form.civilJudgment.hasJudgment}
            options={refData?.yesNoPrefer}
            onChange={onSectionChange('civilJudgment')}
            section="civilJudgment"
          />
          {showCivilDetails && (
            <>
              <label className={fieldClass('civilJudgment.categories')}>
                <span>Categories</span>
                <input
                  name="categories"
                  maxLength={CIVIL_CATEGORIES_MAX_LEN}
                  value={form.civilJudgment.categories}
                  onChange={onSectionChange('civilJudgment')}
                  {...inputA11y('civilJudgment.categories')}
                />
                <FieldError name="civilJudgment.categories" />
              </label>
              <label className={fieldClass('civilJudgment.jurisdiction')}>
                <span>Jurisdiction</span>
                <input
                  name="jurisdiction"
                  maxLength={CIVIL_JURISDICTION_MAX_LEN}
                  value={form.civilJudgment.jurisdiction}
                  onChange={onSectionChange('civilJudgment')}
                  {...inputA11y('civilJudgment.jurisdiction')}
                />
                <FieldError name="civilJudgment.jurisdiction" />
              </label>
              <label className={fieldClass('civilJudgment.approxYear')}>
                <span>Approx. year</span>
                <input
                  type="text"
                  inputMode="numeric"
                  name="approxYear"
                  maxLength={4}
                  value={form.civilJudgment.approxYear}
                  onChange={onApproxYearChange('civilJudgment')}
                  onBlur={onApproxYearBlur('civilJudgment')}
                  onKeyDown={blockInvalidNumberKeys}
                  aria-label="Approximate year of civil judgment"
                  {...inputA11y('civilJudgment.approxYear')}
                />
                <FieldError name="civilJudgment.approxYear" />
              </label>
              <label className="ob-check-field">
                <input type="checkbox" name="resolved" checked={!!form.civilJudgment.resolved} onChange={onSectionChange('civilJudgment')} />
                <span>Resolved</span>
              </label>
              <label className={fieldClass('civilJudgment.explanation')}>
                <span>Explanation</span>
                <textarea
                  name="explanation"
                  rows={3}
                  maxLength={CIVIL_EXPLANATION_MAX_LEN}
                  value={form.civilJudgment.explanation}
                  onChange={onSectionChange('civilJudgment')}
                  {...inputA11y('civilJudgment.explanation')}
                />
                <FieldError name="civilJudgment.explanation" />
              </label>
            </>
          )}
        </div>
      </AccordionSection>

      <AccordionSection
        id="verification"
        title="Identity Documents"
        icon={BadgeCheck}
        iconTone="emerald"
        subtitle="Choose a government ID type and upload the matching document image(s)."
        badge={{ label: 'Documents', tone: 'emerald' }}
        summary={form.idDocumentType
          ? ({ DRIVER_LICENSE: "Driver's License", STATE_ID: 'State ID', PASSPORT: 'Passport' }[form.idDocumentType] || form.idDocumentType)
          : 'Select document type'}
        tone="verified"
        open={isOpen('verification')}
        onToggle={toggleSection}
        hidden={!sectionVisible('verification', ['verification', 'id', 'document', 'ssn', 'passport', 'license', 'dl'])}
      >
        <div className="ob-grid" style={{ marginTop: 14 }}>
          <label className="ob-field">
            <span>Document type</span>
            <select
              value={form.idDocumentType || ''}
              onChange={(e) => {
                const nextType = e.target.value
                setForm((prev) => ({
                  ...prev,
                  idDocumentType: nextType,
                  idDocumentNumber: '',
                }))
                setUploadFeedback({})
              }}
              aria-label="Identity document type"
            >
              <option value="">Select</option>
              <option value="DRIVER_LICENSE">Driver&apos;s License</option>
              <option value="STATE_ID">State ID</option>
              <option value="PASSPORT">Passport</option>
            </select>
          </label>
          <label className="ob-field">
            <span>
              {form.idDocumentType === 'PASSPORT'
                ? 'Passport number'
                : form.idDocumentType === 'STATE_ID'
                  ? 'State ID number'
                  : form.idDocumentType === 'DRIVER_LICENSE'
                    ? "Driver's license number"
                    : 'Document number'}
            </span>
            <input
              type="text"
              inputMode="text"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={form.idDocumentType === 'PASSPORT' ? 100 : 8}
              value={form.idDocumentNumber || ''}
              onChange={(e) => {
                const next =
                  form.idDocumentType === 'DRIVER_LICENSE' || form.idDocumentType === 'STATE_ID'
                    ? formatStateOrDlNumber(e.target.value)
                    : e.target.value
                setForm((prev) => ({ ...prev, idDocumentNumber: next }))
              }}
              placeholder={
                form.idDocumentType === 'DRIVER_LICENSE' || form.idDocumentType === 'STATE_ID'
                  ? '8 letters or numbers'
                  : form.idDocumentType
                    ? 'Enter number on the document'
                    : 'Select a document type first'
              }
              disabled={!form.idDocumentType}
              autoComplete="off"
              aria-label="Identity document number"
              {...inputA11y('idDocumentNumber')}
            />
            <FieldError name="idDocumentNumber" />
          </label>
          <label className={fieldClass('ssn')}>
            <span>Social Security Number (SSN) <em className="ob-optional">(optional)</em></span>
            <input
              name="ssn"
              inputMode="numeric"
              autoComplete="off"
              placeholder="XXX-XX-XXXX"
              value={form.ssn || ''}
              onChange={(e) => {
                const next = formatSsnInput(e.target.value)
                setForm((prev) => ({ ...prev, ssn: next }))
              }}
              {...inputA11y('ssn')}
            />
            <FieldError name="ssn" />
          </label>
        </div>

        {form.idDocumentType === 'PASSPORT' && (
          <div className="ob-grid" style={{ marginTop: 14 }}>
            <label className="ob-field">
              <span>
                Passport photo page
                {uploadFeedback.PASSPORT || vs?.passportDocumentId || vs?.dlFrontDocumentId ? ' (Uploaded)' : ''}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label="Upload passport photo page"
                onChange={(e) => onDocUpload(e, 'front')}
                disabled={verifyBusy || !form.idDocumentType}
              />
              {(uploadFeedback.PASSPORT?.name) && (
                <span className="ob-hint">{uploadFeedback.PASSPORT.name}</span>
              )}
            </label>
          </div>
        )}

        {(form.idDocumentType === 'DRIVER_LICENSE' || form.idDocumentType === 'STATE_ID') && (
          <div className="ob-grid" style={{ marginTop: 14 }}>
            <label className="ob-field">
              <span>
                {form.idDocumentType === 'STATE_ID' ? 'State ID front' : 'DL front'}
                {(uploadFeedback.ID_FRONT || uploadFeedback.DL_FRONT || vs?.dlFrontDocumentId) ? ' (Uploaded)' : ''}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label={`Upload ${form.idDocumentType === 'STATE_ID' ? 'state ID' : 'driver license'} front image`}
                onChange={(e) => onDocUpload(e, 'front')}
                disabled={verifyBusy || !form.idDocumentType}
              />
              {(uploadFeedback.ID_FRONT?.name || uploadFeedback.DL_FRONT?.name) && (
                <span className="ob-hint">{uploadFeedback.ID_FRONT?.name || uploadFeedback.DL_FRONT?.name}</span>
              )}
            </label>
            <label className="ob-field">
              <span>
                {form.idDocumentType === 'STATE_ID' ? 'State ID back' : 'DL back'}
                {(uploadFeedback.ID_BACK || uploadFeedback.DL_BACK || vs?.dlBackDocumentId) ? ' (Uploaded)' : ''}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label={`Upload ${form.idDocumentType === 'STATE_ID' ? 'state ID' : 'driver license'} back image`}
                onChange={(e) => onDocUpload(e, 'back')}
                disabled={verifyBusy || !form.idDocumentType}
              />
              {(uploadFeedback.ID_BACK?.name || uploadFeedback.DL_BACK?.name) && (
                <span className="ob-hint">{uploadFeedback.ID_BACK?.name || uploadFeedback.DL_BACK?.name}</span>
              )}
            </label>
          </div>
        )}

        {verifyBusy && (
          <p className="ob-hint" style={{ marginTop: 10 }} role="status">Uploading…</p>
        )}

        <p className="ob-hint" style={{ marginTop: 12 }}>
          SSN and ID images are stored privately as encrypted database blobs and are never shown on public profiles.
          Background screening / selfie verification is Phase 2 and is not required here.
          Upload JPEG, PNG, or WebP images up to 5MB.
        </p>
      </AccordionSection>

      {showPreview && (
        <div className="ob-preview-overlay" role="presentation" onClick={() => setShowPreview(false)}>
          <div className="ob-preview-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="ob-preview-head">
              <div className="ob-preview-head-left">
                <div className="ob-preview-head-icon"><Eye className="w-4 h-4" /></div>
                <div>
                  <h3>Public Profile View Preview</h3>
                  <p>What prospective matches see on your card</p>
                </div>
              </div>
              <button type="button" className="ob-preview-close" onClick={() => setShowPreview(false)} aria-label="Close">
                ×
              </button>
            </div>
            <div className="ob-preview-body">
              <div className="ob-preview-profile">
                <div className="ob-preview-avatar">
                  {(displayName?.[0] || 'S').toUpperCase()}
                  {user?.verified && (
                    <span className="ok"><Check className="w-3 h-3" /></span>
                  )}
                </div>
                <div>
                  <h4>
                    {displayName}
                    {age != null && <span>{age} yrs</span>}
                  </h4>
                  <p>
                    {[form.career?.jobFunction, locationSummary !== 'Location not set' ? locationSummary : null]
                      .filter(Boolean)
                      .join(' • ') || 'Complete your profile to preview'}
                  </p>
                  <div className="ob-preview-tags">
                    {(isPronounSelfDescribe(form.pronouns) ? form._pronounsCustom : form.pronouns) && (
                      <span>
                        {isPronounSelfDescribe(form.pronouns) ? form._pronounsCustom : form.pronouns}
                      </span>
                    )}
                    {(user?.verified || vs?.overallStatus === 'VERIFIED') && (
                      <span className="verified">Verified Identity</span>
                    )}
                  </div>
                </div>
              </div>
              <div className="ob-preview-note">
                <ShieldCheck className="w-4 h-4" style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  Notice: Your legal full name, phone, exact birth date, and background reports are <strong>strictly hidden</strong>.
                </span>
              </div>
            </div>
            <div className="ob-preview-foot">
              <button type="button" onClick={() => setShowPreview(false)}>Got it, Close</button>
            </div>
          </div>
        </div>
      )}
    </OnboardingShell>
  )
}
