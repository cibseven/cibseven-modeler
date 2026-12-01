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
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { DmnModdle } from 'dmn-moddle'
import EventBus from 'diagram-js/lib/core/EventBus'
import CommandStack from 'diagram-js/lib/command/CommandStack'
import DmnJS from 'dmn-js/lib/Modeler'
import { dmnModdleExtensions } from '../../../utils/dmnModdleExtension.js'
import { toDmn13, requiredVersion } from '../../../utils/dmnVersion.js'
import { BoxedExpressionsModule, withBoxedExpressionViews } from '../../../components/modeler/boxed-expressions/BoxedExpressions.js'
import {
	itemDefinitionsOf, ItemDefinitionDataTypes, DataTypesModule, usagesOf, formOf, newItemDefinition, nameProblem,
	ItemDefinitionCommands, ItemDefinitionCommandsModule, CREATE, UPDATE, DELETE
} from '../../../components/modeler/data-types/DataTypes.js'

// Two data types, used by a decision's variable, a decision table and a boxed for; no DRD, so that
// dmn-js opens a decision first, which jsdom can render
const DMN14 = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20211108/MODEL/" id="Types" name="Types" namespace="http://camunda.org/schema/1.0/dmn">
  <itemDefinition id="tNumberList" name="tNumberList" isCollection="true"><typeRef>number</typeRef></itemDefinition>
  <itemDefinition id="tCategory" name="tCategory"><typeRef>string</typeRef><allowedValues><text>"child","adult"</text></allowedValues></itemDefinition>
  <decision id="category" name="Category">
    <variable name="category" typeRef="tCategory" />
    <literalExpression id="categoryExpression"><text>"child"</text></literalExpression>
  </decision>
  <decision id="table" name="Table">
    <decisionTable id="decisionTable">
      <input id="input"><inputExpression id="inputExpression" typeRef="tNumberList"><text>ages</text></inputExpression></input>
      <output id="output" name="out" typeRef="tCategory" />
    </decisionTable>
  </decision>
  <decision id="prices" name="Prices">
    <for id="pricesFor" iteratorVariable="age">
      <in id="pricesIn" typeRef="tNumberList"><literalExpression><text>ages</text></literalExpression></in>
      <return><literalExpression><text>10</text></literalExpression></return>
    </for>
  </decision>
</definitions>`

const read = async () => {
	const moddle = new DmnModdle(dmnModdleExtensions)
	let next = 0
	moddle.ids = { nextPrefixed: prefix => `${prefix}${++next}` }
	const { rootElement } = await moddle.fromXML(toDmn13(DMN14).xml, 'dmn:Definitions')
	return { moddle, definitions: rootElement }
}
const byName = (definitions, name) => itemDefinitionsOf(definitions).find(itemDefinition => itemDefinition.name === name)

// The command stack of diagram-js, as the DRD has it, with the commands of the data types
const createCommandStack = moddle => {
	const eventBus = new EventBus()
	const commandStack = new CommandStack(eventBus, { instantiate: Handler => new Handler(moddle) })
	new ItemDefinitionCommands(commandStack)
	return { eventBus, commandStack }
}

describe('DataTypes', () => {
	describe('ItemDefinitionDataTypes', () => {
		it('offers the built-in types, then the data types of the open file', async () => {
			const { definitions } = await read()
			const dataTypes = new ItemDefinitionDataTypes(undefined, { getDefinitions: () => definitions })

			const all = dataTypes.getAll()

			expect(all.slice(0, 3)).toEqual(['string', 'boolean', 'number'])
			expect(all.slice(-2)).toEqual(['tNumberList', 'tCategory'])
		})

		it('keeps configured types and offers a data type only once, and not one named like a built-in type', async () => {
			const { definitions, moddle } = await read()
			definitions.get('itemDefinition').push(moddle.create('dmn:ItemDefinition', { name: 'string' }), moddle.create('dmn:ItemDefinition', { name: 'tCategory' }),
				moddle.create('dmn:ItemDefinition', {}))
			const dataTypes = new ItemDefinitionDataTypes(['integer', 'string'], { getDefinitions: () => definitions })

			expect(dataTypes.getAll()).toEqual(['integer', 'string', 'tNumberList', 'tCategory'])
		})

		it('offers the built-in types only before a file is open', () => {
			expect(new ItemDefinitionDataTypes(undefined, { getDefinitions: () => undefined }).getAll()).toContain('number')
			expect(new ItemDefinitionDataTypes(undefined, null).getAll()).toContain('number')
		})

		it('replaces the data types service of a view', () => {
			expect(DataTypesModule.dataTypes).toEqual(['type', ItemDefinitionDataTypes])
			expect(ItemDefinitionDataTypes.$inject).toEqual(['config.dataTypes', '_parent'])
		})
	})

	it('finds what refers to a data type by typeRef, wherever it is in the file', async () => {
		const { definitions } = await read()
		expect(usagesOf(definitions, 'tNumberList').map(element => element.id)).toEqual(['inputExpression', 'pricesIn'])
		expect(usagesOf(definitions, 'tCategory').map(element => element.$type)).toEqual(['dmn:InformationItem', 'dmn:OutputClause'])
		expect(usagesOf(definitions, 'tUnused')).toEqual([])
		expect(usagesOf(definitions, '')).toEqual([])
	})

	it('gives the properties the editor changes as plain values', async () => {
		const { definitions } = await read()
		expect(formOf(byName(definitions, 'tNumberList'))).toEqual({ name: 'tNumberList', typeRef: 'number', isCollection: true, allowedValues: '', typeConstraint: '' })
		expect(formOf(byName(definitions, 'tCategory')).allowedValues).toBe('"child","adult"')
	})

	describe('newItemDefinition and nameProblem', () => {
		it('names a new data type after the first free one of tType, tType2, …', async () => {
			const { definitions, moddle } = await read()
			const first = newItemDefinition(moddle, definitions)
			expect(first).toMatchObject({ $type: 'dmn:ItemDefinition', name: 'tType', typeRef: 'string', id: 'ItemDefinition_1' })

			definitions.get('itemDefinition').push(first)
			expect(newItemDefinition(moddle, definitions).name).toBe('tType2')
		})

		it.each([
			['', 'dataTypes.nameRequired'],
			['  ', 'dataTypes.nameRequired'],
			['1st', 'dataTypes.nameInvalid'],
			['t(x)', 'dataTypes.nameInvalid'],
			['tCategory', 'dataTypes.nameTaken'],
			['tAge', null],
			['t Age.Band', null]
		])('names %j as %s', async (name, problem) => {
			const { definitions } = await read()
			expect(nameProblem(name, definitions, byName(definitions, 'tNumberList'))).toBe(problem)
		})

		it('lets a data type keep its own name', async () => {
			const { definitions } = await read()
			expect(nameProblem('tCategory', definitions, byName(definitions, 'tCategory'))).toBeNull()
		})
	})

	describe('the commands', () => {
		let definitions
		let moddle
		let commandStack
		let changes

		beforeEach(async () => {
			({ definitions, moddle } = await read())
			let eventBus
			({ eventBus, commandStack } = createCommandStack(moddle))
			changes = 0
			eventBus.on('commandStack.changed', () => changes++)
		})

		const update = (name, form) => commandStack.execute(UPDATE, {
			definitions, itemDefinition: byName(definitions, name), form: { ...formOf(byName(definitions, name)), ...form }
		})

		it('are registered with the DRD', () => {
			expect(ItemDefinitionCommandsModule.cibItemDefinitionCommands).toEqual(['type', ItemDefinitionCommands])
		})

		it('add a data type, undoably, as a change the modeler saves', () => {
			const itemDefinition = newItemDefinition(moddle, definitions)

			commandStack.execute(CREATE, { definitions, itemDefinition })
			expect(itemDefinitionsOf(definitions).map(type => type.name)).toEqual(['tNumberList', 'tCategory', 'tType'])
			expect(itemDefinition.$parent).toBe(definitions)
			expect(changes).toBe(1)

			commandStack.undo()
			expect(itemDefinitionsOf(definitions).map(type => type.name)).toEqual(['tNumberList', 'tCategory'])

			commandStack.redo()
			expect(itemDefinitionsOf(definitions).map(type => type.name)).toEqual(['tNumberList', 'tCategory', 'tType'])
		})

		it('delete a data type, and put it back where it was on undo', () => {
			commandStack.execute(DELETE, { definitions, itemDefinition: byName(definitions, 'tNumberList') })
			expect(itemDefinitionsOf(definitions).map(type => type.name)).toEqual(['tCategory'])
			// what refers to it stays as it is
			expect(usagesOf(definitions, 'tNumberList')).toHaveLength(2)

			commandStack.undo()
			expect(itemDefinitionsOf(definitions).map(type => type.name)).toEqual(['tNumberList', 'tCategory'])
		})

		it('rename a data type wherever the file refers to it, and back on undo', () => {
			update('tNumberList', { name: 'tAges' })

			expect(byName(definitions, 'tAges')).toBeDefined()
			expect(usagesOf(definitions, 'tAges').map(element => element.id)).toEqual(['inputExpression', 'pricesIn'])
			expect(usagesOf(definitions, 'tNumberList')).toEqual([])

			commandStack.undo()
			expect(byName(definitions, 'tNumberList')).toBeDefined()
			expect(usagesOf(definitions, 'tNumberList')).toHaveLength(2)
			expect(usagesOf(definitions, 'tAges')).toEqual([])
		})

		it('change the base type and whether it is a collection', () => {
			update('tNumberList', { typeRef: 'string', isCollection: false })
			expect(byName(definitions, 'tNumberList')).toMatchObject({ typeRef: 'string' })
			expect(byName(definitions, 'tNumberList').isCollection).toBeFalsy()

			update('tNumberList', { typeRef: '' })
			expect(byName(definitions, 'tNumberList').typeRef).toBeUndefined()

			commandStack.undo()
			commandStack.undo()
			expect(formOf(byName(definitions, 'tNumberList'))).toMatchObject({ typeRef: 'number', isCollection: true })
		})

		it('set and clear the allowed values and the type constraint', () => {
			update('tNumberList', { typeConstraint: ' [0..120] ', allowedValues: '1,2' })
			const tNumberList = byName(definitions, 'tNumberList')
			expect(tNumberList.typeConstraint).toMatchObject({ $type: 'dmn:UnaryTests', text: '[0..120]', $parent: tNumberList })
			expect(tNumberList.typeConstraint.id).toMatch(/^UnaryTests_/)
			expect(tNumberList.allowedValues.text).toBe('1,2')

			update('tCategory', { allowedValues: '' })
			expect(byName(definitions, 'tCategory').allowedValues).toBeUndefined()

			commandStack.undo()
			expect(byName(definitions, 'tCategory').allowedValues.text).toBe('"child","adult"')
		})

		it('leave the allowed values as they are when only something else changes', () => {
			const allowedValues = byName(definitions, 'tCategory').allowedValues
			update('tCategory', { isCollection: true })
			expect(byName(definitions, 'tCategory').allowedValues).toBe(allowedValues)
		})

		// a type constraint exists from DMN 1.5 on: the file is saved as DMN 1.5 then
		it('make the file one to save as DMN 1.5 with a type constraint', async () => {
			update('tNumberList', { typeConstraint: '[0..120]' })
			const { xml } = await moddle.toXML(definitions)
			expect(xml).toContain('<typeConstraint id="UnaryTests_1">')
			expect(requiredVersion(xml)).toBe('1.5')
		})
	})

	// dmn-js itself: the type lists of its views offer the data types of the file
	describe('in the dmn-js modeler', () => {
		let container
		let modeler

		beforeEach(async () => {
			container = document.createElement('div')
			document.body.appendChild(container)
			modeler = new (withBoxedExpressionViews(DmnJS))({
				container,
				moddleExtensions: dmnModdleExtensions,
				literalExpression: { additionalModules: [DataTypesModule] },
				boxedExpression: { additionalModules: [BoxedExpressionsModule, DataTypesModule] }
			})
			await modeler.importXML(toDmn13(DMN14).xml)
		})

		afterEach(() => {
			modeler.destroy()
			container.remove()
		})

		const open = id => modeler.open(modeler.getViews().find(view => view.element.id === id))

		it.each([['category', 'literalExpression'], ['prices', 'boxedExpression']])('offers them in the view of %s (%s)', async (id, type) => {
			await open(id)
			expect(modeler.getActiveView().type).toBe(type)
			expect(modeler.getActiveViewer().get('dataTypes').getAll()).toEqual(expect.arrayContaining(['number', 'tNumberList', 'tCategory']))
		})

		it('offers a data type added after the file was opened', async () => {
			await open('category')
			const definitions = modeler.getDefinitions()
			definitions.get('itemDefinition').push(modeler._moddle.create('dmn:ItemDefinition', { name: 'tLater' }))
			expect(modeler.getActiveViewer().get('dataTypes').getAll()).toContain('tLater')
		})
	})
})
