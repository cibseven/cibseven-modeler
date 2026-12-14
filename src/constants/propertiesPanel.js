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

/**
 * How long the BPMN and DMN properties panels wait after the last keystroke before they write a
 * field to the diagram (bpmn.io's default is 600 ms). Shorter, so what follows a field, such as the
 * id that follows the name of a new diagram (CIB7-3115), shows up while the user is still looking.
 */
export const PROPERTIES_PANEL_DEBOUNCE_MS = 200

/**
 * The delay to pass to the panels as their debounceInput: the host's config.modeler.propertiesPanelDebounceMs
 * when it is a number of milliseconds (or false, to write every keystroke), else the default above.
 */
export const propertiesPanelDebounce = config => {
	const value = config?.modeler?.propertiesPanelDebounceMs
	return value === false || (Number.isFinite(value) && value >= 0) ? value : PROPERTIES_PANEL_DEBOUNCE_MS
}
