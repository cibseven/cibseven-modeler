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
import { describe, it, expect } from 'vitest'
import { NAME_ID_DEBOUNCE_MS, PROPERTIES_PANEL_DEBOUNCE_MS, propertiesPanelDebounce } from '../../constants/propertiesPanel.js'

describe('propertiesPanelDebounce', () => {
    it('waits 200 ms for name and id, and bpmn.io\'s 600 ms for the other fields unless the host says otherwise', () => {
        expect(NAME_ID_DEBOUNCE_MS).toBe(200)
        expect(PROPERTIES_PANEL_DEBOUNCE_MS).toBe(600)
        expect(propertiesPanelDebounce(undefined)).toBe(600)
        expect(propertiesPanelDebounce({})).toBe(600)
        expect(propertiesPanelDebounce({ modeler: {} })).toBe(600)
    })

    it.each([0, 450, 600])('takes %j ms from config.modeler.propertiesPanelDebounceMs', value => {
        expect(propertiesPanelDebounce({ modeler: { propertiesPanelDebounceMs: value } })).toBe(value)
    })

    // The panel then writes every keystroke at once
    it('passes false on to turn the wait off', () => {
        expect(propertiesPanelDebounce({ modeler: { propertiesPanelDebounceMs: false } })).toBe(false)
    })

    it.each([-1, '300', null, true, Number.NaN, Infinity])('ignores %j', value => {
        expect(propertiesPanelDebounce({ modeler: { propertiesPanelDebounceMs: value } })).toBe(600)
    })
})
