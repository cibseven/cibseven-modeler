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
// changing it once the diagram is stored would cut it off from its versions, deployments and
// callers. The host says through config.idFollowsName whether the id follows (follows) and whether
// the key is fixed because a save or deployment has started or happened (isKeyFixed).
//
// - The derived id is added to the name change itself, so one undo restores both. Once the key is
//   fixed, an undo or redo of such a change leaves the id alone.
// - A taken id gets "_2", "_3", ...: taken in the diagram, by a stored diagram the host has loaded
//   (isTaken), or, checked once typing pauses, on the server (isTakenRemote).
// - An id typed by hand stops the id following; leaving an emptied id field fills it from the name
//   and lets it follow again. Neither the panel nor the definitions box on the DMN canvas writes an
//   empty id, so that is read from the field itself. Undo and redo restore whether it followed.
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

// The server is asked once typing has paused this long
export const REMOTE_CHECK_DELAY_MS = 400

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

const _fieldValue = field => (field.value ?? field.textContent ?? '').trim()

export function IdFollowsNameBehavior(eventBus, canvas, elementRegistry, selection, injector, config, propertiesPanelConfig) {
	const follows = config?.follows ?? (() => false)
	const isKeyFixed = config?.isKeyFixed ?? (() => false)
	const isTaken = config?.isTaken ?? (() => false)
	const isTakenRemote = config?.isTakenRemote ?? null
	const setFollows = config?.setFollows ?? (() => {})

	const keyElement = () => {
		const root = canvas.getRootElement()
		return _isKeyElement(root, canvas) ? root : null
	}
	// Keys the server answered as taken, so a later name change does not offer them again
	const takenOnServer = new Set()
	const isFree = (id, element) => _isFreeInDiagram(id, element, elementRegistry) && !isTaken(id) && !takenOnServer.has(id)

	// The id itself, or its first free variant; the current id counts as free. Null when none is free.
	const freeVariant = (id, element) => {
		for (let n = 1; n <= MAX_VARIANTS; n++) {
			const candidate = _variant(id, n)
			if (candidate === element.businessObject.id || isFree(candidate, element)) return candidate
		}
		return null
	}

	// An id this module writes itself comes from the name, and leaves the id following
	let writingOwnId = false
	const writeId = (element, id) => {
		const modeling = injector.get('modeling', false)
		if (!modeling) return
		writingOwnId = true
		try {
			modeling.updateProperties(element, { id })
		} finally {
			writingOwnId = false
		}
	}

	// Once typing pauses, a derived id the server already knows moves on to its first variant it does
	// not. That is a command of its own, written after the name change: undoing it goes back to the
	// taken key, which the save refuses, and the next name change skips it as the answer is kept.
	let remoteCheck = 0
	let remoteTimer = null
	const checkRemotely = (element, derived, applied) => {
		if (!isTakenRemote) return
		const check = ++remoteCheck
		clearTimeout(remoteTimer)
		remoteTimer = setTimeout(async () => {
			// Also when an import (the XML editor, another version) replaced the element meanwhile
			const movedOn = () => check !== remoteCheck || element !== keyElement() || element.businessObject.id !== applied || !follows()
			try {
				for (let n = 1; n <= MAX_VARIANTS; n++) {
					const candidate = _variant(derived, n)
					if (candidate !== applied && !isFree(candidate, element)) continue
					const taken = await isTakenRemote(candidate)
					if (taken) takenOnServer.add(candidate)
					if (movedOn()) return
					if (taken) continue
					if (candidate !== applied) {
						writeId(element, candidate)
						applied = candidate
					}
					return
				}
			} catch {
				// The save checks the key on the server again
			}
		}, REMOTE_CHECK_DELAY_MS)
	}

	// The panel keeps showing an invalid value it was given until the model changes; when the id
	// already is the one from the name, nothing changes, so the field is given the id back
	const showIdAgain = (field, id) => {
		if (field?.tagName !== 'INPUT') return
		field.value = id
		field.dispatchEvent(new Event('input', { bubbles: true }))
	}

	const fillFromName = (element, field) => {
		if (isKeyFixed()) return
		const derived = xmlIdFromName(element.businessObject.name)
		const id = derived && freeVariant(derived, element)
		if (!id) return
		if (id === element.businessObject.id) {
			setFollows(true)
			showIdAgain(field, id)
			return
		}
		writeId(element, id)
		checkRemotely(element, derived, id)
	}

	// An id field left empty is filled from the name; one typed or pasted into again is the user's id
	let emptiedField = null
	const watchIdField = (container, selector, onlyWithoutSelection) => {
		if (typeof container?.addEventListener !== 'function') return
		const onInput = ({ target }) => {
			if (!target?.matches?.(selector)) return
			const isKeyField = !(onlyWithoutSelection && selection.get().length) && keyElement()
			emptiedField = isKeyField && _fieldValue(target) === '' ? target : null
		}
		// The panel takes a paste into an empty field without an input event
		const onPaste = ({ target }) => {
			if (target === emptiedField) emptiedField = null
		}
		const onFocusOut = ({ target }) => {
			if (!target || target !== emptiedField) return
			emptiedField = null
			// A panel field that holds an id again when it is left keeps it (the DMN canvas box shows
			// the current id again by the time it is left, so only the panel's input is read)
			if (target.tagName === 'INPUT' && _fieldValue(target) !== '') return
			const element = keyElement()
			if (element) fillFromName(element, target)
		}
		container.addEventListener('input', onInput)
		container.addEventListener('paste', onPaste)
		container.addEventListener('focusout', onFocusOut)
		eventBus.on('diagram.destroy', () => {
			container.removeEventListener('input', onInput)
			container.removeEventListener('paste', onPaste)
			container.removeEventListener('focusout', onFocusOut)
		})
	}
	watchIdField(propertiesPanelConfig?.parent, PANEL_ID_FIELD, true)
	watchIdField(canvas.getContainer?.(), CANVAS_ID_FIELD, false)
	const cancelRemoteCheck = () => {
		remoteCheck++
		clearTimeout(remoteTimer)
	}
	eventBus.on('diagram.destroy', cancelRemoteCheck)

	// An imported diagram (the XML editor, another version) whose id is not one its name gives was
	// given that id on purpose: it no longer follows the name. A name that gives no id says nothing,
	// as with a generated id before the first name.
	const isFromName = (id, derived) => {
		for (let n = 1; n <= MAX_VARIANTS; n++) {
			if (_variant(derived, n) === id) return true
		}
		return false
	}
	eventBus.on('import.done', () => {
		cancelRemoteCheck()
		const element = keyElement()
		if (!element || !follows()) return
		const derived = xmlIdFromName(element.businessObject.name)
		if (derived && !isFromName(element.businessObject.id, derived)) setFollows(false)
	})

	eventBus.on('commandStack.element.updateProperties.preExecute', ({ context }) => {
		const { element, properties } = context
		if (!properties || !_isKeyElement(element, canvas)) return
		const changesName = 'name' in properties
		const changesId = 'id' in properties
		if (writingOwnId) {
			context.idFromName = true
			context.idFollows = { before: follows(), after: true }
			return
		}
		if (changesId && !changesName) {
			// The same id again is no id of the user's: dmn-js sends its canvas box 300 ms after the
			// last keystroke, when it may already show the id filled from the name
			if (properties.id === element.businessObject.id) return
			// Kept on the command, so undo and redo can restore it
			context.idFollows = { before: follows(), after: false }
			return
		}
		if (!changesName || changesId || !follows()) return

		const derived = xmlIdFromName(properties.name)
		const id = derived && freeVariant(derived, element)
		if (!id || id === element.businessObject.id) return
		properties.id = id
		context.idFromName = true
		checkRemotely(element, derived, id)
	})

	// Undo and redo run the command again without asking; once the key is fixed, they keep it
	const keepFixedKey = ({ context }) => {
		if (!context?.idFromName || !isKeyFixed()) return
		delete context.properties?.id
		delete context.oldProperties?.id
		context.idFromName = false
	}
	eventBus.on('commandStack.element.updateProperties.revert', keepFixedKey)
	eventBus.on('commandStack.element.updateProperties.execute', keepFixedKey)

	// dmn-js redraws the definitions box on its DRD canvas only on import and when the box is left, so
	// an id changed elsewhere (the panel, or this module) would stay stale there; and a box showing
	// the old id would send it again when dmn-js commits the box 300 ms after the last keystroke.
	// Not while the user types in it.
	const showIdOnCanvas = element => {
		const box = injector.get('definitionPropertiesView', false)?.idElement
		if (!box || box.contains(document.activeElement)) return
		box.textContent = element.businessObject.id
	}
	const afterRun = (context, follows) => {
		if (context?.idFollows) setFollows(follows)
		if (context?.properties && 'id' in context.properties && _isKeyElement(context.element, canvas)) showIdOnCanvas(context.element)
	}

	// Executed fires for the first run and for redo, reverted for undo
	eventBus.on('commandStack.element.updateProperties.executed', ({ context }) => { afterRun(context, context?.idFollows?.after) })
	eventBus.on('commandStack.element.updateProperties.reverted', ({ context }) => { afterRun(context, context?.idFollows?.before) })
}

IdFollowsNameBehavior.$inject = ['eventBus', 'canvas', 'elementRegistry', 'selection', 'injector', 'config.idFollowsName', 'config.propertiesPanel']

/**
 * The config a modeler component passes for its tab. The id follows while the tab is a new diagram
 * the user can edit, whose id came from the name or was generated (tabElement.idFollowsName), and
 * whose key is not fixed yet: a first save fixes it as soon as it starts (tabElement.isSavingFirstTime),
 * and so does a deployment from the moment it starts (tabElement.isDeploying) and for good once it
 * worked, saved or not (tabElement.isDeployed).
 * setFollows emits the component's "set-id-follows-name" event (follows, tabElementIndex).
 * isKeyTaken(key, type, folderId) checks the stored diagrams the host has loaded,
 * isKeyTakenRemote(key, type, folderId) resolves whether the server has the key.
 */
export const idFollowsNameConfig = (props, emit, isKeyTaken = null, isKeyTakenRemote = null) => {
	const tab = () => props.tabElement
	const isKeyFixed = () => !!(tab()?.isSaved || tab()?.isSavingFirstTime || tab()?.isDeploying || tab()?.isDeployed)
	const canFollow = () => !props.readOnly && !isKeyFixed()
	return {
		follows: () => canFollow() && tab()?.idFollowsName === true,
		isKeyFixed,
		isTaken: id => !!isKeyTaken?.(id, tab()?.type, tab()?.folderId),
		isTakenRemote: isKeyTakenRemote ? id => isKeyTakenRemote(id, tab()?.type, tab()?.folderId) : null,
		setFollows: value => {
			if (!canFollow() || (tab()?.idFollowsName === true) === value) return
			emit('set-id-follows-name', value, props.tabElementIndex)
		},
	}
}

export default {
	__init__: ['idFollowsNameBehavior'],
	idFollowsNameBehavior: ['type', IdFollowsNameBehavior],
}
