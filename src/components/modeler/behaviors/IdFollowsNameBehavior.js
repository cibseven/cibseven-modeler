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
// the host decides through config.idFollowsName.follows() whether the diagram is still new.
//
// - The derived id is added to the name change itself, so one undo restores both. When it is taken,
//   in the diagram or by a stored diagram the host knows of (isTaken), "_2", "_3", ... is appended.
// - An id typed by hand is kept and reported through onIdTypedByHand(); undoing it reports
//   onIdTypedByHandUndone(), so the restored id follows again.
// - Emptying the id field hands the id back to the name, as in the dialog, through onIdEmptied().
//   Neither the panel nor the definitions box on the DMN canvas writes an empty id to the diagram,
//   so this is read from the field itself.
//
// Uses only diagram-js services, so the same module serves bpmn-js and the DRD editor of dmn-js.

import { xmlIdFromName } from '../../../utils.js'

// The elements whose id is the diagram's key, when they are the root of the canvas. A BPMN
// diagram with pools has a collaboration as its root and is left alone.
const KEY_TYPES = ['bpmn:Process', 'dmn:Definitions']

// As long as the id fields take
const MAX_ID_LENGTH = 100

// Variants tried for a taken id before giving up and keeping the current one
const MAX_VARIANTS = 99

// The id entry of @bpmn-io/properties-panel (<input name="id"> inside data-entry-id="id"), and the
// id of the definitions box dmn-js draws on the DRD canvas
const PANEL_ID_FIELD = '[data-entry-id="id"] input, input[name="id"]'
const CANVAS_ID_FIELD = '.dmn-definitions-id'

const _isKeyElement = (element, canvas) =>
	element === canvas.getRootElement() && KEY_TYPES.includes(element.businessObject?.$type)

const _isFreeInDiagram = (id, element, elementRegistry) => {
	const businessObject = element.businessObject
	const registered = elementRegistry.get(id)
	if (registered && registered !== element) return false
	const assigned = businessObject.$model?.ids?.assigned?.(id)
	return !assigned || assigned === businessObject
}

const _variant = (id, n) => {
	if (n === 1) return id
	const suffix = `_${n}`
	return `${id.slice(0, MAX_ID_LENGTH - suffix.length)}${suffix}`
}

// The id itself, or its first free variant; the current id counts as free. Null when none is free.
const _freeId = (id, element, elementRegistry, isTaken) => {
	for (let n = 1; n <= MAX_VARIANTS; n++) {
		const candidate = _variant(id, n)
		if (candidate === element.businessObject.id) return candidate
		if (_isFreeInDiagram(candidate, element, elementRegistry) && !isTaken(candidate)) return candidate
	}
	return null
}

const _fieldValue = field => (field.value ?? field.textContent ?? '').trim()

export function IdFollowsNameBehavior(eventBus, canvas, elementRegistry, selection, config, propertiesPanelConfig) {
	const follows = config?.follows ?? (() => false)
	const isTaken = config?.isTaken ?? (() => false)
	const onIdTypedByHand = config?.onIdTypedByHand ?? (() => {})
	const onIdTypedByHandUndone = config?.onIdTypedByHandUndone ?? (() => {})
	const onIdEmptied = config?.onIdEmptied ?? (() => {})

	// The panel shows the key's id field while nothing is selected; the canvas box always shows it
	const watchIdField = (container, selector, onlyWithoutSelection) => {
		if (typeof container?.addEventListener !== 'function') return
		const onInput = ({ target }) => {
			if (!target?.matches?.(selector) || _fieldValue(target) !== '') return
			if (onlyWithoutSelection && selection.get().length) return
			if (_isKeyElement(canvas.getRootElement(), canvas)) onIdEmptied()
		}
		container.addEventListener('input', onInput)
		eventBus.on('diagram.destroy', () => { container.removeEventListener('input', onInput) })
	}
	watchIdField(propertiesPanelConfig?.parent, PANEL_ID_FIELD, true)
	watchIdField(canvas.getContainer?.(), CANVAS_ID_FIELD, false)

	eventBus.on('commandStack.element.updateProperties.preExecute', ({ context }) => {
		const { element, properties } = context
		if (!properties || !_isKeyElement(element, canvas)) return
		const changesName = 'name' in properties
		const changesId = 'id' in properties
		if (changesId && !changesName) {
			// Kept on the command, so redo and undo know what the first run decided
			context.idTypedByHand = { followedBefore: follows() }
			return
		}
		if (!changesName || changesId || !follows()) return

		const derived = xmlIdFromName(properties.name)
		const id = derived && _freeId(derived, element, elementRegistry, isTaken)
		if (!id || id === element.businessObject.id) return
		properties.id = id
	})

	// Executed fires for the first run and for redo, reverted for undo
	eventBus.on('commandStack.element.updateProperties.executed', ({ context }) => {
		if (context?.idTypedByHand) onIdTypedByHand()
	})
	eventBus.on('commandStack.element.updateProperties.reverted', ({ context }) => {
		if (context?.idTypedByHand?.followedBefore) onIdTypedByHandUndone()
	})
}

IdFollowsNameBehavior.$inject = ['eventBus', 'canvas', 'elementRegistry', 'selection', 'config.idFollowsName', 'config.propertiesPanel']

/**
 * The config a modeler component passes for its tab: the id follows while the tab is a new, unsaved
 * diagram the user can edit and whose id came from the name or was generated (tabElement.idFollowsName).
 * The component's "set-id-follows-name" event (follows, tabElementIndex) turns it off for an id typed
 * by hand, and on again when that is undone or the id field is emptied. isKeyTaken(key, type, folderId)
 * is the host's check against the stored diagrams it has loaded.
 */
export const idFollowsNameConfig = (props, emit, isKeyTaken = null) => {
	const isNewAndEditable = () => !props.readOnly && !props.tabElement?.isSaved
	const turnOn = () => {
		if (isNewAndEditable() && !props.tabElement?.idFollowsName) emit('set-id-follows-name', true, props.tabElementIndex)
	}
	return {
		follows: () => isNewAndEditable() && props.tabElement?.idFollowsName === true,
		isTaken: id => !!isKeyTaken?.(id, props.tabElement?.type, props.tabElement?.folderId),
		onIdTypedByHand: () => {
			if (props.tabElement?.idFollowsName) emit('set-id-follows-name', false, props.tabElementIndex)
		},
		onIdTypedByHandUndone: turnOn,
		onIdEmptied: turnOn,
	}
}

export default {
	__init__: ['idFollowsNameBehavior'],
	idFollowsNameBehavior: ['type', IdFollowsNameBehavior],
}
