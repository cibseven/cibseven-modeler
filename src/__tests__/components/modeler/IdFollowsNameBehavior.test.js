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
import Diagram from 'diagram-js/lib/Diagram'
import SelectionModule from 'diagram-js/lib/features/selection'
import CommandModule from 'diagram-js/lib/command'
import { TextFieldEntry } from '@bpmn-io/properties-panel'
// The build of the panel's own preact that its hooks resolve to under Vitest; another build would
// be a second preact instance, and the panel's hooks would fail outside its renderer
import { render, h } from '@bpmn-io/properties-panel/preact/dist/preact.js'
import IdFollowsNameModule, { IdFollowsNameBehavior, idFollowsNameConfig, REMOTE_CHECK_DELAY_MS } from '../../../components/modeler/behaviors/IdFollowsNameBehavior.js'

/**
 * A stand-in for the update-properties handler of bpmn-js and dmn-js: sets the properties, keeps the
 * old ones for undo, and moves the element to its new id in the registry, as they do.
 */
function UpdatePropertiesHandler(elementRegistry) {
    this._elementRegistry = elementRegistry
}
UpdatePropertiesHandler.$inject = ['elementRegistry']
UpdatePropertiesHandler.prototype.execute = function (context) {
    const { element, properties } = context
    const businessObject = element.businessObject
    context.oldProperties = Object.fromEntries(Object.keys(properties).map(key => [key, businessObject[key]]))
    // Only a different id moves the element, as their isIdChange() decides
    const idChanges = 'id' in properties && properties.id !== businessObject.id
    Object.assign(businessObject, properties)
    if (idChanges) this._elementRegistry.updateId(element, properties.id)
    return []
}
UpdatePropertiesHandler.prototype.revert = function (context) {
    const { element, properties, oldProperties } = context
    const idChanges = 'id' in properties && oldProperties.id !== element.businessObject.id
    Object.assign(element.businessObject, oldProperties)
    if (idChanges) this._elementRegistry.updateId(element, oldProperties.id)
    return []
}

// The modeling service of bpmn-js and dmn-js, as far as the behavior uses it
function Modeling(commandStack) {
    this.updateProperties = (element, properties) => commandStack.execute('element.updateProperties', { element, properties })
}
Modeling.$inject = ['commandStack']
const ModelingModule = { modeling: ['type', Modeling] }

const SVG = 'http://www.w3.org/2000/svg'

const fireInput = (field, value) => {
    if ('value' in field) field.value = value
    else field.textContent = value
    field.dispatchEvent(new Event('input', { bubbles: true }))
}
const leave = field => field.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))

const diagrams = []
afterEach(() => {
    diagrams.splice(0).forEach(diagram => diagram.destroy())
    vi.useRealTimers()
})

/**
 * The behavior in a real diagram-js modeler with its command stack, a root process (or DMN
 * definitions), the properties panel's id and name fields, and the definitions box of the DMN canvas.
 * The tab starts as a new diagram whose id follows its name; setFollows switches that as the host does.
 */
const setup = ({ type = 'bpmn:Process', id = 'Process_abc', name, assignedIds = {}, followsAtStart = true, keyFixed = false, isTaken = () => false, isTakenRemote = null } = {}) => {
    const state = { follows: followsAtStart, keyFixed }
    const setFollows = vi.fn(value => { state.follows = value })
    const panel = document.createElement('div')
    panel.innerHTML = '<div data-entry-id="name"><input name="name"></div><div data-entry-id="id"><input name="id"></div>'
    const container = document.createElement('div')
    document.body.appendChild(container)
    const config = {
        follows: () => state.follows && !state.keyFixed,
        isKeyFixed: () => state.keyFixed,
        isTaken,
        isTakenRemote,
        setFollows,
    }
    // The DRD editor of dmn-js has the view of its definitions box, bpmn-js has none
    const definitionPropertiesView = { idElement: null }
    const modules = [CommandModule, SelectionModule, ModelingModule, IdFollowsNameModule]
    if (type === 'dmn:Definitions') modules.push({ definitionPropertiesView: ['value', definitionPropertiesView] })
    const diagram = new Diagram({ canvas: { container }, modules, idFollowsName: config, propertiesPanel: { parent: panel } })
    diagrams.push(diagram)
    const businessObject = { $type: type, id, name, $model: { ids: { assigned: key => assignedIds[key] ?? false } } }
    const root = { id, businessObject }
    diagram.get('canvas').setRootElement(root)
    diagram.get('commandStack').registerHandler('element.updateProperties', UpdatePropertiesHandler)
    // The definitions box dmn-js draws on the DRD canvas
    const canvasBox = document.createElement('div')
    canvasBox.innerHTML = `<div class="dmn-definitions-name" contenteditable="true">${name ?? ''}</div><div class="dmn-definitions-id" contenteditable="true">${id}</div>`
    diagram.get('canvas').getContainer().appendChild(canvasBox)
    definitionPropertiesView.idElement = canvasBox.querySelector('.dmn-definitions-id')

    const commandStack = diagram.get('commandStack')
    const update = properties => commandStack.execute('element.updateProperties', { element: root, properties })
    const addElement = elementId => {
        // Inside the root, as diagram-js only selects elements of the root it shows
        const element = { id: elementId, parent: root, businessObject: { $type: 'bpmn:Task', id: elementId } }
        diagram.get('elementRegistry').add(element, document.createElementNS(SVG, 'g'))
        return element
    }
    const panelField = fieldName => panel.querySelector(`[name="${fieldName}"]`)
    const canvasIdBox = () => canvasBox.querySelector('.dmn-definitions-id')
    return { diagram, root, businessObject, state, setFollows, commandStack, update, addElement, panelField, canvasIdBox, panel }
}

describe('IdFollowsNameBehavior', () => {
    it('is a diagram-js module that starts with the modeler', () => {
        const { diagram } = setup()
        expect(IdFollowsNameModule.__init__).toEqual(['idFollowsNameBehavior'])
        expect(diagram.get('idFollowsNameBehavior')).toBeInstanceOf(IdFollowsNameBehavior)
    })

    describe('the id following the name', () => {
        // In the same command, so one undo restores name and id together
        it('changes the id with the process name, and undo and redo restore both', () => {
            const { businessObject, commandStack, update } = setup()
            update({ name: 'Invoice approval (DE)' })
            expect(businessObject).toMatchObject({ name: 'Invoice approval (DE)', id: 'Invoice_approval_DE' })
            commandStack.undo()
            expect(businessObject).toMatchObject({ name: undefined, id: 'Process_abc' })
            commandStack.redo()
            expect(businessObject).toMatchObject({ name: 'Invoice approval (DE)', id: 'Invoice_approval_DE' })
        })

        it('does the same for the definitions of a DMN diagram', () => {
            const { businessObject, update } = setup({ type: 'dmn:Definitions', id: 'Dmn_abc' })
            update({ name: 'Credit check' })
            expect(businessObject.id).toBe('Credit_check')
        })

        it('leaves the id alone once the diagram no longer follows its name', () => {
            const { businessObject, update } = setup({ followsAtStart: false })
            update({ name: 'Invoice' })
            expect(businessObject.id).toBe('Process_abc')
        })

        it('keeps an id given together with the name', () => {
            const { businessObject, update, setFollows } = setup()
            update({ name: 'Invoice', id: 'chosen' })
            expect(businessObject.id).toBe('chosen')
            expect(setFollows).not.toHaveBeenCalled()
        })

        it('ignores changes of other properties and of other elements', () => {
            const { businessObject, commandStack, addElement, setFollows } = setup()
            commandStack.execute('element.updateProperties', { element: businessObject.$parent ?? { id: 'x', businessObject: {} }, properties: {} })
            const task = addElement('Task_1')
            commandStack.execute('element.updateProperties', { element: task, properties: { name: 'Check invoice' } })
            commandStack.execute('element.updateProperties', { element: task, properties: { id: 'Task_2' } })
            expect(task.businessObject.id).toBe('Task_2')
            expect(businessObject.id).toBe('Process_abc')
            expect(setFollows).not.toHaveBeenCalled()
        })

        // A diagram with pools has a collaboration as its key, which this does not change
        it('leaves a collaboration root alone', () => {
            const { businessObject, update } = setup({ type: 'bpmn:Collaboration', id: 'Collaboration_1' })
            update({ name: 'Invoice' })
            expect(businessObject.id).toBe('Collaboration_1')
        })

        it('keeps the id when the name gives none', () => {
            const { businessObject, update } = setup()
            update({ name: '' })
            update({ name: 'Счёт' })
            expect(businessObject.id).toBe('Process_abc')
        })
    })

    describe('a derived id that is taken', () => {
        it('takes the next free variant when another element of the diagram has it', () => {
            const { businessObject, update, addElement } = setup()
            addElement('Check')
            update({ name: 'Check' })
            expect(businessObject.id).toBe('Check_2')
        })

        it('takes the next free variant when an element outside the canvas has it', () => {
            const { businessObject, update } = setup({ assignedIds: { Message_1: { id: 'Message_1' } } })
            update({ name: 'Message 1' })
            expect(businessObject.id).toBe('Message_1_2')
        })

        it('takes the next free variant when a loaded stored diagram has it', () => {
            const { businessObject, update } = setup({ isTaken: id => ['Invoice', 'Invoice_2'].includes(id) })
            update({ name: 'Invoice' })
            expect(businessObject.id).toBe('Invoice_3')
        })

        it('keeps its own variant when the name is changed back and forth', () => {
            const { businessObject, update } = setup({ id: 'Invoice_2', isTaken: id => id === 'Invoice' })
            update({ name: 'Invoice' })
            expect(businessObject.id).toBe('Invoice_2')
        })

        it('keeps the variant within the length of an id', () => {
            const long = 'a'.repeat(100)
            const { businessObject, update } = setup({ isTaken: id => id === long })
            update({ name: long })
            expect(businessObject.id).toHaveLength(100)
            expect(businessObject.id.endsWith('_2')).toBe(true)
        })

        it('keeps the current id when no variant is free', () => {
            const { businessObject, update } = setup({ isTaken: () => true })
            update({ name: 'Invoice' })
            expect(businessObject.id).toBe('Process_abc')
        })

        describe('on the server', () => {
            it('moves on to the first variant the server does not know once typing pauses', async () => {
                vi.useFakeTimers()
                const isTakenRemote = vi.fn(async id => ['Invoice', 'Invoice_2'].includes(id))
                const { businessObject, update } = setup({ isTakenRemote })
                update({ name: 'Invoice' })
                expect(businessObject.id).toBe('Invoice')
                await vi.advanceTimersByTimeAsync(REMOTE_CHECK_DELAY_MS)
                expect(businessObject.id).toBe('Invoice_3')
                expect(isTakenRemote.mock.calls.map(([id]) => id)).toEqual(['Invoice', 'Invoice_2', 'Invoice_3'])
            })

            it('asks only once typing pauses, for the latest name', async () => {
                vi.useFakeTimers()
                const isTakenRemote = vi.fn(async () => false)
                const { update } = setup({ isTakenRemote })
                update({ name: 'Inv' })
                await vi.advanceTimersByTimeAsync(REMOTE_CHECK_DELAY_MS / 2)
                update({ name: 'Invoice' })
                await vi.advanceTimersByTimeAsync(REMOTE_CHECK_DELAY_MS)
                expect(isTakenRemote.mock.calls.map(([id]) => id)).toEqual(['Invoice'])
            })

            it('keeps a variant the server does not know, still following the name', async () => {
                vi.useFakeTimers()
                const { businessObject, update, state } = setup({ isTakenRemote: async id => id === 'Invoice' })
                update({ name: 'Invoice' })
                await vi.advanceTimersByTimeAsync(REMOTE_CHECK_DELAY_MS)
                expect(businessObject.id).toBe('Invoice_2')
                expect(state.follows).toBe(true)
                update({ name: 'Invoice approval' })
                expect(businessObject.id).toBe('Invoice_approval')
            })

            // Otherwise each later name change would offer the taken key again and move off it once more
            it('remembers a key the server has, for the next name changes', async () => {
                vi.useFakeTimers()
                const isTakenRemote = vi.fn(async id => id === 'Invoice')
                const { businessObject, update, commandStack } = setup({ isTakenRemote })
                update({ name: 'Invoice' })
                await vi.advanceTimersByTimeAsync(REMOTE_CHECK_DELAY_MS)
                const commands = commandStack._stack.length
                update({ name: 'Invoice.' })
                expect(businessObject.id).toBe('Invoice_2')
                await vi.advanceTimersByTimeAsync(REMOTE_CHECK_DELAY_MS)
                expect(businessObject.id).toBe('Invoice_2')
                expect(commandStack._stack).toHaveLength(commands + 1)
            })

            it('drops an answer the user has moved on from', async () => {
                vi.useFakeTimers()
                let answer
                const isTakenRemote = vi.fn(() => new Promise(resolve => { answer = resolve }))
                const { businessObject, update } = setup({ isTakenRemote })
                update({ name: 'Invoice' })
                await vi.advanceTimersByTimeAsync(REMOTE_CHECK_DELAY_MS)
                update({ id: 'my_own_id' })
                answer(true)
                await vi.advanceTimersByTimeAsync(0)
                expect(businessObject.id).toBe('my_own_id')
            })

            it('keeps the id when the server cannot be asked', async () => {
                vi.useFakeTimers()
                const { businessObject, update } = setup({ isTakenRemote: async () => { throw new Error('offline') } })
                update({ name: 'Invoice' })
                await vi.advanceTimersByTimeAsync(REMOTE_CHECK_DELAY_MS)
                expect(businessObject.id).toBe('Invoice')
            })

            // An import (the XML editor, another version) replaces the diagram meanwhile
            it('drops an answer that comes after an import', async () => {
                vi.useFakeTimers()
                let answer
                const isTakenRemote = vi.fn(() => new Promise(resolve => { answer = resolve }))
                const { diagram, businessObject, update } = setup({ isTakenRemote })
                update({ name: 'Invoice' })
                await vi.advanceTimersByTimeAsync(REMOTE_CHECK_DELAY_MS)
                const imported = { id: 'Imported', businessObject: { $type: 'bpmn:Process', id: 'Imported' } }
                diagram.get('canvas').setRootElement(imported)
                diagram.get('eventBus').fire('import.done')
                answer(true)
                await vi.advanceTimersByTimeAsync(0)
                expect(businessObject.id).toBe('Invoice')
                expect(imported.businessObject.id).toBe('Imported')
            })

            it('does not ask at all once an import came before typing paused', async () => {
                vi.useFakeTimers()
                const isTakenRemote = vi.fn(async () => true)
                const { diagram, update } = setup({ isTakenRemote })
                update({ name: 'Invoice' })
                diagram.get('eventBus').fire('import.done')
                await vi.advanceTimersByTimeAsync(REMOTE_CHECK_DELAY_MS)
                expect(isTakenRemote).not.toHaveBeenCalled()
            })

            it('stops asking when the modeler is destroyed', async () => {
                vi.useFakeTimers()
                const isTakenRemote = vi.fn(async () => true)
                const { diagram, update } = setup({ isTakenRemote })
                update({ name: 'Invoice' })
                diagram.destroy()
                diagrams.length = 0
                await vi.advanceTimersByTimeAsync(REMOTE_CHECK_DELAY_MS)
                expect(isTakenRemote).not.toHaveBeenCalled()
            })
        })
    })

    describe('an id typed by hand', () => {
        it('is kept and stops the id following', () => {
            const { businessObject, update, state } = setup()
            update({ id: 'my_own_id' })
            expect(businessObject.id).toBe('my_own_id')
            expect(state.follows).toBe(false)
            update({ name: 'Invoice' })
            expect(businessObject.id).toBe('my_own_id')
        })

        it('lets the restored id follow again when undone, and stops it again on redo', () => {
            const { commandStack, update, state } = setup()
            update({ id: 'my_own_id' })
            commandStack.undo()
            expect(state.follows).toBe(true)
            commandStack.redo()
            expect(state.follows).toBe(false)
        })

        it('does not turn following on by its undo when it did not follow before', () => {
            const { commandStack, update, state } = setup({ followsAtStart: false })
            update({ id: 'my_own_id' })
            commandStack.undo()
            expect(state.follows).toBe(false)
        })
    })

    // Neither the panel nor the canvas box writes an empty id, so their fields are watched
    describe('an emptied id field', () => {
        const typedByHandThenEmptied = (options, field) => {
            const env = setup({ name: 'Invoice approval', ...options })
            env.update({ id: 'my_own_id' })
            const target = field(env)
            fireInput(target, '')
            return { ...env, target }
        }

        it('is filled from the name when left, and the id follows again', () => {
            const { businessObject, target, state, update } = typedByHandThenEmptied({}, env => env.panelField('id'))
            expect(businessObject.id).toBe('my_own_id')
            leave(target)
            expect(businessObject.id).toBe('Invoice_approval')
            expect(state.follows).toBe(true)
            update({ name: 'Invoice' })
            expect(businessObject.id).toBe('Invoice')
        })

        it('does the same from the definitions box on the DMN canvas, whatever is selected', () => {
            const env = setup({ type: 'dmn:Definitions', id: 'Dmn_abc', name: 'Credit check' })
            env.update({ id: 'hand_id' })
            env.diagram.get('selection').select(env.addElement('Decision_1'))
            fireInput(env.canvasIdBox(), '')
            leave(env.canvasIdBox())
            expect(env.businessObject.id).toBe('Credit_check')
            expect(env.state.follows).toBe(true)
        })

        it('counts an id field holding only spaces as empty', () => {
            const { businessObject, panelField, update } = setup({ name: 'Invoice' })
            update({ id: 'my_own_id' })
            fireInput(panelField('id'), '   ')
            leave(panelField('id'))
            expect(businessObject.id).toBe('Invoice')
        })

        // Undo goes back to the user's id; following goes back with it
        it('is undone in one step, the id no longer following', () => {
            const { businessObject, target, state, commandStack } = typedByHandThenEmptied({}, env => env.panelField('id'))
            leave(target)
            commandStack.undo()
            expect(businessObject.id).toBe('my_own_id')
            expect(state.follows).toBe(false)
        })

        it('turns into the user\'s id when typed into again before it is left', () => {
            const { businessObject, target, state } = typedByHandThenEmptied({}, env => env.panelField('id'))
            fireInput(target, 'oth')
            leave(target)
            expect(businessObject.id).toBe('my_own_id')
            expect(state.follows).toBe(false)
        })

        it('changes nothing when the name gives no id', () => {
            const { businessObject, target, state } = typedByHandThenEmptied({ name: 'Счёт' }, env => env.panelField('id'))
            leave(target)
            expect(businessObject.id).toBe('my_own_id')
            expect(state.follows).toBe(false)
        })

        it('just lets the id follow when it already is the one the name gives', () => {
            const { businessObject, panelField, update, state, commandStack } = setup({ name: 'Invoice' })
            update({ id: 'Invoice' })
            const commands = commandStack._stack.length
            fireInput(panelField('id'), '')
            leave(panelField('id'))
            expect(businessObject.id).toBe('Invoice')
            expect(state.follows).toBe(true)
            expect(commandStack._stack).toHaveLength(commands)
        })

        // The panel keeps showing the empty value until the model changes, which here it does not
        it('gives the panel field its id back when the id stays as it is', () => {
            const { panelField } = setup({ id: 'Invoice', name: 'Invoice' })
            const shown = vi.fn()
            panelField('id').addEventListener('input', event => shown(event.target.value))
            fireInput(panelField('id'), '')
            leave(panelField('id'))
            expect(panelField('id').value).toBe('Invoice')
            expect(shown).toHaveBeenLastCalledWith('Invoice')
        })

        // @bpmn-io/properties-panel takes a paste into an empty field itself, without an input event
        it('keeps an id pasted into the emptied panel field', () => {
            const { businessObject, panelField, update, state } = setup({ name: 'Invoice' })
            update({ id: 'first_id' })
            const field = panelField('id')
            fireInput(field, '')
            field.dispatchEvent(new Event('paste', { bubbles: true }))
            field.value = 'my_own_id'
            // The panel stores the pasted id when the field is left, before the behavior hears of it
            update({ id: 'my_own_id' })
            leave(field)
            expect(businessObject.id).toBe('my_own_id')
            expect(state.follows).toBe(false)
        })

        it('keeps an id the panel field holds again when it is left, however it got there', () => {
            const { businessObject, panelField, update } = setup({ name: 'Invoice' })
            update({ id: 'first_id' })
            fireInput(panelField('id'), '')
            panelField('id').value = 'my_own_id'
            leave(panelField('id'))
            expect(businessObject.id).toBe('first_id')
        })

        // dmn-js sends its canvas box 300 ms after the last keystroke, by then showing the refilled id
        it('takes the same id sent again for no id of the user\'s', () => {
            const env = setup({ type: 'dmn:Definitions', id: 'Dmn_abc', name: 'Credit check' })
            env.update({ id: 'hand_id' })
            fireInput(env.canvasIdBox(), '')
            leave(env.canvasIdBox())
            env.update({ id: 'Credit_check' })
            expect(env.state.follows).toBe(true)
            env.update({ name: 'Credit approval' })
            expect(env.businessObject.id).toBe('Credit_approval')
        })

        it('ignores the panel id field of a selected element', () => {
            const env = setup({ name: 'Invoice' })
            env.update({ id: 'my_own_id' })
            env.diagram.get('selection').select(env.addElement('Task_1'))
            fireInput(env.panelField('id'), '')
            leave(env.panelField('id'))
            expect(env.businessObject.id).toBe('my_own_id')
        })

        it('ignores other fields', () => {
            const { businessObject, panelField, update } = setup({ name: 'Invoice' })
            update({ id: 'my_own_id' })
            fireInput(panelField('name'), '')
            leave(panelField('name'))
            expect(businessObject.id).toBe('my_own_id')
        })

        it('changes nothing once the key is fixed', () => {
            const { businessObject, target, state } = typedByHandThenEmptied({}, env => env.panelField('id'))
            state.keyFixed = true
            leave(target)
            expect(businessObject.id).toBe('my_own_id')
        })

        it('stops watching when the modeler is destroyed', () => {
            const { businessObject, target, diagram } = typedByHandThenEmptied({}, env => env.panelField('id'))
            diagram.destroy()
            diagrams.length = 0
            leave(target)
            expect(businessObject.id).toBe('my_own_id')
        })

        // Guards the selector against a change of the panel's markup
        it('is recognised as @bpmn-io/properties-panel renders the field', () => {
            const env = setup({ name: 'Invoice' })
            env.update({ id: 'my_own_id' })
            env.panel.innerHTML = ''
            render(h(TextFieldEntry, { element: {}, id: 'id', label: 'ID', getValue: () => 'my_own_id', setValue: () => {}, debounce: fn => fn }), env.panel)
            const field = env.panel.querySelector('input')
            fireInput(field, '')
            leave(field)
            expect(env.businessObject.id).toBe('Invoice')
        })
    })

    // dmn-js redraws its definitions box only on import and when the box is left
    describe('the definitions box on the DMN canvas', () => {
        const dmn = (options = {}) => setup({ type: 'dmn:Definitions', id: 'Dmn_abc', name: 'Credit', ...options })

        it('shows an id that follows a name changed in the panel', () => {
            const { update, canvasIdBox } = dmn()
            update({ name: 'Credit check' })
            expect(canvasIdBox().textContent).toBe('Credit_check')
        })

        it('shows the id again after undo', () => {
            const { update, canvasIdBox, commandStack } = dmn()
            update({ name: 'Credit check' })
            commandStack.undo()
            expect(canvasIdBox().textContent).toBe('Dmn_abc')
        })

        it('is left alone while the user types in it', () => {
            const { update, canvasIdBox } = dmn()
            const box = canvasIdBox()
            box.tabIndex = 0
            box.focus()
            box.textContent = 'typing'
            update({ name: 'Credit check' })
            expect(box.textContent).toBe('typing')
            box.blur()
        })

        // Emptied and left before dmn-js commits the box 300 ms after the last keystroke: dmn-js then
        // sends what the box shows, which must be the filled id, not the user's old one
        it('shows the id filled from the name, so the late commit sends that one', () => {
            const env = dmn({ name: 'Credit check' })
            env.update({ id: 'hand_id' })
            fireInput(env.canvasIdBox(), '')
            // dmn-js puts the model's id back into the box when it is left
            env.canvasIdBox().textContent = 'hand_id'
            leave(env.canvasIdBox())
            expect(env.canvasIdBox().textContent).toBe('Credit_check')
            env.update({ id: env.canvasIdBox().textContent })
            expect(env.businessObject.id).toBe('Credit_check')
            expect(env.state.follows).toBe(true)
        })
    })

    // The XML editor and loading another version go through an import, not through the panel
    describe('an imported diagram', () => {
        const importWith = (env, id, name = env.businessObject.name) => {
            Object.assign(env.businessObject, { id, name })
            env.diagram.get('eventBus').fire('import.done')
        }

        it('no longer follows when its id is not one its name gives', () => {
            const env = setup({ id: 'Invoice', name: 'Invoice' })
            importWith(env, 'billing_main')
            expect(env.state.follows).toBe(false)
        })

        it('no longer follows when only its name was changed to one that gives another id', () => {
            const env = setup({ id: 'Invoice', name: 'Invoice' })
            importWith(env, 'Invoice', 'Billing')
            expect(env.state.follows).toBe(false)
        })

        it.each([
            ['the id its name gives', 'Invoice'],
            ['a variant of it', 'Invoice_3'],
        ])('keeps following with %s', (_, id) => {
            const env = setup({ id: 'Invoice', name: 'Invoice' })
            importWith(env, id)
            expect(env.state.follows).toBe(true)
        })

        // As with a generated id before the first name
        it('keeps following when its name gives no id', () => {
            const env = setup({ id: 'Process_abc' })
            importWith(env, 'Process_xyz', undefined)
            expect(env.state.follows).toBe(true)
        })

        it('changes nothing for a diagram that no longer follows, or has pools', () => {
            const notFollowing = setup({ id: 'Invoice', name: 'Invoice', followsAtStart: false })
            importWith(notFollowing, 'billing_main')
            expect(notFollowing.setFollows).not.toHaveBeenCalled()
            const withPools = setup({ type: 'bpmn:Collaboration', id: 'Collaboration_1', name: 'Invoice' })
            importWith(withPools, 'billing_main')
            expect(withPools.setFollows).not.toHaveBeenCalled()
        })
    })

    // From the first save on, the key belongs to the stored diagram
    describe('a fixed key', () => {
        it('stays when a name change from before the save is undone or redone', () => {
            const { businessObject, update, commandStack, state } = setup()
            update({ name: 'Invoice' })
            state.keyFixed = true
            commandStack.undo()
            expect(businessObject).toMatchObject({ name: undefined, id: 'Invoice' })
            commandStack.redo()
            expect(businessObject).toMatchObject({ name: 'Invoice', id: 'Invoice' })
            commandStack.undo()
            expect(businessObject).toMatchObject({ name: undefined, id: 'Invoice' })
        })

        it('stays when an id filled from the name before the save is undone', () => {
            const { businessObject, panelField, update, commandStack, state } = setup({ name: 'Invoice' })
            update({ id: 'my_own_id' })
            fireInput(panelField('id'), '')
            leave(panelField('id'))
            state.keyFixed = true
            commandStack.undo()
            expect(businessObject.id).toBe('Invoice')
        })

        it('no longer follows a name typed while the first save runs', () => {
            const { businessObject, update, state } = setup()
            update({ name: 'Invoice' })
            state.keyFixed = true
            update({ name: 'Invoice approval' })
            expect(businessObject.id).toBe('Invoice')
        })

        // A failed first save frees the key again
        it('follows again once the key is free again', () => {
            const { businessObject, update, state } = setup()
            state.keyFixed = true
            update({ name: 'Invoice' })
            state.keyFixed = false
            update({ name: 'Invoice approval' })
            expect(businessObject.id).toBe('Invoice_approval')
        })
    })

    it('does nothing without a config or modeling', () => {
        const container = document.createElement('div')
        const diagram = new Diagram({ canvas: { container }, modules: [CommandModule, SelectionModule, IdFollowsNameModule] })
        diagrams.push(diagram)
        const root = { id: 'Process_abc', businessObject: { $type: 'bpmn:Process', id: 'Process_abc' } }
        diagram.get('canvas').setRootElement(root)
        diagram.get('commandStack').registerHandler('element.updateProperties', UpdatePropertiesHandler)
        diagram.get('commandStack').execute('element.updateProperties', { element: root, properties: { name: 'Invoice' } })
        expect(root.businessObject.id).toBe('Process_abc')
        expect(() => diagram.get('commandStack').execute('element.updateProperties', { element: root, properties: { id: 'x' } })).not.toThrow()
    })
})

describe('idFollowsNameConfig', () => {
    const tab = overrides => ({ isSaved: false, idFollowsName: true, type: 'bpmn-c7', folderId: 'f1', ...overrides })
    const configFor = (tabElement, readOnly = false, isKeyTaken = null, isKeyTakenRemote = null) => {
        const emit = vi.fn()
        return { config: idFollowsNameConfig({ tabElement, tabElementIndex: 2, readOnly }, emit, isKeyTaken, isKeyTakenRemote), emit }
    }

    it('follows on a new, unsaved tab whose id came from the name or was generated', () => {
        expect(configFor(tab()).config.follows()).toBe(true)
    })

    it.each([
        ['a saved diagram', tab({ isSaved: true })],
        ['a diagram whose first save runs', tab({ isSavingFirstTime: true })],
        ['a deployed diagram never saved', tab({ isDeployed: true })],
        ['a diagram whose deployment runs', tab({ isDeploying: true })],
        ['an id typed by hand', tab({ idFollowsName: false })],
        ['a tab opened from a file or the server', tab({ idFollowsName: undefined })],
    ])('does not follow for %s', (_, tabElement) => {
        expect(configFor(tabElement).config.follows()).toBe(false)
    })

    it('does not follow for a viewer who cannot edit', () => {
        expect(configFor(tab(), true).config.follows()).toBe(false)
    })

    it.each([
        [tab(), false],
        [tab({ isSavingFirstTime: true }), true],
        [tab({ isDeployed: true }), true],
        [tab({ isSaved: true }), true],
    ])('fixes the key from the first save on (%o)', (tabElement, fixed) => {
        expect(configFor(tabElement).config.isKeyFixed()).toBe(fixed)
    })

    it('reads the tab at each call, as it is saved after the modeler started', () => {
        const tabElement = tab()
        const { config } = configFor(tabElement)
        tabElement.isSavingFirstTime = true
        expect(config.follows()).toBe(false)
        expect(config.isKeyFixed()).toBe(true)
    })

    it('asks the host whether a stored diagram in the tab\'s folder has a key', () => {
        const isKeyTaken = vi.fn(key => key === 'Invoice')
        const { config } = configFor(tab(), false, isKeyTaken)
        expect(config.isTaken('Invoice')).toBe(true)
        expect(config.isTaken('Other')).toBe(false)
        expect(isKeyTaken).toHaveBeenCalledWith('Invoice', 'bpmn-c7', 'f1')
    })

    it('asks the server through the host for the tab\'s type and folder', async () => {
        const isKeyTakenRemote = vi.fn(async key => key === 'Invoice')
        const { config } = configFor(tab(), false, null, isKeyTakenRemote)
        await expect(config.isTakenRemote('Invoice')).resolves.toBe(true)
        expect(isKeyTakenRemote).toHaveBeenCalledWith('Invoice', 'bpmn-c7', 'f1')
    })

    it('knows of no taken key without the host\'s checks', () => {
        const { config } = configFor(tab())
        expect(config.isTaken('Invoice')).toBe(false)
        expect(config.isTakenRemote).toBeNull()
    })

    it.each([
        ['off', tab(), false],
        ['on', tab({ idFollowsName: false }), true],
        ['on for an unsaved tab opened from a file', tab({ idFollowsName: undefined }), true],
    ])('tells the parent to turn following %s', (_, tabElement, value) => {
        const { config, emit } = configFor(tabElement)
        config.setFollows(value)
        expect(emit).toHaveBeenCalledWith('set-id-follows-name', value, 2)
    })

    it.each([
        ['it already follows', tab(), true, false],
        ['it already does not follow', tab({ idFollowsName: false }), false, false],
        ['the diagram is saved', tab({ isSaved: true, idFollowsName: false }), true, false],
        ['the first save runs', tab({ isSavingFirstTime: true }), false, false],
        ['the viewer cannot edit', tab({ idFollowsName: false }), true, true],
    ])('stays quiet when %s', (_, tabElement, value, readOnly) => {
        const { config, emit } = configFor(tabElement, readOnly)
        config.setFollows(value)
        expect(emit).not.toHaveBeenCalled()
    })
})
