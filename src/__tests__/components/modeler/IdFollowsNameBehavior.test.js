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
import IdFollowsNameModule, { IdFollowsNameBehavior, idFollowsNameConfig } from '../../../components/modeler/behaviors/IdFollowsNameBehavior.js'

/** A root element as bpmn-js (process) or the DRD editor of dmn-js (definitions) shows it. */
const rootOf = ($type, id, assignedIds = {}) => ({
    id,
    businessObject: { $type, id, $model: { ids: { assigned: key => assignedIds[key] ?? false } } },
})

/**
 * The behavior on a real event bus, with the root element and the other elements of the diagram,
 * and a function that runs an element.updateProperties command's preExecute as the command stack does.
 */
const setup = ({ root = rootOf('bpmn:Process', 'Process_abc'), others = {}, follows = () => true, onIdTypedByHand = vi.fn(), onIdEmptied = vi.fn(), selected = [] } = {}) => {
    const eventBus = new EventBus()
    const canvas = { getRootElement: () => root }
    const elementRegistry = { get: id => (id === root.id ? root : others[id]) }
    const selection = { get: () => selected }
    // The element the properties panel renders into, with an id field as @bpmn-io/properties-panel draws it
    const panel = document.createElement('div')
    panel.innerHTML = '<input name="id" id="bio-properties-panel-id"><input name="name" id="bio-properties-panel-name">'
    new IdFollowsNameBehavior(eventBus, canvas, elementRegistry, selection, { follows, onIdTypedByHand, onIdEmptied }, { parent: panel })
    const update = (properties, element = root) => {
        const context = { element, properties: { ...properties } }
        eventBus.fire('commandStack.element.updateProperties.preExecute', { context })
        return context.properties
    }
    const typeInto = (fieldName, value) => {
        const field = panel.querySelector(`[name="${fieldName}"]`)
        field.value = value
        field.dispatchEvent(new Event('input', { bubbles: true }))
    }
    return { update, typeInto, onIdTypedByHand, onIdEmptied, root, eventBus }
}

describe('IdFollowsNameBehavior', () => {
    it('is a diagram-js module that starts with the modeler', () => {
        expect(IdFollowsNameModule.__init__).toEqual(['idFollowsNameBehavior'])
        expect(IdFollowsNameModule.idFollowsNameBehavior).toEqual(['type', IdFollowsNameBehavior])
        expect(IdFollowsNameBehavior.$inject).toEqual(['eventBus', 'canvas', 'elementRegistry', 'selection', 'config.idFollowsName', 'config.propertiesPanel'])
    })

    // In the same command, so one undo restores name and id together
    it('adds the id derived from the process name to the name change', () => {
        const { update } = setup()
        expect(update({ name: 'Invoice approval (DE)' })).toEqual({ name: 'Invoice approval (DE)', id: 'Invoice_approval_DE' })
    })

    it('does the same for the definitions of a DMN diagram', () => {
        const { update } = setup({ root: rootOf('dmn:Definitions', 'Dmn_abc') })
        expect(update({ name: 'Credit check' })).toEqual({ name: 'Credit check', id: 'Credit_check' })
    })

    it('leaves the id alone once the diagram no longer follows its name', () => {
        const { update } = setup({ follows: () => false })
        expect(update({ name: 'Invoice' })).toEqual({ name: 'Invoice' })
    })

    it('asks whether to follow at each change, as the tab may have been saved meanwhile', () => {
        let follows = true
        const { update } = setup({ follows: () => follows })
        expect(update({ name: 'Invoice' }).id).toBe('Invoice')
        follows = false
        expect(update({ name: 'Invoice approval' }).id).toBeUndefined()
    })

    it('reports an id typed by hand and keeps it', () => {
        const { update, onIdTypedByHand } = setup()
        expect(update({ id: 'my_own_id' })).toEqual({ id: 'my_own_id' })
        expect(onIdTypedByHand).toHaveBeenCalledOnce()
    })

    it('keeps an id given together with the name', () => {
        const { update, onIdTypedByHand } = setup()
        expect(update({ name: 'Invoice', id: 'chosen' })).toEqual({ name: 'Invoice', id: 'chosen' })
        expect(onIdTypedByHand).not.toHaveBeenCalled()
    })

    it('ignores changes of other properties', () => {
        const { update, onIdTypedByHand } = setup()
        expect(update({ isExecutable: true })).toEqual({ isExecutable: true })
        expect(onIdTypedByHand).not.toHaveBeenCalled()
    })

    it('leaves elements other than the root alone', () => {
        const { update, onIdTypedByHand } = setup()
        const task = rootOf('bpmn:Task', 'Task_1')
        expect(update({ name: 'Check invoice' }, task)).toEqual({ name: 'Check invoice' })
        expect(update({ id: 'x' }, task)).toEqual({ id: 'x' })
        expect(onIdTypedByHand).not.toHaveBeenCalled()
    })

    // A diagram with pools has a collaboration as its key, which this does not change
    it('leaves a collaboration root alone', () => {
        const { update } = setup({ root: rootOf('bpmn:Collaboration', 'Collaboration_1') })
        expect(update({ name: 'Invoice' })).toEqual({ name: 'Invoice' })
    })

    it('keeps the id when the name gives none', () => {
        const { update } = setup()
        expect(update({ name: '' })).toEqual({ name: '' })
        expect(update({ name: 'Счёт' })).toEqual({ name: 'Счёт' })
    })

    it('does not touch the id when the name gives the id it already has', () => {
        const { update } = setup({ root: rootOf('bpmn:Process', 'Invoice') })
        expect(update({ name: 'Invoice' })).toEqual({ name: 'Invoice' })
    })

    it('keeps the id when another element of the diagram has the derived one', () => {
        const task = rootOf('bpmn:Task', 'Check')
        const { update } = setup({ others: { Check: task } })
        expect(update({ name: 'Check' })).toEqual({ name: 'Check' })
    })

    it('keeps the id when the derived one is taken by an element outside the canvas', () => {
        const { update } = setup({ root: rootOf('bpmn:Process', 'Process_abc', { Message_1: { id: 'Message_1' } }) })
        expect(update({ name: 'Message 1' })).toEqual({ name: 'Message 1' })
    })

    // The panel never writes an empty id to the diagram, so the field itself is watched
    describe('an emptied id field', () => {
        it('hands the id back to the name', () => {
            const { typeInto, onIdEmptied } = setup()
            typeInto('id', '')
            expect(onIdEmptied).toHaveBeenCalledOnce()
        })

        it('counts an id field holding only spaces as empty', () => {
            const { typeInto, onIdEmptied } = setup()
            typeInto('id', '   ')
            expect(onIdEmptied).toHaveBeenCalledOnce()
        })

        it('ignores an id field that still holds an id', () => {
            const { typeInto, onIdEmptied } = setup()
            typeInto('id', 'my_own')
            expect(onIdEmptied).not.toHaveBeenCalled()
        })

        it('ignores other fields', () => {
            const { typeInto, onIdEmptied } = setup()
            typeInto('name', '')
            expect(onIdEmptied).not.toHaveBeenCalled()
        })

        it('ignores the id field of a selected element', () => {
            const { typeInto, onIdEmptied } = setup({ selected: [rootOf('bpmn:Task', 'Task_1')] })
            typeInto('id', '')
            expect(onIdEmptied).not.toHaveBeenCalled()
        })

        it('ignores the id of a collaboration', () => {
            const { typeInto, onIdEmptied } = setup({ root: rootOf('bpmn:Collaboration', 'Collaboration_1') })
            typeInto('id', '')
            expect(onIdEmptied).not.toHaveBeenCalled()
        })

        it('stops watching the panel when the modeler is destroyed', () => {
            const { typeInto, onIdEmptied, eventBus } = setup()
            eventBus.fire('diagram.destroy')
            typeInto('id', '')
            expect(onIdEmptied).not.toHaveBeenCalled()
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
        expect(() => eventBus.fire('commandStack.element.updateProperties.preExecute', { context })).not.toThrow()
    })
})

describe('idFollowsNameConfig', () => {
    const tab = overrides => ({ isSaved: false, idFollowsName: true, ...overrides })
    const configFor = (tabElement, readOnly = false) => {
        const emit = vi.fn()
        return { config: idFollowsNameConfig({ tabElement, tabElementIndex: 2, readOnly }, emit), emit }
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
        ['an id typed by hand', tab({ idFollowsName: false })],
        ['an unsaved tab opened from a file', tab({ idFollowsName: undefined })],
    ])('follows again once the id field is emptied after %s', (_, tabElement) => {
        const { config, emit } = configFor(tabElement)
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
