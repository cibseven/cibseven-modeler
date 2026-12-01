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

// The data types of a DMN file: its item definitions, such as a tNumberList that is a collection of
// numbers. dmn-js has no editor for them and offers only the built-in types in its type lists.
// - ItemDefinitionDataTypes: the type lists of dmn-js (decision table, literal expression, boxed
//   expression) also offer the item definitions of the file
// - the commands: create, change and delete an item definition, undoably, on the command stack of the
//   DRD; renaming one renames it wherever the file refers to it by typeRef
// The editor is DataTypesModal.vue. The built-in DMN engine does not check these types; the Drools DMN
// plugin does, type constraints included.

import DataTypes from 'dmn-js-shared/lib/features/data-types/DataTypes'

/** The item definitions of the file, in the order of the file. */
export const itemDefinitionsOf = definitions => definitions?.get('itemDefinition') ?? []

/** The type lists of dmn-js: the built-in types, then the item definitions of the open file. */
export class ItemDefinitionDataTypes extends DataTypes {
	constructor(configuredDataTypes, parent) {
		super(configuredDataTypes)
		this._parent = parent
	}

	getAll() {
		const builtIn = super.getAll()
		const own = itemDefinitionsOf(this._parent?.getDefinitions?.()).map(itemDefinition => itemDefinition.name)
			.filter(name => name && !builtIn.includes(name))
		return [...builtIn, ...new Set(own)]
	}
}
ItemDefinitionDataTypes.$inject = ['config.dataTypes', '_parent']

/** For the additionalModules of the decision table, literal expression and boxed expression views. */
export const DataTypesModule = {
	dataTypes: ['type', ItemDefinitionDataTypes]
}

// Every element of the file below the given one, the element itself first
const forEachElement = (element, visit, seen = new Set()) => {
	if (!element || typeof element !== 'object' || !element.$descriptor || seen.has(element)) return
	seen.add(element)
	visit(element)
	for (const property of element.$descriptor.properties) {
		if (property.isReference || property.isVirtual) continue
		const value = element.get(property.name)
		for (const child of Array.isArray(value) ? value : [value]) {
			forEachElement(child, visit, seen)
		}
	}
}

/** The elements of the file that refer to the type by typeRef. */
export const usagesOf = (definitions, name) => {
	const usages = []
	forEachElement(definitions, element => {
		if (name && element.$descriptor.properties.some(property => property.name === 'typeRef') && element.get('typeRef') === name) {
			usages.push(element)
		}
	})
	return usages
}

/** The properties of an item definition the editor changes, as plain values. */
export const formOf = itemDefinition => ({
	name: itemDefinition.name ?? '',
	typeRef: itemDefinition.typeRef ?? '',
	isCollection: !!itemDefinition.isCollection,
	allowedValues: itemDefinition.allowedValues?.text ?? '',
	typeConstraint: itemDefinition.typeConstraint?.text ?? ''
})

const UNARY_TESTS = ['allowedValues', 'typeConstraint']

export const CREATE = 'cib.itemDefinition.create'
export const UPDATE = 'cib.itemDefinition.update'
export const DELETE = 'cib.itemDefinition.delete'

/** Adds an item definition to the file: { definitions, itemDefinition }. */
export class CreateItemDefinitionHandler {
	execute({ definitions, itemDefinition }) {
		itemDefinition.$parent = definitions
		definitions.get('itemDefinition').push(itemDefinition)
		return []
	}

	revert({ definitions, itemDefinition }) {
		const list = definitions.get('itemDefinition')
		list.splice(list.indexOf(itemDefinition), 1)
		return []
	}
}

/** Removes an item definition from the file: { definitions, itemDefinition }; what refers to it stays. */
export class DeleteItemDefinitionHandler {
	execute(context) {
		const list = context.definitions.get('itemDefinition')
		context.index = list.indexOf(context.itemDefinition)
		if (context.index >= 0) list.splice(context.index, 1)
		return []
	}

	revert({ definitions, itemDefinition, index }) {
		if (index >= 0) definitions.get('itemDefinition').splice(index, 0, itemDefinition)
		return []
	}
}

/**
 * Changes an item definition: { definitions, itemDefinition, form } with the values of formOf. Allowed
 * values and the type constraint are unary tests, gone when empty. A new name is given to every typeRef
 * of the file that used the old one.
 */
export class UpdateItemDefinitionHandler {
	constructor(moddle) {
		this._moddle = moddle
	}

	execute(context) {
		const { definitions, itemDefinition, form } = context
		const old = formOf(itemDefinition)
		context.oldProperties = {
			name: itemDefinition.name, typeRef: itemDefinition.typeRef, isCollection: itemDefinition.isCollection,
			allowedValues: itemDefinition.allowedValues, typeConstraint: itemDefinition.typeConstraint
		}
		context.renamed = form.name !== old.name && old.name ? usagesOf(definitions, old.name) : []

		itemDefinition.name = form.name
		itemDefinition.typeRef = form.typeRef || undefined
		itemDefinition.isCollection = form.isCollection || undefined
		for (const property of UNARY_TESTS) {
			const text = form[property]?.trim()
			if (text === old[property]) continue
			itemDefinition[property] = text ? this._unaryTests(text, itemDefinition) : undefined
		}
		for (const element of context.renamed) {
			element.typeRef = form.name
		}
		return []
	}

	revert(context) {
		const { itemDefinition, oldProperties, renamed } = context
		Object.assign(itemDefinition, oldProperties)
		for (const element of renamed) {
			element.typeRef = oldProperties.name
		}
		return []
	}

	_unaryTests(text, parent) {
		const unaryTests = this._moddle.create('dmn:UnaryTests', { text })
		if (this._moddle.ids) unaryTests.id = this._moddle.ids.nextPrefixed('UnaryTests_', unaryTests)
		unaryTests.$parent = parent
		return unaryTests
	}
}
UpdateItemDefinitionHandler.$inject = ['moddle']

/** Registers the commands with the DRD. */
export class ItemDefinitionCommands {
	constructor(commandStack) {
		commandStack.registerHandler(CREATE, CreateItemDefinitionHandler)
		commandStack.registerHandler(UPDATE, UpdateItemDefinitionHandler)
		commandStack.registerHandler(DELETE, DeleteItemDefinitionHandler)
	}
}
ItemDefinitionCommands.$inject = ['commandStack']

/** For the additionalModules of the DRD view of a modeler: item definitions can be changed. */
export const ItemDefinitionCommandsModule = {
	__init__: ['cibItemDefinitionCommands'],
	cibItemDefinitionCommands: ['type', ItemDefinitionCommands]
}

/**
 * A new item definition, not yet in the file: of type string, named "tType", "tType2", … whichever is free.
 * @param {object} moddle the moddle of the dmn-js instance, with its ids
 * @param {object} definitions the definitions of the file
 */
export const newItemDefinition = (moddle, definitions) => {
	const taken = new Set(itemDefinitionsOf(definitions).map(itemDefinition => itemDefinition.name))
	let name = 'tType'
	for (let number = 2; taken.has(name); number++) name = `tType${number}`
	const itemDefinition = moddle.create('dmn:ItemDefinition', { name, typeRef: 'string' })
	if (moddle.ids) itemDefinition.id = moddle.ids.nextPrefixed('ItemDefinition_', itemDefinition)
	return itemDefinition
}

/**
 * What is wrong with a name for an item definition, as a translation key, or null.
 * FEEL names cannot contain these characters or start with a digit.
 */
export const nameProblem = (name, definitions, itemDefinition) => {
	if (!name?.trim()) return 'dataTypes.nameRequired'
	if (/^\d|[;,:()[\]{}=<>!"@#$%&|^~`\\?]/.test(name)) return 'dataTypes.nameInvalid'
	if (itemDefinitionsOf(definitions).some(other => other !== itemDefinition && other.name === name)) return 'dataTypes.nameTaken'
	return null
}
