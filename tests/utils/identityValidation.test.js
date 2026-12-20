import { describe, it, expect } from 'vitest'
import {
  trimValue,
  humanizeEnum,
  validateName,
  calcAge,
  validateDob,
  dobInputBounds,
  validateEmail,
  validatePhoneOptional,
  validateUsPhoneOptional,
  US_PHONE_ERROR,
  formatSsnInput,
  validateSsn,
  residenceDurationLabel,
  mapIdentityResponseToForm,
  buildIdentityPayload,
  validateIdentityForm,
  formatZipInput,
  formatEducationCity,
  formatEducationText,
  formatEducationYear,
  formatPreferredLocationText,
  normalizePreferredFutureLocations,
  validatePreferredLocationAdd,
  countPreferredFutureCities,
  MAX_PREFERRED_FUTURE_STATES,
  MAX_PREFERRED_FUTURE_CITIES,
  MAX_EVENT_TRAVEL_RADIUS_MILES,
  MAX_CHILDREN_COUNT,
  MAX_PETS_COUNT,
  formatChildAgeRangeLabel,
  EMPTY_IDENTITY_FORM,
  MIN_AGE,
  MAX_AGE,
  sanitizePhoneInput,
  validateApproxYear,
  resolveAdditionalNationalities,
  formatAdditionalNationalitiesText,
  unrecognizedNationalityTokens,
  PROFICIENCY_LEVELS,
  PRONOUN_SELF_DESCRIBE,
  splitPronounsForForm,
  resolvePronounsForPayload,
  validateCustomPronoun,
} from '@/utils/identityValidation'

describe('formatChildAgeRangeLabel', () => {
  it('formats age ranges with hyphens and 18+', () => {
    expect(formatChildAgeRangeLabel('0_2')).toBe('0-2')
    expect(formatChildAgeRangeLabel('3_5')).toBe('3-5')
    expect(formatChildAgeRangeLabel('10_12')).toBe('10-12')
    expect(formatChildAgeRangeLabel('18_PLUS')).toBe('18+')
  })
})

describe('trimValue / humanizeEnum', () => {
  it('trims and stringifies', () => {
    expect(trimValue(null)).toBe('')
    expect(trimValue(undefined)).toBe('')
    expect(trimValue('  Ada  ')).toBe('Ada')
    expect(trimValue(12)).toBe('12')
  })

  it('humanizes enums', () => {
    expect(humanizeEnum(null)).toBe('')
    expect(humanizeEnum('')).toBe('')
    expect(humanizeEnum('OPEN_TO_RELOCATE')).toBe('OPEN TO RELOCATE')
  })
})

describe('validateName', () => {
  it('optional empty is ok, required empty errors', () => {
    expect(validateName('')).toBeNull()
    expect(validateName('', { required: true, field: 'First name' })).toBe('First name is required')
  })

  it('rejects too long and invalid characters', () => {
    expect(validateName('a'.repeat(61), { field: 'Name' })).toBe('Name is too long')
    expect(validateName('Ada!', { field: 'Name' })).toBe('Name contains invalid characters')
  })

  it('accepts letters, spaces, apostrophes', () => {
    expect(validateName("O'Neil Jr")).toBeNull()
  })
})

describe('calcAge / validateDob', () => {
  it('returns null for missing or invalid dob', () => {
    expect(calcAge('')).toBeNull()
    expect(calcAge('not-a-date')).toBeNull()
  })

  it('computes age relative to today including birthday not-yet branch', () => {
    const today = new Date()
    const futureMonth = ((today.getMonth() + 1) % 12) + 1
    const yyyy = today.getFullYear() - 30
    const past = `${yyyy}-01-01`
    const laterThisYear = `${yyyy}-${String(futureMonth).padStart(2, '0')}-01`
    expect(calcAge(past)).toBeGreaterThanOrEqual(29)
    if (futureMonth !== today.getMonth() + 1) {
      expect(calcAge(laterThisYear)).toBeLessThanOrEqual(calcAge(past))
    }
    const tomorrowDay = Math.min(28, today.getDate() + 1)
    const birthdayLaterThisMonth = `${yyyy}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(tomorrowDay).padStart(2, '0')}`
    if (tomorrowDay > today.getDate()) {
      expect(calcAge(birthdayLaterThisMonth)).toBe(today.getFullYear() - yyyy - 1)
    }
    expect(calcAge(new Date(yyyy, 0, 1))).toBeGreaterThanOrEqual(29)
  })

  it('validates dob required, invalid, future, underage, and max age', () => {
    expect(validateDob('')).toBeNull()
    expect(validateDob('', { required: true })).toBe('Date of birth is required')
    expect(validateDob('not-a-date')).toBe('Invalid date')
    expect(validateDob('2099-01-01')).toBe('Date of birth must be in the past')
    expect(validateDob('2015-01-01')).toBe(`You must be at least ${MIN_AGE} years old to continue`)
    expect(validateDob('1720-01-01')).toBe(`Date of birth cannot be more than ${MAX_AGE} years ago`)
    expect(validateDob('1990-06-15')).toBeNull()
  })

  it('exposes HTML date input bounds for min/max age', () => {
    const ref = new Date(2026, 2, 7)
    const bounds = dobInputBounds(ref)
    expect(bounds.max).toBe('2008-03-07')
    expect(bounds.min).toBe('1906-03-07')
  })
})

describe('validateEmail / phone / ssn', () => {
  it('validates email', () => {
    expect(validateEmail('')).toBeNull()
    expect(validateEmail('', { required: true })).toBe('Email is required')
    expect(validateEmail('bad')).toBe('Invalid email format')
    expect(validateEmail('ada@example.com')).toBeNull()
  })

  it('validates optional phone as 10-digit US format (#1551)', () => {
    expect(validatePhoneOptional('')).toBeNull()
    expect(validatePhoneOptional('abc123')).toMatch(/letters/i)
    expect(validatePhoneOptional('123')).toMatch(/10-digit/i)
    expect(validatePhoneOptional('1'.repeat(16))).toMatch(/10-digit/i)
    expect(validatePhoneOptional('+(1) 408 123 4567')).toBeNull()
    expect(validatePhoneOptional('+91 98765 43210')).toMatch(/10-digit/i)
    expect(sanitizePhoneInput('abc4081234567')).toBe('4081234567')
  })

  it('shows stored contact numbers without the country code and saves the dial code back', () => {
    const form = mapIdentityResponseToForm({
      primaryPhone: '+91-9836387634',
      secondaryPhone: '+1-4081234567',
      homePhone: 'oauth:abc',
    })
    expect(form.primaryPhone).toBe('9836387634')
    expect(form._primaryPhoneDialCode).toBe('+91')
    expect(form.secondaryPhone).toBe('4081234567')
    expect(form._secondaryPhoneDialCode).toBe('+1')
    expect(form.homePhone).toBe('')

    // A locked (already established) legacy primary is not re-validated; it is sent back unchanged.
    const errors = validateIdentityForm({ ...form, _primaryPhoneLocked: true }, 'SAVE_LATER', {})
    expect(errors.primaryPhone).toBeUndefined()
    expect(errors.secondaryPhone).toBeUndefined()
    expect(errors.homePhone).toBeUndefined()

    const payload = buildIdentityPayload(form, 'SAVE_LATER')
    expect(payload.primaryPhone).toBe('+91-9836387634')
    expect(payload.secondaryPhone).toBe('+1-4081234567')
    expect(payload.homePhone).toBeNull()
  })

  it('maps Self-describe free-text pronouns into the select + custom field', () => {
    expect(splitPronounsForForm('She/Her')).toEqual({ pronouns: 'She/Her', custom: '' })
    expect(splitPronounsForForm(PRONOUN_SELF_DESCRIBE)).toEqual({
      pronouns: PRONOUN_SELF_DESCRIBE,
      custom: '',
    })
    expect(splitPronounsForForm('Xe/Xem')).toEqual({
      pronouns: PRONOUN_SELF_DESCRIBE,
      custom: 'Xe/Xem',
    })

    const form = mapIdentityResponseToForm({ pronouns: 'Ze/Hir' })
    expect(form.pronouns).toBe(PRONOUN_SELF_DESCRIBE)
    expect(form._pronounsCustom).toBe('Ze/Hir')

    expect(resolvePronounsForPayload(PRONOUN_SELF_DESCRIBE, 'Xe/Xem')).toBe('Xe/Xem')
    expect(resolvePronounsForPayload('They/Them', 'ignored')).toBe('They/Them')
    expect(resolvePronounsForPayload(PRONOUN_SELF_DESCRIBE, '  ')).toBeNull()
  })

  it('requires custom pronouns when Self-describe is selected', () => {
    expect(validateCustomPronoun('', { required: true })).toMatch(/enter your pronouns/i)
    expect(validateCustomPronoun('Xe/Xem')).toBeNull()
    expect(validateCustomPronoun(PRONOUN_SELF_DESCRIBE)).toMatch(/enter your pronouns/i)
    expect(validateCustomPronoun('x'.repeat(41))).toMatch(/at most 40/i)

    const missing = validateIdentityForm(
      { ...EMPTY_IDENTITY_FORM, pronouns: PRONOUN_SELF_DESCRIBE, _pronounsCustom: '' },
      'SAVE_LATER',
      {},
    )
    expect(missing._pronounsCustom).toMatch(/enter your pronouns/i)

    const ok = validateIdentityForm(
      { ...EMPTY_IDENTITY_FORM, pronouns: PRONOUN_SELF_DESCRIBE, _pronounsCustom: 'Xe/Xem' },
      'SAVE_LATER',
      {},
    )
    expect(ok._pronounsCustom).toBeUndefined()
    expect(buildIdentityPayload(
      { ...EMPTY_IDENTITY_FORM, pronouns: PRONOUN_SELF_DESCRIBE, _pronounsCustom: 'Xe/Xem' },
      'SAVE_LATER',
    ).pronouns).toBe('Xe/Xem')
  })

  it('accepts only US numbers (+1, 10 digits) for primary and secondary contacts', () => {
    expect(validateUsPhoneOptional('')).toBeNull()
    expect(validateUsPhoneOptional('abc123')).toMatch(/letters/i)
    expect(validateUsPhoneOptional('4081234567')).toBeNull()
    expect(validateUsPhoneOptional('4081234567', '+1')).toBeNull()
    expect(validateUsPhoneOptional('14081234567')).toBeNull()
    expect(validateUsPhoneOptional('+1 408 123 4567')).toBeNull()
    expect(validateUsPhoneOptional('9836387634', '+91')).toBe(US_PHONE_ERROR)
    expect(validateUsPhoneOptional('+91 98363 87634')).toBe(US_PHONE_ERROR)
    expect(validateUsPhoneOptional('+44 7911 123456')).toBe(US_PHONE_ERROR)
    expect(validateUsPhoneOptional('123')).toBe(US_PHONE_ERROR)
    expect(validateUsPhoneOptional('1'.repeat(12))).toBe(US_PHONE_ERROR)
  })

  it('rejects non-US primary and secondary phones in the identity form', () => {
    const form = {
      ...EMPTY_IDENTITY_FORM,
      primaryPhone: '9836387634',
      _primaryPhoneDialCode: '+91',
      secondaryPhone: '7911123456',
      _secondaryPhoneDialCode: '+44',
    }
    const errors = validateIdentityForm(form, 'SAVE_LATER', {})
    expect(errors.primaryPhone).toBe(US_PHONE_ERROR)
    expect(errors.secondaryPhone).toBe(US_PHONE_ERROR)

    const ok = validateIdentityForm(
      { ...form, primaryPhone: '4081234567', _primaryPhoneDialCode: '+1', secondaryPhone: '14155550123', _secondaryPhoneDialCode: '' },
      'SAVE_LATER',
      {},
    )
    expect(ok.primaryPhone).toBeUndefined()
    expect(ok.secondaryPhone).toBeUndefined()
  })

  it('builds US payloads for primary and secondary contacts, defaulting to +1', () => {
    const payload = buildIdentityPayload(
      {
        ...EMPTY_IDENTITY_FORM,
        primaryPhone: '(408) 123-4567',
        _primaryPhoneDialCode: '',
        secondaryPhone: '14155550123',
        _secondaryPhoneDialCode: '+1',
      },
      'SAVE_LATER',
    )
    expect(payload.primaryPhone).toBe('+1-4081234567')
    expect(payload.secondaryPhone).toBe('+1-4155550123')
  })

  it('validates approx year range (#1558, #1559)', () => {
    expect(validateApproxYear('')).toBeNull()
    expect(validateApproxYear('-5')).toMatch(/between/)
    expect(validateApproxYear('3000')).toMatch(/between/)
    expect(validateApproxYear('1900')).toMatch(/between/)
    expect(validateApproxYear('2020')).toBeNull()
    expect(validateApproxYear('1900', { dateOfBirth: '1995-06-01' })).toMatch(/between/)
    expect(validateApproxYear('1994', { dateOfBirth: '1995-06-01' })).toMatch(/between/)
    expect(validateApproxYear('2010', { dateOfBirth: '1995-06-01' })).toBeNull()
  })

  it('resolves additional nationality names (#1552)', () => {
    const countries = [{ code: 'US', name: 'United States' }, { code: 'CA', name: 'Canada' }]
    expect(resolveAdditionalNationalities('Canada, US', countries)).toEqual(['CA', 'US'])
    expect(resolveAdditionalNationalities('Narnia, Canada', countries)).toEqual(['CA'])
    expect(formatAdditionalNationalitiesText(['US', 'CA'], countries)).toBe('United States, Canada')
  })

  it('accepts multi-word countries and aliases (United States, Trinidad and Tobago)', () => {
    const countries = [
      { code: 'US', name: 'United States' },
      { code: 'GB', name: 'United Kingdom' },
      { code: 'TT', name: 'Trinidad and Tobago' },
      { code: 'AE', name: 'United Arab Emirates' },
      { code: 'CA', name: 'Canada' },
    ]
    expect(resolveAdditionalNationalities('United States', countries)).toEqual(['US'])
    expect(resolveAdditionalNationalities('United States of America', countries)).toEqual(['US'])
    expect(resolveAdditionalNationalities('USA', countries)).toEqual(['US'])
    expect(resolveAdditionalNationalities('U.S.A.', countries)).toEqual(['US'])
    expect(resolveAdditionalNationalities('Trinidad and Tobago', countries)).toEqual(['TT'])
    expect(resolveAdditionalNationalities('United Arab Emirates, Canada', countries)).toEqual(['AE', 'CA'])
    expect(resolveAdditionalNationalities('United States and Canada', countries)).toEqual(['US', 'CA'])
    expect(unrecognizedNationalityTokens('United States', countries)).toEqual([])
    expect(unrecognizedNationalityTokens('Trinidad and Tobago', countries)).toEqual([])
  })

  it('formats and validates SSN', () => {
    expect(formatSsnInput('')).toBe('')
    expect(formatSsnInput('12')).toBe('12')
    expect(formatSsnInput('1234')).toBe('123-4')
    expect(formatSsnInput('123456789')).toBe('123-45-6789')
    expect(formatSsnInput('1234567890')).toBe('123-45-6789')
    expect(validateSsn('')).toBeNull()
    expect(validateSsn('', { required: true })).toBe('SSN is required')
    expect(validateSsn('***-**-6789')).toBeNull()
    expect(validateSsn('123')).toBe('SSN must be XXX-XX-XXXX')
    expect(validateSsn('123456789')).toBeNull()
  })
})

describe('residenceDurationLabel', () => {
  it('returns empty for invalid month/year', () => {
    expect(residenceDurationLabel('', 2020)).toBe('')
    expect(residenceDurationLabel(0, 2020)).toBe('')
    expect(residenceDurationLabel(13, 2020)).toBe('')
    expect(residenceDurationLabel(1, 'x')).toBe('')
  })

  it('labels durations in days', () => {
    const now = new Date()
    const futureYear = now.getFullYear() + 1
    expect(residenceDurationLabel(now.getMonth() + 1, futureYear)).toBe('Less than 1 day')

    const todayStart = new Date(now.getFullYear(), now.getMonth(), 1)
    const expectedSameMonth = Math.floor(
      (new Date(now.getFullYear(), now.getMonth(), now.getDate()) - todayStart) / (24 * 60 * 60 * 1000),
    )
    if (expectedSameMonth < 1) {
      expect(residenceDurationLabel(now.getMonth() + 1, now.getFullYear())).toBe('Less than 1 day')
    } else {
      expect(residenceDurationLabel(now.getMonth() + 1, now.getFullYear()))
        .toBe(`${expectedSameMonth.toLocaleString()} day${expectedSameMonth === 1 ? '' : 's'}`)
    }

    const oneYearAgo = new Date(now.getFullYear() - 1, now.getMonth(), 1)
    const days = Math.floor(
      (new Date(now.getFullYear(), now.getMonth(), now.getDate()) - oneYearAgo) / (24 * 60 * 60 * 1000),
    )
    expect(residenceDurationLabel(oneYearAgo.getMonth() + 1, oneYearAgo.getFullYear()))
      .toBe(`${days.toLocaleString()} days`)
  })
})

describe('mapIdentityResponseToForm / buildIdentityPayload', () => {
  it('returns empty nested objects when data is missing', () => {
    const form = mapIdentityResponseToForm(null)
    expect(form.firstName).toBe('')
    expect(form.currentResidence.city).toBe('')
    expect(form.nationality.languages).toEqual([])
  })

  it('maps arrays, numbers, booleans and falls back defaults', () => {
    const form = mapIdentityResponseToForm({
      firstName: 'Ada',
      genderShownToMatches: null,
      emailVerified: 1,
      currentResidence: {
        city: 'London',
        moveInMonth: 3,
        preferredFutureLocations: [{ state: 'Texas', cities: ['Paris'] }],
      },
      previousAddresses: [{ id: 1, city: 'Bath', fromMonth: 1, fromYear: 2010 }],
      nationality: {
        additionalNationalities: ['US'],
        languages: [{ languageCode: 'en', proficiency: 'NATIVE' }],
      },
      immigration: { preferredFutureCountries: ['IN'] },
      relationship: { currentlySeparated: true },
      family: { childAgeRanges: ['0-5'] },
      educations: [{ id: 2, currentlyStudying: true, showInstitutionPublicly: true }],
      career: { showEmployerPublicly: true },
      financial: { incomeRange: 'HIGH' },
      safety: { caseResolved: true },
      civilJudgment: { resolved: true },
      incomeRangeSharePreference: null,
      verificationSummary: { ssn: '***-**-1234' },
      backgroundConsent: { accepted: true },
    })
    expect(form.firstName).toBe('Ada')
    expect(form.genderShownToMatches).toBe('MATCHES')
    expect(form.emailVerified).toBe(true)
    expect(form.currentResidence.preferredFutureLocations).toEqual([{ state: 'Texas', cities: ['Paris'] }])
    expect(form.previousAddresses[0].city).toBe('Bath')
    expect(form.nationality.languages[0].languageCode).toBe('en')
    expect(form.educations[0].currentlyStudying).toBe(true)
    expect(form.ssn).toBe('***-**-1234')
    expect(form.incomeRangeSharePreference).toBe('PRIVATE')
  })

  it('maps missing nested objects and non-array collections to empties', () => {
    const form = mapIdentityResponseToForm({
      firstName: 'X',
      currentResidence: { preferredFutureLocations: 'Paris' },
      nationality: { additionalNationalities: 'US', languages: { languageCode: 'en' } },
      immigration: { preferredFutureCountries: 'IN' },
      family: { childAgeRanges: '0-5' },
    })
    expect(form.previousAddresses).toEqual([])
    expect(form.educations).toEqual([])
    expect(form.currentResidence.preferredFutureLocations).toEqual([])
    expect(form.nationality.additionalNationalities).toEqual([])
    expect(form.nationality.languages).toEqual([])
    expect(form.immigration.preferredFutureCountries).toEqual([])
    expect(form.family.childAgeRanges).toEqual([])
  })

  it('builds payload converting blanks, None suffix, and masked ssn', () => {
    const form = {
      ...EMPTY_IDENTITY_FORM,
      nameSuffix: 'None',
      firstName: 'Ada',
      ssn: '***-**-1234',
      genderShownToMatches: '',
      currentResidence: {
        ...EMPTY_IDENTITY_FORM.currentResidence,
        preferredFutureLocations: [{ state: 'Texas', cities: ['  Paris  ', ''] }],
        moveInMonth: '3',
      },
      previousAddresses: [{ id: 1, city: 'Bath' }],
      nationality: {
        ...EMPTY_IDENTITY_FORM.nationality,
        additionalNationalities: ['US', ''],
        languages: [{ languageCode: 'en', proficiency: 'NATIVE' }, { languageCode: '', proficiency: 'X' }],
      },
      immigration: { ...EMPTY_IDENTITY_FORM.immigration, preferredFutureCountries: ['IN', ''] },
      family: { ...EMPTY_IDENTITY_FORM.family, childAgeRanges: ['0-5', ''] },
      educations: [{ id: 2, startYear: '2010', graduationYear: 'bad' }],
      safety: { ...EMPTY_IDENTITY_FORM.safety, caseResolved: '' },
      civilJudgment: { ...EMPTY_IDENTITY_FORM.civilJudgment, resolved: true },
    }
    const payload = buildIdentityPayload(form, 'CONTINUE')
    expect(payload.action).toBe('CONTINUE')
    expect(payload.nameSuffix).toBeNull()
    expect(payload.firstName).toBe('Ada')
    expect(payload.ssn).toBeNull()
    expect(payload.genderShownToMatches).toBe('MATCHES')
    expect(payload.currentResidence.preferredFutureLocations).toEqual([{ state: 'Texas', cities: ['Paris'] }])
    expect(payload.currentResidence.moveInMonth).toBe(3)
    expect(payload.educations[0].graduationYear).toBeNull()
    expect(payload.safety.caseResolved).toBeNull()
    expect(payload.civilJudgment.resolved).toBe(true)
    expect(payload.nationality.languages).toEqual([{ languageCode: 'en', proficiency: 'NATIVE' }])
  })

  it('formats unmasked ssn and keeps income preference', () => {
    const payload = buildIdentityPayload({
      ...EMPTY_IDENTITY_FORM,
      nameSuffix: 'Jr.',
      ssn: '123456789',
      incomeRangeSharePreference: 'MATCHES',
      currentResidence: undefined,
      previousAddresses: undefined,
      nationality: undefined,
      immigration: undefined,
      relationship: undefined,
      family: undefined,
      educations: undefined,
      career: undefined,
      financial: undefined,
      safety: { ...EMPTY_IDENTITY_FORM.safety, caseResolved: true },
      civilJudgment: undefined,
    }, 'SAVE_LATER')
    expect(payload.ssn).toBe('123-45-6789')
    expect(payload.nameSuffix).toBe('Jr.')
    expect(payload.incomeRangeSharePreference).toBe('MATCHES')
    expect(payload.currentResidence.preferredFutureLocations).toEqual([])
    expect(payload.safety.caseResolved).toBe(true)
  })
})

describe('preferred future locations', () => {
  it('strips non-letters from draft input', () => {
    expect(formatPreferredLocationText('Austin123!')).toBe('Austin')
  })

  it('normalizes legacy string arrays', () => {
    expect(normalizePreferredFutureLocations(['Paris', 'Lyon'])).toEqual([
      { state: '', cities: ['Paris', 'Lyon'] },
    ])
  })

  it('blocks invalid add attempts', () => {
    expect(validatePreferredLocationAdd('Texas', 'Austin123', [])).toMatch(/letters/)
    expect(validatePreferredLocationAdd('', 'Austin', [])).toMatch(/State is required/)
  })

  it('enforces city and state limits on add', () => {
    const locations = Array.from({ length: MAX_PREFERRED_FUTURE_STATES }, (_, i) => ({
      state: `State${i}`,
      cities: ['Town'],
    }))
    expect(validatePreferredLocationAdd('NewState', 'City', locations)).toMatch(/5 states/)
    const manyCities = [{ state: 'Texas', cities: Array.from({ length: MAX_PREFERRED_FUTURE_CITIES }, (_, i) => `City${i}`) }]
    expect(validatePreferredLocationAdd('Texas', 'Extra', manyCities)).toMatch(/50 cities/)
  })

  it('validates saved preferred future locations', () => {
    const errors = validateIdentityForm({
      ...EMPTY_IDENTITY_FORM,
      currentResidence: {
        ...EMPTY_IDENTITY_FORM.currentResidence,
        preferredFutureLocations: [{ state: '', cities: ['Paris'] }],
      },
    }, 'SAVE_LATER')
    expect(errors['currentResidence.preferredFutureLocations']).toMatch(/state/)
  })
})

describe('validateIdentityForm', () => {
  const baseForm = (overrides = {}) => ({
    ...EMPTY_IDENTITY_FORM,
    ...overrides,
  })

  it('does not require background consent in Phase 1', () => {
    const errors = validateIdentityForm(EMPTY_IDENTITY_FORM, 'SAVE_LATER')
    expect(errors.backgroundConsent).toBeUndefined()
  })

  it('validates names, dob, email, phones and ssn', () => {
    const errors = validateIdentityForm({
      ...EMPTY_IDENTITY_FORM,
      firstName: 'Ada!',
      lastName: 'a'.repeat(61),
      middleName: 'Bad1',
      preferredName: 'Nope#',
      dateOfBirth: '2015-01-01',
      secondaryEmail: 'bad',
      primaryPhone: '12',
      secondaryPhone: '12',
      homePhone: '12',
      ssn: '111',
    }, 'SAVE_LATER')
    expect(errors.firstName).toMatch(/invalid/i)
    expect(errors.lastName).toMatch(/too long/i)
    expect(errors.middleName).toBeTruthy()
    expect(errors.preferredName).toBeTruthy()
    expect(errors.dateOfBirth).toMatch(/18/)
    expect(errors.secondaryEmail).toMatch(/email/i)
    expect(errors.primaryPhone).toBeTruthy()
    expect(errors.ssn).toMatch(/SSN/)
  })

  it('requires address and marital status on CONTINUE', () => {
    const errors = validateIdentityForm(baseForm({
      firstName: 'Ada',
      lastName: 'Lovelace',
      dateOfBirth: '1990-01-01',
    }), 'CONTINUE')
    expect(errors['currentResidence.line1']).toBeTruthy()
    expect(errors['currentResidence.city']).toBeTruthy()
    expect(errors['currentResidence.stateRegion']).toBeTruthy()
    expect(errors['currentResidence.postalCode']).toBeTruthy()
    expect(errors['currentResidence.countryCode']).toBeTruthy()
    expect(errors['relationship.maritalStatus']).toBeTruthy()
  })

  it('validates US zip as 5 digits or ZIP+4 and labels as zip code', () => {
    const bad = validateIdentityForm(baseForm({
      currentResidence: { ...EMPTY_IDENTITY_FORM.currentResidence, postalCode: '123456', countryCode: 'US' },
    }), 'SAVE_LATER')
    expect(bad['currentResidence.postalCode']).toMatch(/Zip code must be 5 digits/)

    const zip5 = validateIdentityForm(baseForm({
      currentResidence: { ...EMPTY_IDENTITY_FORM.currentResidence, postalCode: '12345', countryCode: 'US' },
    }), 'SAVE_LATER')
    expect(zip5['currentResidence.postalCode']).toBeUndefined()

    const zip9 = validateIdentityForm(baseForm({
      currentResidence: { ...EMPTY_IDENTITY_FORM.currentResidence, postalCode: '12345-6789', countryCode: 'US' },
    }), 'SAVE_LATER')
    expect(zip9['currentResidence.postalCode']).toBeUndefined()

    const withRef = validateIdentityForm(baseForm({
      currentResidence: { ...EMPTY_IDENTITY_FORM.currentResidence, postalCode: 'XXX', countryCode: 'US' },
    }), 'SAVE_LATER', { countries: [{ code: 'US', postalRegex: '^\\d{5}$' }] })
    expect(withRef['currentResidence.postalCode']).toMatch(/Zip code must be 5 digits/)
  })

  it('formats zip input by country (US hyphen, India 6 digits)', () => {
    expect(formatZipInput('123456789012')).toBe('12345-6789')
    expect(formatZipInput('abc12-345')).toBe('12345')
    expect(formatZipInput('90210')).toBe('90210')
    expect(formatZipInput('600032', 'IN')).toBe('600032')
    expect(formatZipInput('60003-2', 'IN')).toBe('600032')
    expect(formatZipInput('060032', 'IN')).toBe('060032')
  })

  it('validates previous address dates, postal, education years, and nationality dupes', () => {
    const errors = validateIdentityForm(baseForm({
      previousAddresses: [
        { fromMonth: 6, fromYear: 2020, toMonth: 1, toYear: 2020, postalCode: 'XXX', countryCode: 'US' },
      ],
      educations: [{ startYear: 2020, graduationYear: 2019 }],
      nationality: { primaryNationality: 'IN', additionalNationalities: ['IN', 'US', 'US'] },
      currentResidence: EMPTY_IDENTITY_FORM.currentResidence,
    }), 'SAVE_LATER', { countries: [{ code: 'US', postalRegex: '^\\d{5}$' }] })
    expect(errors['previousAddresses.0']).toMatch(/To date/)
    expect(errors['previousAddresses.0.postalCode']).toMatch(/Zip code must be 5 digits/)
    expect(errors['educations.0.graduationYear']).toMatch(/Graduation/)
    expect(errors['nationality.additionalNationalities']).toMatch(/duplicate primary|Duplicate nationality/i)
  })

  it('flags duplicate additional nationalities without primary overlap', () => {
    const errors = validateIdentityForm(baseForm({
      nationality: { primaryNationality: 'IN', additionalNationalities: ['US', 'us'] },
    }), 'SAVE_LATER')
    expect(errors['nationality.additionalNationalities']).toMatch(/Duplicate nationality/)
  })

  it('skips postal check when only country or only postal is present', () => {
    expect(validateIdentityForm(baseForm({
      currentResidence: { ...EMPTY_IDENTITY_FORM.currentResidence, countryCode: 'US' },
    }), 'SAVE_LATER')['currentResidence.postalCode']).toBeUndefined()
    expect(validateIdentityForm(baseForm({
      currentResidence: { ...EMPTY_IDENTITY_FORM.currentResidence, postalCode: '12345' },
    }), 'SAVE_LATER')['currentResidence.postalCode']).toBeUndefined()
  })

  it('accepts previous addresses and educations when dates are valid', () => {
    const errors = validateIdentityForm(baseForm({
      previousAddresses: [
        { fromMonth: 1, fromYear: 2018, toMonth: 6, toYear: 2019, postalCode: '12345', countryCode: 'US' },
        { fromMonth: '', fromYear: 'x', postalCode: '12345' },
      ],
      educations: [{ startYear: 2010, graduationYear: 2014 }, { startYear: '', graduationYear: '' }],
      nationality: { primaryNationality: '', additionalNationalities: ['US'] },
      currentResidence: EMPTY_IDENTITY_FORM.currentResidence,
    }), 'SAVE_LATER', { countries: [{ code: 'US', postalRegex: '^\\d{5}$' }] })
    expect(errors['previousAddresses.0']).toBeUndefined()
    expect(errors['educations.0.graduationYear']).toBeUndefined()
  })

  it('formats education city/text/year and validates education constraints', () => {
    expect(formatEducationCity('dfgdfgfs 131231212213')).toBe('dfgdfgfs ')
    expect(formatEducationText('BS-2020!')).toBe('BS')
    expect(formatEducationYear('-41abc')).toBe('41')
    expect(formatEducationYear('20145')).toBe('2014')

    const errors = validateIdentityForm(baseForm({
      dateOfBirth: '1995-06-01',
      educations: [{
        city: 'City9',
        degree: 'B.S.',
        institution: 'MIT',
        startMonth: 6,
        startYear: '2020',
        graduationMonth: 1,
        graduationYear: '2020',
      }, {
        startYear: '70',
        graduationYear: '1969',
      }, {
        startYear: '1990',
        graduationYear: '2010',
      }],
    }), 'SAVE_LATER')
    expect(errors['educations.0.city']).toMatch(/letters/)
    expect(errors['educations.0.degree']).toMatch(/letters/)
    expect(errors['educations.0.graduationMonth']).toMatch(/after start/)
    expect(errors['educations.1.startYear']).toMatch(/4-digit/)
    expect(errors['educations.1.graduationYear']).toMatch(/between|4-digit/)
    expect(errors['educations.2.startYear']).toMatch(/date of birth/)
  })

  it('rejects civil judgment year 1900 and oversized text fields', () => {
    const errors = validateIdentityForm(baseForm({
      dateOfBirth: '1990-01-01',
      civilJudgment: {
        hasJudgment: 'YES',
        categories: 'x'.repeat(256),
        jurisdiction: 'y'.repeat(121),
        approxYear: '1900',
        explanation: 'z'.repeat(2001),
      },
    }), 'SAVE_LATER')
    expect(errors['civilJudgment.approxYear']).toMatch(/between/)
    expect(errors['civilJudgment.categories']).toMatch(/255/)
    expect(errors['civilJudgment.jurisdiction']).toMatch(/120/)
    expect(errors['civilJudgment.explanation']).toMatch(/2000/)
  })

  it('rejects education start in birth year and graduation equal to start', () => {
    const errors = validateIdentityForm(baseForm({
      dateOfBirth: '2000-01-15',
      educations: [{
        institution: 'Test School',
        startYear: '2000',
        graduationYear: '2000',
      }, {
        institution: 'Later School',
        startMonth: 6,
        startYear: '2018',
        graduationMonth: 6,
        graduationYear: '2018',
      }],
    }), 'SAVE_LATER')
    expect(errors['educations.0.startYear']).toMatch(/at least 5 years after date of birth/)
    expect(errors['educations.0.graduationYear']).toMatch(/after start year/)
    expect(errors['educations.1.graduationMonth']).toMatch(/after start date/)
  })

  it('uses form postal regex only when it matches current residence country', () => {
    const errors = validateIdentityForm(baseForm({
      _countryPostalRegex: '^\\d{5}$',
      currentResidence: { ...EMPTY_IDENTITY_FORM.currentResidence, postalCode: 'SW1A', countryCode: 'GB' },
      previousAddresses: [{ postalCode: 'ABCDE', countryCode: 'IN' }],
    }), 'SAVE_LATER', { countries: [{ code: 'IN' }] })
    expect(errors['currentResidence.postalCode']).toMatch(/Invalid zip code/)
    expect(errors['previousAddresses.0.postalCode']).toBeUndefined()
  })

  it('treats missing nested collections as empty', () => {
    const errors = validateIdentityForm(baseForm({
      previousAddresses: undefined,
      educations: undefined,
      nationality: undefined,
      currentResidence: undefined,
      relationship: undefined,
    }), 'SAVE_LATER')
    expect(errors['nationality.additionalNationalities']).toBeUndefined()
  })

  it('returns no field errors for a valid continue payload', () => {
    const errors = validateIdentityForm(baseForm({
      firstName: 'Ada',
      lastName: 'Lovelace',
      dateOfBirth: '1990-01-01',
      relationship: { ...EMPTY_IDENTITY_FORM.relationship, maritalStatus: 'SINGLE' },
      currentResidence: {
        ...EMPTY_IDENTITY_FORM.currentResidence,
        line1: '1 Street',
        city: 'London',
        stateRegion: 'England',
        postalCode: 'SW1A 1AA',
        countryCode: 'GB',
      },
    }), 'CONTINUE')
    expect(errors).toEqual({})
  })

  it('rejects event travel radius above 100 miles (ADO 1547)', () => {
    const over = validateIdentityForm(baseForm({
      currentResidence: {
        ...EMPTY_IDENTITY_FORM.currentResidence,
        eventTravelRadiusMiles: String(MAX_EVENT_TRAVEL_RADIUS_MILES + 1),
      },
    }), 'SAVE_LATER')
    expect(over['currentResidence.eventTravelRadiusMiles']).toMatch(/100/)

    const ok = validateIdentityForm(baseForm({
      currentResidence: {
        ...EMPTY_IDENTITY_FORM.currentResidence,
        eventTravelRadiusMiles: String(MAX_EVENT_TRAVEL_RADIUS_MILES),
      },
    }), 'SAVE_LATER')
    expect(ok['currentResidence.eventTravelRadiusMiles']).toBeUndefined()
  })

  it('rejects more than 15 languages and duplicate language codes', () => {
    const tooMany = validateIdentityForm(baseForm({
      nationality: {
        ...EMPTY_IDENTITY_FORM.nationality,
        languages: Array.from({ length: 16 }, (_, i) => ({
          languageCode: `l${i}`,
          proficiency: 'FLUENT',
        })),
      },
    }), 'SAVE_LATER')
    expect(tooMany['nationality.languages']).toMatch(/15/)

    const dupes = validateIdentityForm(baseForm({
      nationality: {
        ...EMPTY_IDENTITY_FORM.nationality,
        languages: [
          { languageCode: 'en', proficiency: 'NATIVE' },
          { languageCode: 'EN', proficiency: 'FLUENT' },
        ],
      },
    }), 'SAVE_LATER')
    expect(dupes['nationality.languages.1.languageCode']).toMatch(/once/i)
  })

  it('uses field-relative copy when Co-parenting is Yes but Has children is not', () => {
    const errors = validateIdentityForm(baseForm({
      relationship: {
        ...EMPTY_IDENTITY_FORM.relationship,
        coParenting: 'YES',
      },
      family: {
        ...EMPTY_IDENTITY_FORM.family,
        hasChildren: 'NO',
        childrenCount: '1',
      },
    }), 'SAVE_LATER')
    expect(errors['family.hasChildren']).toBe('Select Yes — required while Co-parenting is Yes')
    expect(errors['relationship.coParenting']).toBe(
      'Requires Has children = Yes in Family (or set Co-parenting to No)',
    )
  })

  it('rejects children count above 10 own+adopted combined (ADO 1555)', () => {
    const over = validateIdentityForm(baseForm({
      family: {
        ...EMPTY_IDENTITY_FORM.family,
        hasChildren: 'YES',
        childrenCount: String(MAX_CHILDREN_COUNT + 1),
      },
    }), 'SAVE_LATER')
    expect(over['family.childrenCount']).toMatch(/10/)

    const ok = validateIdentityForm(baseForm({
      family: {
        ...EMPTY_IDENTITY_FORM.family,
        hasChildren: 'YES',
        childrenCount: String(MAX_CHILDREN_COUNT),
      },
    }), 'SAVE_LATER')
    expect(ok['family.childrenCount']).toBeUndefined()
  })

  it('rejects pets count above max', () => {
    const over = validateIdentityForm(baseForm({
      family: {
        ...EMPTY_IDENTITY_FORM.family,
        petsInfo: String(MAX_PETS_COUNT + 1),
      },
    }), 'SAVE_LATER')
    expect(over['family.petsInfo']).toMatch(/5/)
  })

  it('allows pets count at max', () => {
    const ok = validateIdentityForm(baseForm({
      family: {
        ...EMPTY_IDENTITY_FORM.family,
        petsInfo: String(MAX_PETS_COUNT),
      },
    }), 'SAVE_LATER')
    expect(ok['family.petsInfo']).toBeUndefined()
  })
})
