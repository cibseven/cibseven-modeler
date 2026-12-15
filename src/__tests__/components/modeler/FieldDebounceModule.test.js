/*
 * Copyright CIB software GmbH and/or licensed to CIB software GmbH
 * under one or more contributor license agreements. See the NOTICE file
 * distributed with this work for additional information regarding copyright
 * ownership. CIB software licenses this file to you under the Apache License,
 * Version 2.0; you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 *  Unless required by applicable law or agreed to in writing, software
 *  distributed under the License is distributed on an "AS IS" BASIS,
 *  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 *  See the License for the specific language governing permissions and
 *  limitations under the License.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import Diagram from 'diagram-js/lib/Diagram'
import { DebounceInputModule } from '@bpmn-io/properties-panel'
import FieldDebounceModule, { fieldDebounceInput } from '../../../components/modeler/behaviors/FieldDebounceModule.js'

/** A field of the properties panel, as @bpmn-io/properties-panel draws its entries, focused. */
const focusField = (entryId, tag = 'input') => {
    const entry = document.createElement('div')
    entry.dataset.entryId = entryId
    const field = document.createElement(tag)
    entry.appendChild(field)
    document.body.appendChild(entry)
    field.focus()
    return field
}

describe('fieldDebounceInput', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => {
        document.activeElement?.blur()
        document.body.innerHTML = ''
        vi.useRealTimers()
    })

    // How long the typed value takes to reach the diagram while the given field has the focus
    const delayFor = (field, otherFieldsDelay = 600) => {
        const commit = vi.fn()
        const debounced = fieldDebounceInput(otherFieldsDelay)(commit)
        field?.focus()
        debounced('value')
        let waited = 0
        while (!commit.mock.calls.length && waited < 5000) {
            vi.advanceTimersByTime(10)
            waited += 10
        }
        expect(commit).toHaveBeenCalledWith('value')
        return waited
    }

    it.each([
        ['the name field', () => focusField('name', 'textarea')],
        ['a one-line name field', () => focusField('name')],
        ['the id field', () => focusField('id')],
    ])('writes %s after 200 ms', (_, field) => {
        expect(delayFor(field())).toBe(200)
    })

    it.each([
        ['documentation', () => focusField('documentation', 'textarea')],
        ['a script', () => focusField('scriptValue', 'textarea')],
        ['the version tag', () => focusField('versionTag')],
    ])('writes %s after bpmn.io\'s 600 ms', (_, field) => {
        expect(delayFor(field())).toBe(600)
    })

    it('waits the other fields\' delay without a focused field', () => {
        expect(delayFor(null)).toBe(600)
    })

    it('takes the host\'s delay for the other fields, and never waits longer for name and id', () => {
        expect(delayFor(focusField('documentation', 'textarea'), 1000)).toBe(1000)
        expect(delayFor(focusField('name', 'textarea'), 1000)).toBe(200)
        expect(delayFor(focusField('name', 'textarea'), 100)).toBe(100)
    })

    it('falls back to bpmn.io\'s delay for a delay that is no number of milliseconds', () => {
        expect(delayFor(focusField('documentation', 'textarea'), undefined)).toBe(600)
        expect(delayFor(focusField('documentation', 'textarea'), -5)).toBe(600)
    })

    it('writes every keystroke at once when the host turns the delay off', () => {
        const commit = vi.fn()
        expect(fieldDebounceInput(false)(commit)).toBe(commit)
    })

    it('writes only the last value of a burst of keystrokes', () => {
        const commit = vi.fn()
        const debounced = fieldDebounceInput(600)(commit)
        focusField('name', 'textarea')
        debounced('I')
        vi.advanceTimersByTime(100)
        debounced('In')
        vi.advanceTimersByTime(100)
        debounced('Inv')
        vi.advanceTimersByTime(199)
        expect(commit).not.toHaveBeenCalled()
        vi.advanceTimersByTime(1)
        expect(commit).toHaveBeenCalledOnce()
        expect(commit).toHaveBeenCalledWith('Inv')
    })

    // The panel's fields cancel a pending write on blur and flush it on Ctrl+S
    it('drops a pending write on cancel and writes it at once on flush', () => {
        const commit = vi.fn()
        const debounced = fieldDebounceInput(600)(commit)
        debounced('dropped')
        debounced.cancel()
        vi.advanceTimersByTime(1000)
        expect(commit).not.toHaveBeenCalled()

        debounced('flushed')
        debounced.flush()
        expect(commit).toHaveBeenCalledWith('flushed')
        debounced.flush()
        vi.advanceTimersByTime(1000)
        expect(commit).toHaveBeenCalledOnce()
    })

    // Listed after the panel's module, it is the debounceInput the panel's fields get
    it('replaces the panel\'s own debounceInput in a modeler', () => {
        const container = document.createElement('div')
        const diagram = new Diagram({ canvas: { container }, modules: [DebounceInputModule, FieldDebounceModule], debounceInput: 600 })
        const commit = vi.fn()
        focusField('id')
        diagram.get('debounceInput')(commit)('x')
        vi.advanceTimersByTime(200)
        expect(commit).toHaveBeenCalledWith('x')
        diagram.destroy()
    })
})
