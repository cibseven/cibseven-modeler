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

// The properties panels of bpmn-js and dmn-js take the delay before a typed field reaches the
// diagram from one service, debounceInput, the same for every field. This one replaces it and picks
// the delay at each keystroke from the field being typed in: the name and id fields write after
// NAME_ID_DEBOUNCE_MS (CIB7-3115), every other field after config.debounceInput (bpmn.io's 600 ms
// unless the host sets it). It must come after the panel's own module, so it overrides that one.

import { NAME_ID_DEBOUNCE_MS, PROPERTIES_PANEL_DEBOUNCE_MS } from '../../../constants/propertiesPanel.js'

// The name and id entries of @bpmn-io/properties-panel, of any element
const NAME_ID_FIELDS = '[data-entry-id="name"] input, [data-entry-id="name"] textarea, [data-entry-id="id"] input'

const _isNameOrIdField = element => !!element?.matches?.(NAME_ID_FIELDS)

/**
 * debounceInput(fn) as the panels call it: fn debounced, with cancel() and flush() as the panel's
 * fields use them. config.debounceInput is the delay for the other fields, or false for none at all.
 */
export function fieldDebounceInput(otherFieldsDelay) {
	if (otherFieldsDelay === false) return fn => fn
	const otherDelay = Number.isFinite(otherFieldsDelay) && otherFieldsDelay >= 0 ? otherFieldsDelay : PROPERTIES_PANEL_DEBOUNCE_MS
	const nameIdDelay = Math.min(NAME_ID_DEBOUNCE_MS, otherDelay)

	return fn => {
		let timer = null
		let pendingArgs = null
		const run = () => {
			timer = null
			const args = pendingArgs
			pendingArgs = null
			fn(...args)
		}
		const debounced = (...args) => {
			pendingArgs = args
			clearTimeout(timer)
			timer = setTimeout(run, _isNameOrIdField(document.activeElement) ? nameIdDelay : otherDelay)
		}
		debounced.cancel = () => {
			clearTimeout(timer)
			timer = null
			pendingArgs = null
		}
		debounced.flush = () => {
			if (timer === null) return
			clearTimeout(timer)
			run()
		}
		return debounced
	}
}

fieldDebounceInput.$inject = ['config.debounceInput']

export default {
	debounceInput: ['factory', fieldDebounceInput],
}
