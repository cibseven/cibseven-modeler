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
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { DmnModdle } from 'dmn-moddle'
import EventBus from 'diagram-js/lib/core/EventBus'
import CommandStack from 'diagram-js/lib/command/CommandStack'
import { dmnModdleExtensions } from '../../utils/dmnModdleExtension.js'
import { itemDefinitionsOf, usagesOf, ItemDefinitionCommands } from '../../components/modeler/data-types/DataTypes.js'
import DataTypesModal from '../../components/modals/DataTypesModal.vue'

const modal = vi.hoisted(() => ({ show: vi.fn(), hide: vi.fn() }))
vi.mock('@cib/common-frontend', () => ({
	BModal: {
		name: 'BModal',
		props: ['title', 'size'],
		template: '<div><slot /><slot name="modal-footer" /></div>',
		methods: { show() { modal.show() }, hide() { modal.hide() } }
	}
}))

const DMN = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" id="Types" name="Types" namespace="http://camunda.org/schema/1.0/dmn">
  <itemDefinition id="tNumberList" name="tNumberList" isCollection="true"><typeRef>number</typeRef></itemDefinition>
  <itemDefinition id="tCategory" name="tCategory"><typeRef>tUnknown</typeRef></itemDefinition>
  <decision id="table" name="Table">
    <decisionTable id="decisionTable">
      <input id="input"><inputExpression id="inputExpression" typeRef="tNumberList"><text>ages</text></inputExpression></input>
      <output id="output" name="out" typeRef="string" />
    </decisionTable>
  </decision>
</definitions>`

describe('DataTypesModal', () => {
	let definitions
	let moddle
	let commandStack

	beforeEach(async () => {
		moddle = new DmnModdle(dmnModdleExtensions)
		let next = 0
		moddle.ids = { nextPrefixed: prefix => `${prefix}${++next}` }
		definitions = (await moddle.fromXML(DMN, 'dmn:Definitions')).rootElement
		commandStack = new CommandStack(new EventBus(), { instantiate: Handler => new Handler(moddle) })
		new ItemDefinitionCommands(commandStack)
	})

	const open = (readOnly = false) => {
		const wrapper = mount(DataTypesModal, { global: { mocks: { $t: key => key } } })
		wrapper.vm.open({ definitions, commandStack, moddle, readOnly })
		return wrapper
	}
	const names = () => itemDefinitionsOf(definitions).map(type => type.name)
	const rows = wrapper => wrapper.findAll('tbody tr')

	it('lists the data types with their properties and how often the file uses them', async () => {
		const wrapper = open()
		await wrapper.vm.$nextTick()

		const [list] = rows(wrapper)
		expect(rows(wrapper)).toHaveLength(2)
		expect(list.find('input').element.value).toBe('tNumberList')
		expect(list.find('select').element.value).toBe('number')
		expect(list.find('input[type="checkbox"]').element.checked).toBe(true)
		expect(list.find('.data-types-usages').text()).toBe('1')
	})

	it('offers the built-in types and the other data types as base type, and keeps a base type it does not know', async () => {
		const wrapper = open()
		await wrapper.vm.$nextTick()

		const options = select => select.findAll('option').map(option => option.element.value)
		const [list, category] = rows(wrapper).map(row => row.find('select'))
		expect(options(list)).toEqual(expect.arrayContaining(['', 'string', 'number', 'tCategory']))
		expect(options(list)).not.toContain('tNumberList')
		expect(options(category)).toContain('tUnknown')
	})

	it('renames a data type where the file uses it, as a command that can be undone', async () => {
		const wrapper = open()
		await wrapper.vm.$nextTick()

		await rows(wrapper)[0].find('input').setValue('tAges')

		expect(names()).toEqual(['tAges', 'tCategory'])
		expect(usagesOf(definitions, 'tAges').map(element => element.id)).toEqual(['inputExpression'])
		commandStack.undo()
		expect(names()).toEqual(['tNumberList', 'tCategory'])
	})

	it('changes the base type, the collection, the allowed values and the type constraint', async () => {
		const wrapper = open()
		await wrapper.vm.$nextTick()
		const row = () => rows(wrapper)[1]

		await row().find('select').setValue('string')
		await row().find('input[type="checkbox"]').setValue(true)
		const [, , allowedValues, typeConstraint] = row().findAll('input')
		await allowedValues.setValue('"child","adult"')
		await typeConstraint.setValue('not("")')

		const tCategory = itemDefinitionsOf(definitions)[1]
		expect(tCategory).toMatchObject({ typeRef: 'string', isCollection: true })
		expect(tCategory.allowedValues.text).toBe('"child","adult"')
		expect(tCategory.typeConstraint.text).toBe('not("")')
	})

	it('says what is wrong with a name and changes nothing', async () => {
		const wrapper = open()
		await wrapper.vm.$nextTick()

		await rows(wrapper)[0].find('input').setValue('tCategory')

		expect(rows(wrapper)[0].find('.invalid-feedback').text()).toBe('dataTypes.nameTaken')
		expect(names()).toEqual(['tNumberList', 'tCategory'])
		expect(commandStack.canUndo()).toBe(false)
	})

	it('executes nothing when a field is left unchanged', async () => {
		const wrapper = open()
		await wrapper.vm.$nextTick()

		await rows(wrapper)[0].find('input').trigger('change')

		expect(commandStack.canUndo()).toBe(false)
	})

	it('adds and deletes data types', async () => {
		const wrapper = open()
		await wrapper.vm.$nextTick()

		await wrapper.find('.data-types-add').trigger('click')
		expect(names()).toEqual(['tNumberList', 'tCategory', 'tType'])
		expect(rows(wrapper)).toHaveLength(3)

		await rows(wrapper)[0].find('button').trigger('click')
		expect(names()).toEqual(['tCategory', 'tType'])
		expect(rows(wrapper)).toHaveLength(2)
	})

	it('says when the file has no data types yet', async () => {
		definitions.get('itemDefinition').splice(0)
		const wrapper = open()
		await wrapper.vm.$nextTick()
		expect(wrapper.find('.data-types-empty').exists()).toBe(true)
		expect(wrapper.find('table').exists()).toBe(false)
	})

	it('only shows the data types to a viewer of the project', async () => {
		const wrapper = open(true)
		await wrapper.vm.$nextTick()

		expect(wrapper.findAll('tbody input, tbody select').every(field => field.element.disabled)).toBe(true)
		expect(wrapper.find('.data-types-add').exists()).toBe(false)
		expect(rows(wrapper)[0].find('button').exists()).toBe(false)
	})

	it('shows itself on open and hides on close', async () => {
		modal.show.mockClear()
		const wrapper = open()
		expect(modal.show).toHaveBeenCalled()

		await wrapper.findAll('button').at(-1).trigger('click')
		expect(modal.hide).toHaveBeenCalled()
	})
})
