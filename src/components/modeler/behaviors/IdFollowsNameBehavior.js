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

// The id of a new diagram follows its name typed in the properties panel, as it does in the
// new-diagram dialog (CIB7-3115). The id is the process key (BPMN) or the definitions id (DMN):
// changing it on a saved diagram would cut it off from its versions, deployments and callers, so
// the host decides through config.idFollowsName.follows() whether the diagram is still new. An id
// typed by hand in the panel is kept, and the host is told through onIdTypedByHand(). Emptying the
// id field hands the id back to the name, as in the dialog, through onIdEmptied(); the panel never
// writes an empty id to the diagram, so this is read from its field.
//
// The derived id is added to the name change itself, so one undo restores both. Uses only diagram-js
// services and the panel's field, so the same module serves bpmn-js and the DRD editor of dmn-js.

import { xmlIdFromName } from '../../../utils.js'

// The elements whose id is the diagram's key, when they are the root of the canvas. A BPMN
// diagram with pools has a collaboration as its root and is left alone.
const KEY_TYPES = ['bpmn:Process', 'dmn:Definitions']

const _isKeyElement = (element, canvas) =>
	element === canvas.getRootElement() && KEY_TYPES.includes(element.businessObject?.$type)

// Free when no other element of the diagram has it
const _isFree = (id, element, elementRegistry) => {
	const businessObject = element.businessObject
	const registered = elementRegistry.get(id)
	if (registered && registered !== element) return false
	const assigned = businessObject.$model?.ids?.assigned?.(id)
	return !assigned || assigned === businessObject
}

export function IdFollowsNameBehavior(eventBus, canvas, elementRegistry, selection, config, propertiesPanelConfig) {
	const follows = config?.follows ?? (() => false)
	const onIdTypedByHand = config?.onIdTypedByHand ?? (() => {})
	const onIdEmptied = config?.onIdEmptied ?? (() => {})

	// The panel shows the root, and with it the key's id field, while nothing is selected
	const panel = propertiesPanelConfig?.parent
	if (typeof panel?.addEventListener === 'function') {
		const onPanelInput = ({ target }) => {
			if (target?.name !== 'id' || target.value?.trim() !== '' || selection.get().length) return
			if (_isKeyElement(canvas.getRootElement(), canvas)) onIdEmptied()
		}
		panel.addEventListener('input', onPanelInput)
		eventBus.on('diagram.destroy', () => { panel.removeEventListener('input', onPanelInput) })
	}

	eventBus.on('commandStack.element.updateProperties.preExecute', ({ context }) => {
		const { element, properties } = context
		if (!properties || !_isKeyElement(element, canvas)) return
		const changesName = 'name' in properties
		const changesId = 'id' in properties
		if (changesId && !changesName) {
			onIdTypedByHand()
			return
		}
		if (!changesName || changesId || !follows()) return

		const id = xmlIdFromName(properties.name)
		if (!id || id === element.businessObject.id || !_isFree(id, element, elementRegistry)) return
		properties.id = id
	})
}

IdFollowsNameBehavior.$inject = ['eventBus', 'canvas', 'elementRegistry', 'selection', 'config.idFollowsName', 'config.propertiesPanel']

/**
 * The config a modeler component passes for its tab: the id follows while the tab is a new, unsaved
 * diagram the user can edit and whose id came from the name or was generated (tabElement.idFollowsName).
 * The component's "set-id-follows-name" event (follows, tabElementIndex) turns it off for an id typed
 * by hand and on again for an emptied id field.
 */
export const idFollowsNameConfig = (props, emit) => {
	const isNewAndEditable = () => !props.readOnly && !props.tabElement?.isSaved
	return {
		follows: () => isNewAndEditable() && props.tabElement?.idFollowsName === true,
		onIdTypedByHand: () => {
			if (props.tabElement?.idFollowsName) emit('set-id-follows-name', false, props.tabElementIndex)
		},
		onIdEmptied: () => {
			if (isNewAndEditable() && !props.tabElement?.idFollowsName) emit('set-id-follows-name', true, props.tabElementIndex)
		},
	}
}

export default {
	__init__: ['idFollowsNameBehavior'],
	idFollowsNameBehavior: ['type', IdFollowsNameBehavior],
}
