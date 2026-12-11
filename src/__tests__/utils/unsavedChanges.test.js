/*
 * Copyright CIB software GmbH and/or licensed to CIB software GmbH
 * under one or more contributor license agreements. See the NOTICE file
 * distributed with this work for additional information regarding copyright
 * ownership. CIB software licenses this file to you under the Apache License,
 * Version 2.0; you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
import { describe, it, expect } from 'vitest'
import { hasUnsavedChanges, isLatestVersion } from '../../utils/unsavedChanges.js'

describe('hasUnsavedChanges', () => {
  it('counts an edit and an opened snapshot that is not saved', () => {
    expect(hasUnsavedChanges({ canSave: true })).toBe(true)
    expect(hasUnsavedChanges({ canSave: false, changedVersion: true })).toBe(true)
  })

  it('is false for a clean tab or none', () => {
    expect(hasUnsavedChanges({ canSave: false, changedVersion: false })).toBe(false)
    expect(hasUnsavedChanges({})).toBe(false)
    expect(hasUnsavedChanges(null)).toBe(false)
  })
})

describe('isLatestVersion', () => {
  const history = [{ version: 3 }, { version: 2 }, { version: 1 }]

  it('is true only for the newest snapshot, which comes first', () => {
    expect(isLatestVersion(history, 3)).toBe(true)
    expect(isLatestVersion(history, 2)).toBe(false)
  })

  it('is false without a history', () => {
    expect(isLatestVersion(null, 3)).toBe(false)
    expect(isLatestVersion([], 3)).toBe(false)
    expect(isLatestVersion([{}], undefined)).toBe(false)
  })

  // Snapshots from before versions were kept all read 0, so 0 names none of them for sure
  it('is false for a version that more than one snapshot carries', () => {
    expect(isLatestVersion([{ version: 0 }, { version: 0 }], 0)).toBe(false)
  })
})
