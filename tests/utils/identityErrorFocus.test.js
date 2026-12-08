import { describe, it, expect } from 'vitest'
import {
  openSectionForErrors,
  sectionsForErrors,
  preferredFocusField,
  findFieldForErrorKey,
  sectionIdForErrorKey,
} from '../../src/utils/identityErrorFocus'

describe('identityErrorFocus', () => {
  it('maps co-parenting consistency errors to Family and opens both sections', () => {
    const errors = {
      'family.hasChildren': 'Select Yes — required while Co-parenting is Yes',
      'relationship.coParenting': 'Requires Has children = Yes in Family (or set Co-parenting to No)',
    }
    expect(sectionIdForErrorKey('relationship.coParenting')).toBe('family')
    expect(openSectionForErrors(errors)).toBe('family')
    expect([...sectionsForErrors(errors)].sort()).toEqual(['family', 'relationship'])
    expect(preferredFocusField(errors)).toBe('family.hasChildren')
  })

  it('prefers childrenCount when Has children is already valid', () => {
    expect(preferredFocusField({
      'family.childrenCount': 'Enter number of children when Has children is Yes',
      'relationship.coParenting': 'Requires Has children = Yes in Family (or set Co-parenting to No)',
    })).toBe('family.childrenCount')
  })

  it('finds the Has children select via data-error-key after the accordion mounts', () => {
    document.body.innerHTML = `
      <section id="ob-sec-family">
        <label class="ob-field has-error" data-error-key="family.hasChildren">
          <span>Has children</span>
          <select name="hasChildren" data-error-key="family.hasChildren">
            <option value="NO">No</option>
          </select>
          <em id="family-hasChildren-error" class="ob-field-error">Select Yes — required while Co-parenting is Yes</em>
        </label>
      </section>
    `
    const field = findFieldForErrorKey('family.hasChildren')
    expect(field).toBeTruthy()
    expect(field.getAttribute('name')).toBe('hasChildren')
  })
})
