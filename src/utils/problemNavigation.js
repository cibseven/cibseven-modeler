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
import { waitForElement } from './domUtils.js'

/** Lint rules about one property, and the properties panel entry of that property. */
export const RULE_FIELDS = {
	'camunda-compat/history-time-to-live': 'historyTimeToLive',
}

/** Engine parse errors about one property, by the engine's error code. */
export const ENGINE_ERROR_FIELDS = {
	'ENGINE-12018': 'historyTimeToLive',
}

const ENGINE_ERROR_CODE = /ENGINE-\d+/g

const CAMUNDA_NS = 'http://camunda.org/schema/1.0/bpmn'

/** The panel entry an engine error message is about, if its code names one. */
const fieldOfEngineMessage = message => (String(message ?? '').match(ENGINE_ERROR_CODE) ?? [])
	.map(code => ENGINE_ERROR_FIELDS[code])
	.find(Boolean) ?? null

/**
 * The engine's error body: the object itself from engine-rest, or the JSON the webclient
 * wraps into the text of its own error.
 */
const engineErrorBody = error => {
	const data = error?.response?.data
	if (data?.details) return data
	const text = String(data?.params?.[0] ?? data?.message ?? '')
	const start = text.indexOf('{'), end = text.lastIndexOf('}')
	if (start === -1 || end <= start) return null
	try {
		return JSON.parse(text.slice(start, end + 1))
	} catch {
		return null
	}
}

/** The first executable process of the model without a history time to live. */
const processWithoutTimeToLive = xml => {
	const doc = new DOMParser().parseFromString(xml ?? '', 'text/xml')
	return [...doc.querySelectorAll('*|process')]
		.find(p => p.getAttribute('isExecutable')?.toLowerCase() === 'true' && !p.getAttributeNS(CAMUNDA_NS, 'historyTimeToLive')?.trim())
		?.getAttribute('id') ?? null
}

/**
 * The element of the deployed model a failed deployment names, and the field if the error is
 * about one: `{ elementId, field }`, or null. Only the errors of `resourceName` count, the
 * other resources of the deployment are not on the canvas. `xml` is the deployed model.
 */
export function deployProblem(error, resourceName, xml) {
	// The webclient answers a missing history time to live with an error of its own, which names
	// no element: the process is the one of the model without it
	if (error?.response?.data?.type === 'InvalidValueHistoryTimeToLive') {
		const processId = processWithoutTimeToLive(xml)
		return processId ? { elementId: processId, field: 'historyTimeToLive' } : null
	}
	const details = engineErrorBody(error)?.details
	const errors = details?.[resourceName]?.errors ?? []
	const located = errors.find(e => e?.mainElementId)
	if (!located) return null
	return { elementId: located.mainElementId, field: fieldOfEngineMessage(located.message) }
}

/** The middle of an element: of its bounds for a shape, of its waypoints for a connection. */
export function elementCenter(element) {
	if (!element.waypoints?.length) return { x: element.x + element.width / 2, y: element.y + element.height / 2 }
	const xs = element.waypoints.map(p => p.x), ys = element.waypoints.map(p => p.y)
	return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }
}

/** The latest navigation per modeler: a field focus still waiting gives way to a newer one. */
const navigations = new WeakMap()

/** An element by id; a process in a collaboration is found through its participant. */
const findElement = (elementRegistry, id) => elementRegistry.get(id)
	?? elementRegistry.find(e => e.businessObject?.processRef?.id === id)
	?? null

/**
 * Takes the user to a problem: shows the element's diagram, selects the element and, if the
 * problem is about a field, opens its group in the properties panel and focuses it.
 * Without an element of that id, the problem is shown on `ownerId`, the element that lists it.
 * `openPanel` makes the properties panel visible and returns false if it cannot, `moveView` brings
 * the element into view. Returns false, and changes nothing, if the diagram has neither element or
 * the panel cannot be shown.
 */
export function showElementProblem(modeler, { elementId, ownerId, field } = {}, { openPanel, moveView, panelContainer } = {}) {
	const elementRegistry = modeler.get('elementRegistry')
	const element = [elementId, ownerId].filter(Boolean).map(id => findElement(elementRegistry, id)).find(Boolean)
	if (!element) return false
	if (openPanel?.() === false) return false
	const navigation = (navigations.get(modeler) ?? 0) + 1
	navigations.set(modeler, navigation)

	// A field still focused commits on blur, and the panel would then show that field's element
	// again: let it commit before the selection changes
	if (panelContainer?.contains(document.activeElement)) document.activeElement.blur()
	const canvas = modeler.get('canvas')
	const root = canvas.findRoot(element)
	if (root && root !== canvas.getRootElement()) canvas.setRootElement(root)

	// The panel shows the diagram's root when nothing is selected
	if (element === root) {
		modeler.get('selection').select(null)
	} else {
		modeler.get('selection').select(element)
		moveView?.(element)
	}
	if (field) focusField(modeler, field, panelContainer, navigation)
	return true
}

/**
 * The panel renders a new selection after the event that announces it, and an entry only
 * reacts to `showEntry` once rendered: wait for the render, then for the entry.
 */
const focusField = async (modeler, field, panelContainer, navigation) => {
	await new Promise(resolve => setTimeout(resolve))
	if (panelContainer) await waitForElement(panelContainer, `[data-entry-id="${field}"]`)
	if (navigations.get(modeler) !== navigation) return
	modeler.get('eventBus').fire('propertiesPanel.showEntry', { id: field })
}

/** The problem a clicked lint entry is about: its element and, for some rules, the field. */
export function lintProblemOf(target) {
	const entry = target?.closest?.('li[data-rule]')
	const owner = entry?.closest('[data-container-id]')
	if (!entry || !owner) return null
	// Problems of elements not on the canvas are listed on the root or the pool, with their own id
	const actualId = entry.querySelector('.bjsl-id-hint code')?.textContent?.trim()
	return {
		elementId: actualId || owner.dataset.containerId,
		ownerId: owner.dataset.containerId,
		field: RULE_FIELDS[entry.dataset.rule] ?? null,
	}
}

/**
 * The lint plugin lists the problems as text in a list that opens on hover. Make each problem a
 * button and the marker a button too, so that the list opens on focus as well (see the styles).
 */
export function makeLintProblemsActionable(container, label) {
	container?.querySelectorAll('.bjsl-overlay').forEach(overlay => {
		const icon = overlay.querySelector('.bjsl-icon')
		if (icon) {
			if (!icon.hasAttribute('tabindex')) {
				icon.setAttribute('tabindex', '0')
				icon.setAttribute('role', 'button')
				icon.setAttribute('aria-expanded', 'false')
				icon.querySelectorAll('svg').forEach(svg => svg.setAttribute('aria-hidden', 'true'))
			}
			icon.setAttribute('aria-label', label)
		}
		overlay.querySelectorAll('li[data-rule] span.message').forEach(message => {
			const button = document.createElement('button')
			button.type = 'button'
			button.className = 'message bjsl-goto'
			button.textContent = message.textContent
			message.replaceWith(button)
		})
	})
}

/** The marker says whether its list is open: it is while the focus is in the overlay. */
const onFocusChange = event => {
	const overlay = event.target?.closest?.('.bjsl-overlay')
	if (!overlay) return
	const open = event.type === 'focusin' || overlay.contains(event.relatedTarget)
	overlay.querySelector('.bjsl-icon[role="button"]')?.setAttribute('aria-expanded', String(open))
}

/** A mouse press does not focus the marker or a problem: the list would stay open after the click. */
const onMouseDown = event => {
	if (event.target?.closest?.('.bjsl-icon[role="button"], .bjsl-goto')) event.preventDefault()
}

/** Enter or Space on the marker moves into its list. */
const onMarkerKey = event => {
	if (event.key !== 'Enter' && event.key !== ' ') return
	const icon = event.target?.closest?.('.bjsl-icon[role="button"]')
	const first = icon?.closest('.bjsl-overlay')?.querySelector('.bjsl-goto')
	if (!first) return
	event.preventDefault()
	first.focus()
}

/**
 * Lets the user go from a lint problem to its element: `onProblem` gets the problem of a clicked
 * entry, `getLabel` gives the marker's label in the current language. Returns the function that
 * removes the listeners again.
 */
export function installLintProblemNavigation(modeler, onProblem, getLabel) {
	const container = modeler.get('canvas').getContainer()
	const eventBus = modeler.get('eventBus')

	const onCompleted = () => makeLintProblemsActionable(container, getLabel())
	const onClick = event => {
		if (!event.target?.closest?.('.bjsl-goto')) return
		const problem = lintProblemOf(event.target)
		if (problem) onProblem(problem)
	}

	eventBus.on('linting.completed', onCompleted)
	container.addEventListener('click', onClick)
	container.addEventListener('focusin', onFocusChange)
	container.addEventListener('focusout', onFocusChange)
	container.addEventListener('keydown', onMarkerKey)
	container.addEventListener('mousedown', onMouseDown)
	return () => {
		eventBus.off('linting.completed', onCompleted)
		container.removeEventListener('click', onClick)
		container.removeEventListener('focusin', onFocusChange)
		container.removeEventListener('focusout', onFocusChange)
		container.removeEventListener('keydown', onMarkerKey)
		container.removeEventListener('mousedown', onMouseDown)
	}
}
