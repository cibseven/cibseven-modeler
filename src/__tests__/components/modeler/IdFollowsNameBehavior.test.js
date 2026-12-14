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
import { describe, it, expect, vi } from 'vitest'
import EventBus from 'diagram-js/lib/core/EventBus'
import Diagram from 'diagram-js/lib/Diagram'
import SelectionModule from 'diagram-js/lib/features/selection'
import CommandModule from 'diagram-js/lib/command'
import { TextFieldEntry } from '@bpmn-io/properties-panel'
// The build of the panel's own preact that its hooks resolve to under Vitest; another build would
// be a second preact instance, and the panel's hooks would fail outside its renderer
import { render, h } from '@bpmn-io/properties-panel/preact/dist/preact.js'
import IdFollowsNameModule, { IdFollowsNameBehavior, idFollowsNameConfig } from '../../../components/modeler/behaviors/IdFollowsNameBehavior.js'

/** A root element as bpmn-js (process) or the DRD editor of dmn-js (definitions) shows it. */
const rootOf = ($type, id, assignedIds = {}) => ({
    id,
    businessObject: { $type, id, $model: { ids: { assigned: key => assignedIds[key] ?? false } } },
})

const fireInput = (field, value) => {
    if ('value' in field) field.value = value
    else field.textContent = value
    field.dispatchEvent(new Event('input', { bubbles: true }))
}

/**
 * The behavior on a real event bus, with the root element and the other elements of the diagram.
 * update() runs an element.updateProperties command as the command stack does (preExecute, then
 * executed); undo() and redo() fire what the command stack fires for them (reverted; executed only).
 */
const setup = ({
    root = rootOf('bpmn:Process', 'Process_abc'), others = {}, follows = () => true, isTaken = () => false,
    onIdTypedByHand = vi.fn(), onIdTypedByHandUndone = vi.fn(), onIdEmptied = vi.fn(), selected = [],
} = {}) => {
    const eventBus = new EventBus()
    // The canvas, with the definitions box dmn-js draws on the DRD canvas
    const canvasContainer = document.createElement('div')
    canvasContainer.innerHTML = '<div class="dmn-definitions"><div class="dmn-definitions-name" contenteditable="true"></div><div class="dmn-definitions-id" contenteditable="true"></div></div>'
    const canvas = { getRootElement: () => root, getContainer: () => canvasContainer }
    const elementRegistry = { get: id => (id === root.id ? root : others[id]) }
    const selection = { get: () => selected }
    // The element the properties panel renders into, with its id and name fields
    const panel = document.createElement('div')
    panel.innerHTML = '<div data-entry-id="id"><input name="id"></div><div data-entry-id="name"><input name="name"></div>'
    const config = { follows, isTaken, onIdTypedByHand, onIdTypedByHandUndone, onIdEmptied }
    new IdFollowsNameBehavior(eventBus, canvas, elementRegistry, selection, config, { parent: panel })

    const update = (properties, element = root) => {
        const context = { element, properties: { ...properties } }
        eventBus.fire('commandStack.element.updateProperties.preExecute', { context })
        eventBus.fire('commandStack.element.updateProperties.executed', { context })
        return context
    }
    const undo = context => eventBus.fire('commandStack.element.updateProperties.reverted', { context })
    const redo = context => eventBus.fire('commandStack.element.updateProperties.executed', { context })
    const typeIntoPanel = (fieldName, value) => fireInput(panel.querySelector(`[name="${fieldName}"]`), value)
    const typeIntoCanvasBox = (part, value) => fireInput(canvasContainer.querySelector(`.dmn-definitions-${part}`), value)
    return { update, undo, redo, typeIntoPanel, typeIntoCanvasBox, onIdTypedByHand, onIdTypedByHandUndone, onIdEmptied, root, eventBus }
}

describe('IdFollowsNameBehavior', () => {
    it('is a diagram-js module that starts with the modeler', () => {
        expect(IdFollowsNameModule.__init__).toEqual(['idFollowsNameBehavior'])
        expect(IdFollowsNameModule.idFollowsNameBehavior).toEqual(['type', IdFollowsNameBehavior])
    })

    // In the same command, so one undo restores name and id together
    it('adds the id derived from the process name to the name change', () => {
        const { update } = setup()
        expect(update({ name: 'Invoice approval (DE)' }).properties).toEqual({ name: 'Invoice approval (DE)', id: 'Invoice_approval_DE' })
    })

    it('does the same for the definitions of a DMN diagram', () => {
        const { update } = setup({ root: rootOf('dmn:Definitions', 'Dmn_abc') })
        expect(update({ name: 'Credit check' }).properties).toEqual({ name: 'Credit check', id: 'Credit_check' })
    })

    it('leaves the id alone once the diagram no longer follows its name', () => {
        const { update } = setup({ follows: () => false })
        expect(update({ name: 'Invoice' }).properties).toEqual({ name: 'Invoice' })
    })

    it('asks whether to follow at each change, as the tab may have been saved meanwhile', () => {
        let follows = true
        const { update } = setup({ follows: () => follows })
        expect(update({ name: 'Invoice' }).properties.id).toBe('Invoice')
        follows = false
        expect(update({ name: 'Invoice approval' }).properties.id).toBeUndefined()
    })

    it('keeps an id given together with the name', () => {
        const { update, onIdTypedByHand } = setup()
        expect(update({ name: 'Invoice', id: 'chosen' }).properties).toEqual({ name: 'Invoice', id: 'chosen' })
        expect(onIdTypedByHand).not.toHaveBeenCalled()
    })

    it('ignores changes of other properties', () => {
        const { update, onIdTypedByHand } = setup()
        expect(update({ isExecutable: true }).properties).toEqual({ isExecutable: true })
        expect(onIdTypedByHand).not.toHaveBeenCalled()
    })

    it('leaves elements other than the root alone', () => {
        const { update, onIdTypedByHand } = setup()
        const task = rootOf('bpmn:Task', 'Task_1')
        expect(update({ name: 'Check invoice' }, task).properties).toEqual({ name: 'Check invoice' })
        expect(update({ id: 'x' }, task).properties).toEqual({ id: 'x' })
        expect(onIdTypedByHand).not.toHaveBeenCalled()
    })

    // A diagram with pools has a collaboration as its key, which this does not change
    it('leaves a collaboration root alone', () => {
        const { update } = setup({ root: rootOf('bpmn:Collaboration', 'Collaboration_1') })
        expect(update({ name: 'Invoice' }).properties).toEqual({ name: 'Invoice' })
    })

    it('keeps the id when the name gives none', () => {
        const { update } = setup()
        expect(update({ name: '' }).properties).toEqual({ name: '' })
        expect(update({ name: 'Счёт' }).properties).toEqual({ name: 'Счёт' })
    })

    it('does not touch the id when the name gives the id it already has', () => {
        const { update } = setup({ root: rootOf('bpmn:Process', 'Invoice') })
        expect(update({ name: 'Invoice' }).properties).toEqual({ name: 'Invoice' })
    })

    describe('a derived id that is taken', () => {
        it('takes the next free variant when another element of the diagram has it', () => {
            const { update } = setup({ others: { Check: rootOf('bpmn:Task', 'Check') } })
            expect(update({ name: 'Check' }).properties.id).toBe('Check_2')
        })

        it('takes the next free variant when an element outside the canvas has it', () => {
            const { update } = setup({ root: rootOf('bpmn:Process', 'Process_abc', { Message_1: { id: 'Message_1' } }) })
            expect(update({ name: 'Message 1' }).properties.id).toBe('Message_1_2')
        })

        // The dialog shows a duplicate message for these; the panel has none, so it moves on
        it('takes the next free variant when a stored diagram has it', () => {
            const isTaken = vi.fn(id => ['Invoice', 'Invoice_2'].includes(id))
            const { update } = setup({ isTaken })
            expect(update({ name: 'Invoice' }).properties.id).toBe('Invoice_3')
            expect(isTaken).toHaveBeenCalledWith('Invoice')
        })

        it('keeps its own variant when the name is changed back and forth', () => {
            const { update } = setup({ root: rootOf('bpmn:Process', 'Invoice_2'), isTaken: id => id === 'Invoice' })
            expect(update({ name: 'Invoice' }).properties).toEqual({ name: 'Invoice' })
        })

        it('keeps the variant within the length of an id', () => {
            const long = 'a'.repeat(100)
            const { update } = setup({ isTaken: id => id === long })
            const id = update({ name: long }).properties.id
            expect(id).toHaveLength(100)
            expect(id.endsWith('_2')).toBe(true)
        })

        it('keeps the current id when no variant is free', () => {
            const { update } = setup({ isTaken: () => true })
            expect(update({ name: 'Invoice' }).properties).toEqual({ name: 'Invoice' })
        })
    })

    describe('an id typed by hand', () => {
        it('is kept and reported', () => {
            const { update, onIdTypedByHand } = setup()
            expect(update({ id: 'my_own_id' }).properties).toEqual({ id: 'my_own_id' })
            expect(onIdTypedByHand).toHaveBeenCalledOnce()
        })

        it('reports the undo, so the restored id follows again', () => {
            const { update, undo, onIdTypedByHandUndone } = setup()
            undo(update({ id: 'my_own_id' }))
            expect(onIdTypedByHandUndone).toHaveBeenCalledOnce()
        })

        it('is reported again on redo', () => {
            const { update, undo, redo, onIdTypedByHand } = setup()
            const command = update({ id: 'my_own_id' })
            undo(command)
            redo(command)
            expect(onIdTypedByHand).toHaveBeenCalledTimes(2)
        })

        it('does not turn following on by its undo when it did not follow before', () => {
            const { update, undo, onIdTypedByHandUndone } = setup({ follows: () => false })
            undo(update({ id: 'my_own_id' }))
            expect(onIdTypedByHandUndone).not.toHaveBeenCalled()
        })

        it('reports nothing when undoing a name change', () => {
            const { update, undo, onIdTypedByHand, onIdTypedByHandUndone } = setup()
            undo(update({ name: 'Invoice' }))
            expect(onIdTypedByHand).not.toHaveBeenCalled()
            expect(onIdTypedByHandUndone).not.toHaveBeenCalled()
        })
    })

    // Neither the panel nor the canvas box writes an empty id, so their fields are watched
    describe('an emptied id field', () => {
        it('hands the id back to the name from the panel', () => {
            const { typeIntoPanel, onIdEmptied } = setup()
            typeIntoPanel('id', '')
            expect(onIdEmptied).toHaveBeenCalledOnce()
        })

        it('counts an id field holding only spaces as empty', () => {
            const { typeIntoPanel, onIdEmptied } = setup()
            typeIntoPanel('id', '   ')
            expect(onIdEmptied).toHaveBeenCalledOnce()
        })

        it('ignores an id field that still holds an id', () => {
            const { typeIntoPanel, onIdEmptied } = setup()
            typeIntoPanel('id', 'my_own')
            expect(onIdEmptied).not.toHaveBeenCalled()
        })

        it('ignores other fields', () => {
            const { typeIntoPanel, typeIntoCanvasBox, onIdEmptied } = setup()
            typeIntoPanel('name', '')
            typeIntoCanvasBox('name', '')
            expect(onIdEmptied).not.toHaveBeenCalled()
        })

        it('ignores the panel id field of a selected element', () => {
            const { typeIntoPanel, onIdEmptied } = setup({ selected: [rootOf('bpmn:Task', 'Task_1')] })
            typeIntoPanel('id', '')
            expect(onIdEmptied).not.toHaveBeenCalled()
        })

        it('hands the id back to the name from the definitions box on the DMN canvas', () => {
            const { typeIntoCanvasBox, onIdEmptied } = setup({ root: rootOf('dmn:Definitions', 'Dmn_abc'), selected: [rootOf('dmn:Decision', 'Decision_1')] })
            typeIntoCanvasBox('id', '')
            expect(onIdEmptied).toHaveBeenCalledOnce()
        })

        it('ignores the id of a collaboration', () => {
            const { typeIntoPanel, onIdEmptied } = setup({ root: rootOf('bpmn:Collaboration', 'Collaboration_1') })
            typeIntoPanel('id', '')
            expect(onIdEmptied).not.toHaveBeenCalled()
        })

        it('stops watching when the modeler is destroyed', () => {
            const { typeIntoPanel, typeIntoCanvasBox, onIdEmptied, eventBus } = setup({ root: rootOf('dmn:Definitions', 'Dmn_abc') })
            eventBus.fire('diagram.destroy')
            typeIntoPanel('id', '')
            typeIntoCanvasBox('id', '')
            expect(onIdEmptied).not.toHaveBeenCalled()
        })

        // Guards the selector against a change of the panel's markup
        it('recognises the id field as @bpmn-io/properties-panel renders it', () => {
            const onIdEmptied = vi.fn()
            const panel = document.createElement('div')
            render(h(TextFieldEntry, { element: {}, id: 'id', label: 'ID', getValue: () => 'Process_abc', setValue: () => {}, debounce: fn => fn }), panel)
            const root = rootOf('bpmn:Process', 'Process_abc')
            new IdFollowsNameBehavior(new EventBus(), { getRootElement: () => root }, { get: () => root }, { get: () => [] }, { onIdEmptied }, { parent: panel })
            fireInput(panel.querySelector('input'), '')
            expect(onIdEmptied).toHaveBeenCalledOnce()
        })
    })

    it('does nothing without a config', () => {
        const eventBus = new EventBus()
        const root = rootOf('bpmn:Process', 'Process_abc')
        new IdFollowsNameBehavior(eventBus, { getRootElement: () => root }, { get: () => null }, { get: () => [] }, undefined, undefined)
        const context = { element: root, properties: { name: 'Invoice' } }
        eventBus.fire('commandStack.element.updateProperties.preExecute', { context })
        expect(context.properties).toEqual({ name: 'Invoice' })
        context.properties = { id: 'x' }
        expect(() => {
            eventBus.fire('commandStack.element.updateProperties.preExecute', { context })
            eventBus.fire('commandStack.element.updateProperties.executed', { context })
            eventBus.fire('commandStack.element.updateProperties.reverted', { context })
        }).not.toThrow()
    })
})

/**
 * The module in a real diagram-js injector and command stack: catches a service or config name the
 * modelers do not provide, and checks the command stack fires what the behavior relies on.
 */
describe('IdFollowsNameBehavior in a diagram-js modeler', () => {
    // A stand-in for the update-properties handler of bpmn-js and dmn-js
    function UpdatePropertiesHandler() {}
    UpdatePropertiesHandler.prototype.execute = context => {
        const businessObject = context.element.businessObject
        context.oldProperties = Object.fromEntries(Object.keys(context.properties).map(key => [key, businessObject[key]]))
        Object.assign(businessObject, context.properties)
        return []
    }
    UpdatePropertiesHandler.prototype.revert = context => {
        Object.assign(context.element.businessObject, context.oldProperties)
        return []
    }

    const createModeler = config => {
        const container = document.createElement('div')
        document.body.appendChild(container)
        const panel = document.createElement('div')
        const diagram = new Diagram({ canvas: { container }, modules: [CommandModule, SelectionModule, IdFollowsNameModule], idFollowsName: config, propertiesPanel: { parent: panel } })
        const root = { id: 'Process_abc', businessObject: { $type: 'bpmn:Process', id: 'Process_abc' } }
        diagram.get('canvas').setRootElement(root)
        const commandStack = diagram.get('commandStack')
        commandStack.registerHandler('element.updateProperties', UpdatePropertiesHandler)
        const update = properties => commandStack.execute('element.updateProperties', { element: root, properties })
        return { diagram, root, commandStack, update, panel }
    }

    it('starts with the services and config the modelers provide', () => {
        const { diagram } = createModeler({})
        expect(diagram.get('idFollowsNameBehavior')).toBeInstanceOf(IdFollowsNameBehavior)
        diagram.destroy()
    })

    it('changes the id with the name, and undo and redo restore both', () => {
        const { diagram, root, commandStack, update } = createModeler({ follows: () => true })
        update({ name: 'Invoice approval' })
        expect(root.businessObject).toMatchObject({ name: 'Invoice approval', id: 'Invoice_approval' })
        commandStack.undo()
        expect(root.businessObject).toMatchObject({ name: undefined, id: 'Process_abc' })
        commandStack.redo()
        expect(root.businessObject).toMatchObject({ name: 'Invoice approval', id: 'Invoice_approval' })
        diagram.destroy()
    })

    it('reports an id typed by hand, its undo and its redo', () => {
        const onIdTypedByHand = vi.fn()
        const onIdTypedByHandUndone = vi.fn()
        const { diagram, commandStack, update } = createModeler({ follows: () => true, onIdTypedByHand, onIdTypedByHandUndone })
        update({ id: 'my_own_id' })
        commandStack.undo()
        commandStack.redo()
        expect(onIdTypedByHand).toHaveBeenCalledTimes(2)
        expect(onIdTypedByHandUndone).toHaveBeenCalledOnce()
        diagram.destroy()
    })

    it('stops watching the panel once destroyed', () => {
        const onIdEmptied = vi.fn()
        const { diagram, panel } = createModeler({ onIdEmptied })
        panel.innerHTML = '<input name="id">'
        diagram.destroy()
        fireInput(panel.querySelector('input'), '')
        expect(onIdEmptied).not.toHaveBeenCalled()
    })
})

describe('idFollowsNameConfig', () => {
    const tab = overrides => ({ isSaved: false, idFollowsName: true, type: 'bpmn-c7', folderId: 'f1', ...overrides })
    const configFor = (tabElement, readOnly = false, isKeyTaken = null) => {
        const emit = vi.fn()
        return { config: idFollowsNameConfig({ tabElement, tabElementIndex: 2, readOnly }, emit, isKeyTaken), emit }
    }

    it('follows on a new, unsaved tab whose id came from the name or was generated', () => {
        expect(configFor(tab()).config.follows()).toBe(true)
    })

    it.each([
        ['a saved diagram', tab({ isSaved: true })],
        ['an id typed by hand', tab({ idFollowsName: false })],
        ['a tab opened from a file or the server', tab({ idFollowsName: undefined })],
    ])('does not follow for %s', (_, tabElement) => {
        expect(configFor(tabElement).config.follows()).toBe(false)
    })

    it('does not follow for a viewer who cannot edit', () => {
        expect(configFor(tab(), true).config.follows()).toBe(false)
    })

    it('reads the tab at each call, as it is saved after the modeler started', () => {
        const tabElement = tab()
        const { config } = configFor(tabElement)
        tabElement.isSaved = true
        expect(config.follows()).toBe(false)
    })

    it('asks the host whether a stored diagram in the tab\'s folder has a key', () => {
        const isKeyTaken = vi.fn(key => key === 'Invoice')
        const { config } = configFor(tab(), false, isKeyTaken)
        expect(config.isTaken('Invoice')).toBe(true)
        expect(config.isTaken('Other')).toBe(false)
        expect(isKeyTaken).toHaveBeenCalledWith('Invoice', 'bpmn-c7', 'f1')
    })

    it('knows of no taken key without a host check', () => {
        expect(configFor(tab()).config.isTaken('Invoice')).toBe(false)
    })

    it('tells the parent once an id is typed by hand on a following tab', () => {
        const { config, emit } = configFor(tab())
        config.onIdTypedByHand()
        expect(emit).toHaveBeenCalledWith('set-id-follows-name', false, 2)
    })

    it('stays quiet when the tab no longer follows', () => {
        const { config, emit } = configFor(tab({ idFollowsName: false }))
        config.onIdTypedByHand()
        expect(emit).not.toHaveBeenCalled()
    })

    it.each([
        ['an emptied id field', 'onIdEmptied'],
        ['an undone id typed by hand', 'onIdTypedByHandUndone'],
    ])('follows again after %s', (_, hook) => {
        const { config, emit } = configFor(tab({ idFollowsName: false }))
        config[hook]()
        expect(emit).toHaveBeenCalledWith('set-id-follows-name', true, 2)
    })

    it('turns following on for an unsaved tab opened from a file once its id field is emptied', () => {
        const { config, emit } = configFor(tab({ idFollowsName: undefined }))
        config.onIdEmptied()
        expect(emit).toHaveBeenCalledWith('set-id-follows-name', true, 2)
    })

    it('stays quiet about an emptied id field while the tab already follows', () => {
        const { config, emit } = configFor(tab())
        config.onIdEmptied()
        expect(emit).not.toHaveBeenCalled()
    })

    it.each([
        ['a saved diagram', tab({ isSaved: true, idFollowsName: false }), false],
        ['a viewer who cannot edit', tab({ idFollowsName: false }), true],
    ])('never turns following on for %s', (_, tabElement, readOnly) => {
        const { config, emit } = configFor(tabElement, readOnly)
        config.onIdEmptied()
        expect(emit).not.toHaveBeenCalled()
    })
})
