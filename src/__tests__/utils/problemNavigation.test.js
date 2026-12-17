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
import { describe, it, expect, vi, afterEach } from 'vitest'
import {
	deployProblem, showElementProblem, findProblemElement, lintProblemOf, makeLintProblemsActionable, installLintProblemNavigation
} from '../../utils/problemNavigation.js'

// What the webclient answers for a model the engine cannot parse: the engine's body as text in its
// own error (the engine misspells the list key)
const refusal = (resource, errors) => ({ response: { data: { type: 'SystemException', params: [
	`Some unexpected technical problem occured: ${JSON.stringify({
		type: 'ParseException',
		message: 'ENGINE-09005 Could not parse BPMN process.',
		details: { [resource]: { errors, warnings: [] } }
	})}`
] } } })
const SERVICE_TASK_MESSAGE = "One of the attributes 'class', 'delegateExpression', 'type', or 'expression' is mandatory on serviceTask."

// The markup bpmn-js-bpmnlint renders, inside the overlay container of diagram-js
const overlay = (ownerId, entries) => `
	<div class="djs-overlays" data-container-id="${ownerId}">
		<div class="djs-overlay">
			<div class="bjsl-overlay bjsl-issues-top-right">
				<div class="bjsl-icon bjsl-icon-error"><svg></svg></div>
				<div class="bjsl-dropdown"><div class="bjsl-dropdown-content"><div class="bjsl-issues">
					<div class="bjsl-current-element-issues"><ul>${entries}</ul></div>
				</div></div></div>
			</div>
		</div>
	</div>`
const entry = (rule, message, actualId) => `
	<li class="error" data-rule="${rule}">
		<span class="icon"></span>
		<span class="message">${message}</span>
		<span class="rule">(<a href="#">${rule}</a>)</span>
		${actualId ? `<span class="bjsl-id-hint"><code>${actualId}</code></span>` : ''}
	</li>`

const container = html => {
	const div = document.createElement('div')
	div.innerHTML = html
	document.body.appendChild(div)
	return div
}

/** A bpmn-js modeler reduced to the services the navigation uses. */
const fakeModeler = ({ elements = [], root, viewing = root, containerEl } = {}) => {
	const handlers = {}
	let currentRoot = viewing
	const services = {
		elementRegistry: {
			get: id => elements.find(e => e.id === id),
			find: fn => elements.find(fn),
		},
		canvas: {
			getRootElement: () => currentRoot,
			// Like diagram-js: opens the diagram the element is on
			scrollToElement: vi.fn(el => { currentRoot = el.root ?? root }),
			getContainer: () => containerEl,
			focus: vi.fn(),
		},
		selection: { select: vi.fn() },
		eventBus: {
			fire: vi.fn(),
			on: vi.fn((name, fn) => { handlers[name] = fn }),
			off: vi.fn(name => { delete handlers[name] }),
		},
	}
	return { get: name => services[name], services, handlers }
}

afterEach(() => {
	document.body.innerHTML = ''
})

describe('deployProblem', () => {
	it('takes the elements the engine names, in its order and once, from the error the webclient passes on', () => {
		const error = refusal('order.bpmn', [
			{ message: 'No script source', mainElementId: null },
			{ message: SERVICE_TASK_MESSAGE, mainElementId: 'Task_1' },
			{ message: SERVICE_TASK_MESSAGE, mainElementId: 'Task_2' },
			{ message: SERVICE_TASK_MESSAGE, mainElementId: 'Task_1' },
		])

		expect(deployProblem(error, 'order.bpmn')).toEqual({ elementIds: ['Task_1', 'Task_2'], field: null })
	})

	it('keeps an element that is not on the canvas, such as a signal without a name, for the caller to skip', () => {
		// As the engine answers it: the signal comes first, the start event that refers to it second
		const error = refusal('order.bpmn', [
			{ message: "signal with id 'Sig1' has no name", mainElementId: 'Sig1' },
			{ message: "Could not find signal with id 'Sig1'", mainElementId: 'SigStart' },
		])

		expect(deployProblem(error, 'order.bpmn')).toEqual({ elementIds: ['Sig1', 'SigStart'], field: null })
	})

	it('ignores the errors of the other resources of the deployment', () => {
		const error = refusal('other.bpmn', [{ message: SERVICE_TASK_MESSAGE, mainElementId: 'Other' }])

		expect(deployProblem(error, 'order.bpmn')).toBeNull()
	})

	it('has nothing to show when the engine names no element', () => {
		const error = refusal('order.bpmn', [{ message: 'No script source', mainElementId: null }])

		expect(deployProblem(error, 'order.bpmn')).toBeNull()
	})

	describe('the webclient\'s own error for a missing history time to live', () => {
		const error = { response: { data: { type: 'InvalidValueHistoryTimeToLive', params: ['A history time to live is required'] } } }
		const model = processes => `<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn">${processes}</bpmn:definitions>`

		it('points to the executable process without one', () => {
			const xml = model('<bpmn:process id="Done" isExecutable="true" camunda:historyTimeToLive="30"/>' +
				'<bpmn:process id="Draft" isExecutable="false"/>' +
				'<bpmn:process id="Order" isExecutable="true"/>')

			expect(deployProblem(error, 'order.bpmn', xml)).toEqual({ elementIds: ['Order'], field: 'historyTimeToLive' })
		})

		it('counts an empty value as missing', () => {
			const xml = model('<bpmn:process id="Order" isExecutable="true" camunda:historyTimeToLive=" "/>')

			expect(deployProblem(error, 'order.bpmn', xml)).toEqual({ elementIds: ['Order'], field: 'historyTimeToLive' })
		})

		it('has nothing to show when every process has one', () => {
			const xml = model('<bpmn:process id="Order" isExecutable="true" camunda:historyTimeToLive="30"/>')

			expect(deployProblem(error, 'order.bpmn', xml)).toBeNull()
			expect(deployProblem(error, 'order.bpmn', undefined)).toBeNull()
		})
	})

	it.each([
		['no response', new Error('Network Error')],
		['text without JSON', { response: { data: { message: 'Forbidden' } } }],
		['broken JSON', { response: { data: { params: ['{"type": broken}'] } } }],
	])('has nothing to show for %s', (_, error) => {
		expect(deployProblem(error, 'order.bpmn')).toBeNull()
	})
})

describe('showElementProblem', () => {
	const root = { id: 'Process_1' }
	const task = { id: 'Task_1', businessObject: {} }

	it('does nothing for an element the diagram does not have', () => {
		const modeler = fakeModeler({ elements: [task], root })
		const openPanel = vi.fn()

		expect(showElementProblem(modeler, { elementId: 'Missing' }, { openPanel })).toBeNull()
		expect(openPanel).not.toHaveBeenCalled()
		expect(modeler.services.selection.select).not.toHaveBeenCalled()
	})

	it('opens the panel, brings the element into view and selects it', () => {
		const modeler = fakeModeler({ elements: [root, task], root })
		const openPanel = vi.fn()

		expect(showElementProblem(modeler, { elementId: 'Task_1' }, { openPanel })).toBe(task)
		expect(openPanel).toHaveBeenCalled()
		expect(modeler.services.canvas.scrollToElement).toHaveBeenCalledWith(task)
		expect(modeler.services.selection.select).toHaveBeenCalledWith(task)
	})

	it('gives the diagram the focus for a problem without a field, which closes the lint list it came from', () => {
		const modeler = fakeModeler({ elements: [root, task], root })

		showElementProblem(modeler, { elementId: 'Task_1' })

		expect(modeler.services.canvas.focus).toHaveBeenCalled()
	})

	it('goes to the first named element the diagram has', () => {
		const modeler = fakeModeler({ elements: [root, task], root })
		const openPanel = vi.fn()

		expect(showElementProblem(modeler, { elementIds: ['Signal_1', 'Task_1'] }, { openPanel })).toBe(task)
		expect(modeler.services.selection.select).toHaveBeenCalledWith(task)
	})

	it('changes nothing when the panel cannot be shown', () => {
		const modeler = fakeModeler({ elements: [root, task], root })
		const panel = container('<input>')
		panel.querySelector('input').focus()

		expect(showElementProblem(modeler, { elementId: 'Task_1', field: 'name' }, { openPanel: () => false, panelContainer: panel })).toBeNull()
		expect(modeler.services.selection.select).not.toHaveBeenCalled()
		expect(modeler.services.canvas.scrollToElement).not.toHaveBeenCalled()
		expect(document.activeElement).toBe(panel.querySelector('input'))
	})

	it('clears the selection for the diagram root, which the panel then shows', () => {
		const plane = { id: 'Sub_1_plane' }
		const modeler = fakeModeler({ elements: [root], root, viewing: plane })

		showElementProblem(modeler, { elementId: 'Process_1' })

		expect(modeler.services.canvas.scrollToElement).toHaveBeenCalledWith(root)
		expect(modeler.services.selection.select).toHaveBeenCalledWith(null)
	})

	it('finds a process of a collaboration through its participant', () => {
		const participant = { id: 'Pool_1', businessObject: { processRef: { id: 'Process_1' } } }
		const collaboration = { id: 'Collaboration_1', businessObject: {} }
		const modeler = fakeModeler({ elements: [collaboration, participant], root: collaboration })

		showElementProblem(modeler, { elementId: 'Process_1' })

		expect(modeler.services.selection.select).toHaveBeenCalledWith(participant)
	})

	it('falls back to the element that lists the problem', () => {
		const modeler = fakeModeler({ elements: [root, task], root })

		showElementProblem(modeler, { elementId: 'Message_1', ownerId: 'Task_1' })

		expect(modeler.services.selection.select).toHaveBeenCalledWith(task)
	})

	it('selects an element inside a collapsed sub process once its diagram is open', () => {
		const plane = { id: 'Sub_1_plane' }
		const inner = { id: 'Inner_1', businessObject: {}, root: plane }
		const modeler = fakeModeler({ elements: [root, inner], root })

		showElementProblem(modeler, { elementId: 'Inner_1' })

		expect(modeler.services.canvas.scrollToElement).toHaveBeenCalledWith(inner)
		expect(modeler.services.selection.select).toHaveBeenCalledWith(inner)
	})

	it('lets a focused panel field commit before the selection changes', () => {
		const modeler = fakeModeler({ elements: [root, task], root })
		const panel = container('<input name="historyTimeToLive">')
		const input = panel.querySelector('input')
		input.focus()
		const order = []
		input.addEventListener('blur', () => order.push('blur'))
		modeler.services.selection.select.mockImplementation(() => order.push('select'))

		showElementProblem(modeler, { elementId: 'Task_1' }, { panelContainer: panel })

		expect(order).toEqual(['blur', 'select'])
	})

	it('leaves the focus alone when it is outside the panel', () => {
		const modeler = fakeModeler({ elements: [root, task], root })
		const panel = container('')
		const outside = container('<button>elsewhere</button>').querySelector('button')
		outside.focus()

		showElementProblem(modeler, { elementId: 'Task_1' }, { panelContainer: panel })

		expect(document.activeElement).toBe(outside)
	})

	it('focuses the field once the panel has rendered its entry', async () => {
		const modeler = fakeModeler({ elements: [root], root })
		const panel = container('')

		showElementProblem(modeler, { elementId: 'Process_1', field: 'historyTimeToLive' }, { panelContainer: panel })
		await new Promise(resolve => setTimeout(resolve))
		expect(modeler.services.eventBus.fire).not.toHaveBeenCalled()

		panel.innerHTML = '<div data-entry-id="historyTimeToLive"></div>'

		await vi.waitFor(() => expect(modeler.services.eventBus.fire)
			.toHaveBeenCalledWith('propertiesPanel.showEntry', { id: 'historyTimeToLive' }))
		expect(modeler.services.canvas.focus).not.toHaveBeenCalled()
	})

	it('asks the panel for the field without waiting when it has no container to watch', async () => {
		const modeler = fakeModeler({ elements: [root], root })

		showElementProblem(modeler, { elementId: 'Process_1', field: 'historyTimeToLive' })

		await vi.waitFor(() => expect(modeler.services.eventBus.fire)
			.toHaveBeenCalledWith('propertiesPanel.showEntry', { id: 'historyTimeToLive' }))
	})
})

describe('findProblemElement', () => {
	const root = { id: 'Process_1' }
	const task = { id: 'Task_1', businessObject: {} }

	it('takes the first of the named elements on the canvas, then the element, then the one listing it', () => {
		const modeler = fakeModeler({ elements: [root, task], root })

		expect(findProblemElement(modeler, { elementIds: ['Signal_1', 'Task_1', 'Process_1'] })).toBe(task)
		expect(findProblemElement(modeler, { elementId: 'Message_1', ownerId: 'Process_1' })).toBe(root)
	})

	it('is nothing when the diagram has none of them', () => {
		const modeler = fakeModeler({ elements: [root], root })

		expect(findProblemElement(modeler, { elementIds: ['Signal_1'] })).toBeNull()
		expect(findProblemElement(modeler)).toBeNull()
	})
})

describe('lintProblemOf', () => {
	it('names the element that lists the problem, and the field of the rule', () => {
		const el = container(overlay('Process_1', entry('camunda-compat/history-time-to-live', 'Process is missing a TTL')))

		expect(lintProblemOf(el.querySelector('.message'))).toEqual({
			elementId: 'Process_1', ownerId: 'Process_1', field: 'historyTimeToLive'
		})
	})

	it('names the element a problem listed on its pool belongs to', () => {
		const el = container(overlay('Pool_1', entry('end-event-required', 'Process is missing end event', 'Process_1')))

		expect(lintProblemOf(el.querySelector('.message'))).toEqual({ elementId: 'Process_1', ownerId: 'Pool_1', field: null })
	})

	it('is nothing outside a problem entry', () => {
		const el = container(overlay('Task_1', entry('no-disconnected', 'Element is not connected')))

		expect(lintProblemOf(el.querySelector('.bjsl-icon'))).toBeNull()
		expect(lintProblemOf(null)).toBeNull()
	})
})

describe('makeLintProblemsActionable', () => {
	it('makes the marker a button for its list and each problem a button', () => {
		const el = container(overlay('Task_1', entry('no-disconnected', 'Element is not connected') + entry('label-required', 'Element is missing label')))

		makeLintProblemsActionable(el, 'Problems with this element')

		const icon = el.querySelector('.bjsl-icon')
		expect(icon.getAttribute('tabindex')).toBe('0')
		expect(icon.getAttribute('role')).toBe('button')
		expect(icon.getAttribute('aria-expanded')).toBe('false')
		expect(icon.getAttribute('aria-label')).toBe('Problems with this element')
		expect(icon.querySelector('svg').getAttribute('aria-hidden')).toBe('true')
		const buttons = [...el.querySelectorAll('button.bjsl-goto')]
		expect(buttons.map(b => b.textContent)).toEqual(['Element is not connected', 'Element is missing label'])
		expect(buttons.every(b => b.type === 'button')).toBe(true)
		expect(el.querySelector('span.message')).toBeNull()
	})

	it('leaves problems that are already buttons alone, and updates the label', () => {
		const el = container(overlay('Task_1', entry('no-disconnected', 'Element is not connected')))

		makeLintProblemsActionable(el, 'Problems with this element')
		makeLintProblemsActionable(el, 'Probleme mit diesem Element')

		expect(el.querySelectorAll('button.bjsl-goto')).toHaveLength(1)
		expect(el.querySelector('.bjsl-icon').getAttribute('aria-label')).toBe('Probleme mit diesem Element')
	})

	it('accepts a missing container', () => {
		expect(() => makeLintProblemsActionable(null, 'label')).not.toThrow()
	})
})

describe('installLintProblemNavigation', () => {
	it('turns new problems into buttons and reports the problem of a clicked one', () => {
		const el = container(overlay('Task_1', entry('no-disconnected', 'Element is not connected')))
		const modeler = fakeModeler({ containerEl: el })
		const onProblem = vi.fn()

		installLintProblemNavigation(modeler, onProblem, () => 'Problems')
		modeler.handlers['linting.completed']()
		el.querySelector('.bjsl-goto').click()

		expect(onProblem).toHaveBeenCalledWith({ elementId: 'Task_1', ownerId: 'Task_1', field: null })
	})

	it('ignores clicks outside a problem, such as on the rule link', () => {
		const el = container(overlay('Task_1', entry('no-disconnected', 'Element is not connected')))
		const modeler = fakeModeler({ containerEl: el })
		const onProblem = vi.fn()

		installLintProblemNavigation(modeler, onProblem, () => 'Problems')
		modeler.handlers['linting.completed']()
		el.querySelector('.rule a').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
		el.querySelector('.bjsl-icon').click()

		expect(onProblem).not.toHaveBeenCalled()
	})

	it('labels the markers in the language current at each lint run', () => {
		const el = container(overlay('Task_1', entry('no-disconnected', 'Element is not connected')))
		const modeler = fakeModeler({ containerEl: el })
		let language = 'Problems with this element'

		installLintProblemNavigation(modeler, vi.fn(), () => language)
		modeler.handlers['linting.completed']()
		language = 'Probleme mit diesem Element'
		modeler.handlers['linting.completed']()

		expect(el.querySelector('.bjsl-icon').getAttribute('aria-label')).toBe('Probleme mit diesem Element')
	})

	it('says the list is open while the focus is in it', () => {
		const el = container(overlay('Task_1', entry('no-disconnected', 'Element is not connected')))
		const outside = container('<button>elsewhere</button>').querySelector('button')
		const modeler = fakeModeler({ containerEl: el })
		installLintProblemNavigation(modeler, vi.fn(), () => 'Problems')
		modeler.handlers['linting.completed']()
		const icon = el.querySelector('.bjsl-icon')

		icon.focus()
		expect(icon.getAttribute('aria-expanded')).toBe('true')
		el.querySelector('.bjsl-goto').focus()
		expect(icon.getAttribute('aria-expanded')).toBe('true')
		outside.focus()
		expect(icon.getAttribute('aria-expanded')).toBe('false')
	})

	it.each(['Enter', ' '])('moves from the marker into its list on %j', key => {
		const el = container(overlay('Task_1', entry('no-disconnected', 'Element is not connected')))
		const modeler = fakeModeler({ containerEl: el })
		installLintProblemNavigation(modeler, vi.fn(), () => 'Problems')
		modeler.handlers['linting.completed']()
		const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })

		el.querySelector('.bjsl-icon').dispatchEvent(event)

		expect(document.activeElement).toBe(el.querySelector('.bjsl-goto'))
		expect(event.defaultPrevented).toBe(true)
	})

	it('keeps a mouse press from focusing the marker or a problem, so the list closes after the click', () => {
		const el = container(overlay('Task_1', entry('no-disconnected', 'Element is not connected')))
		const modeler = fakeModeler({ containerEl: el })
		installLintProblemNavigation(modeler, vi.fn(), () => 'Problems')
		modeler.handlers['linting.completed']()
		const press = target => {
			const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
			target.dispatchEvent(event)
			return event.defaultPrevented
		}

		expect(press(el.querySelector('.bjsl-icon'))).toBe(true)
		expect(press(el.querySelector('.bjsl-goto'))).toBe(true)
		expect(press(el.querySelector('.rule a'))).toBe(false)
	})

	it('leaves other keys, and keys outside a marker, alone', () => {
		const el = container(overlay('Task_1', entry('no-disconnected', 'Element is not connected')))
		const modeler = fakeModeler({ containerEl: el })
		installLintProblemNavigation(modeler, vi.fn(), () => 'Problems')
		modeler.handlers['linting.completed']()
		const icon = el.querySelector('.bjsl-icon')
		icon.focus()

		icon.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
		el.querySelector('.bjsl-goto').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
		el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))

		expect(document.activeElement).toBe(icon)
	})

	it('removes its listeners again', () => {
		const el = container(overlay('Task_1', entry('no-disconnected', 'Element is not connected')))
		const modeler = fakeModeler({ containerEl: el })
		const onProblem = vi.fn()

		const stop = installLintProblemNavigation(modeler, onProblem, () => 'Problems')
		modeler.handlers['linting.completed']()
		stop()
		el.querySelector('.bjsl-goto').click()
		el.querySelector('.bjsl-icon').focus()
		el.querySelector('.bjsl-icon').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
		const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
		el.querySelector('.bjsl-goto').dispatchEvent(press)

		expect(press.defaultPrevented).toBe(false)
		expect(modeler.services.eventBus.off).toHaveBeenCalledWith('linting.completed', expect.any(Function))
		expect(onProblem).not.toHaveBeenCalled()
		expect(el.querySelector('.bjsl-icon').getAttribute('aria-expanded')).toBe('false')
		expect(document.activeElement).toBe(el.querySelector('.bjsl-icon'))
	})
})
