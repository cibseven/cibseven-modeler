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

// The boxed expressions DMN 1.4 added (conditional, filter, for, every, some), which dmn-moddle reads
// through dmnModdleExtension.js and dmn-js has no view for:
// - a component for the boxed expression view of dmn-js, which looks its components up by expression
// - a drill-down from the decision in the DRD
// - a view provider, so that dmn-js opens these decisions in the boxed expression view
// They are read-only. With the editing modules (BoxedExpressionsEditingModule in the boxed expression
// view, BoxedExpressionsReplaceModule in the DRD) a decision can be turned into one of them, and their
// parts edited: the FEEL of each part, the iterator variable, the type of the collection, and what a
// part is (a literal expression or another of these boxed expressions).
// Only the Drools DMN plugin evaluates them; the built-in engine cannot deploy such decisions.

// Inferno, as the dmn-js views use it (the same copy: dmn-js renders the components)
import { createVNode, createComponentVNode, createTextVNode } from 'inferno'
import { is, getBoxedExpression } from 'dmn-js-shared/lib/util/ModelUtil'
import Input from 'dmn-js-shared/lib/components/Input'
import InputSelect from 'dmn-js-shared/lib/components/InputSelect'
import Select from 'dmn-js-shared/lib/components/Select'
import { withChangeSupport } from 'dmn-js-boxed-expression/lib/util/withChangeSupport'

const HTML_ELEMENT = 1
const COMPONENT = 2
const UNKNOWN_CHILDREN = 0

const h = (tag, className, children, props) => createVNode(HTML_ELEMENT, tag, className, children, UNKNOWN_CHILDREN, props)
const componentNode = (type, props) => createComponentVNode(COMPONENT, type, props)

/** The boxed expressions of DMN 1.4, with the parts each one has, in the order of the DMN notation. */
export const KINDS = [
	{ type: 'dmn:Conditional', id: 'conditional', label: 'Conditional', parts: ['if', 'then', 'else'] },
	{ type: 'dmn:Filter', id: 'filter', label: 'Filter', parts: ['in', 'match'] },
	{ type: 'dmn:For', id: 'for', label: 'For', parts: ['in', 'return'], iterator: true },
	{ type: 'dmn:Every', id: 'every', label: 'Every', parts: ['in', 'satisfies'], iterator: true },
	{ type: 'dmn:Some', id: 'some', label: 'Some', parts: ['in', 'satisfies'], iterator: true }
]
const kindOf = expression => KINDS.find(kind => is(expression, kind.type))

/** Whether the expression is one of the boxed expressions DMN 1.4 added. */
export const isDmn14BoxedExpression = expression => !!expression && !!kindOf(expression)

const child = (label, childExpression) => ({ label, box: childExpression, expression: childExpression?.value, typeRef: childExpression?.typeRef })

/**
 * The rows of a boxed expression, in the order of the DMN notation: a keyword and what it applies
 * to. The iterators name their variable in the first row.
 */
export const rowsOf = expression => {
	const kind = kindOf(expression)
	const rows = kind.parts.map(part => child(part, expression[part]))
	return kind.iterator ? [{ label: kind.id, variable: expression.iteratorVariable }, ...rows] : rows
}

// The parts of a boxed expression, the elements a change of which shows in it
const partsOf = expression => kindOf(expression).parts.map(part => expression[part]).filter(Boolean)

/**
 * A new boxed expression of the given type: each part an empty literal expression, the iterator
 * variable "item". The elements get ids as dmn-js gives them.
 * @param {object} moddle the moddle of the dmn-js instance, with its ids
 * @param {string} type e.g. 'dmn:Conditional'
 */
export const createBoxedExpression = (moddle, type) => {
	const create = (elementType, attrs) => {
		const element = moddle.create(elementType, attrs)
		if (moddle.ids && element.$descriptor.properties.some(property => property.name === 'id')) {
			element.id = moddle.ids.nextPrefixed(`${elementType.split(':')[1]}_`, element)
		}
		return element
	}
	const kind = KINDS.find(candidate => candidate.type === type)
	const expression = create(type, kind.iterator ? { iteratorVariable: 'item' } : {})
	for (const part of kind.parts) {
		const box = create(part === 'in' && kind.iterator ? 'dmn:TypedChildExpression' : 'dmn:ChildExpression')
		box.$parent = expression
		box.value = create('dmn:LiteralExpression', { text: '' })
		box.value.$parent = box
		expression[part] = box
	}
	return expression
}

const isEditing = context => !!context.injector.get('cibBoxedExpressionEditing', false) && !!context.injector.get('modeling', false)

function BoxedExpression({ expression }, context) {
	const editing = isEditing(context)
	return h('div', `cib-boxed-expression cib-boxed-${kindOf(expression).id}${editing ? ' cib-boxed-editing' : ''}`,
		rowsOf(expression).map(row => componentNode(Row, { row, expression, editing })), { 'data-element-id': expression.id })
}

// Shown again when the boxed expression or one of its parts changes
const BoxedExpressionComponent = withChangeSupport(BoxedExpression, ({ expression }) => [expression, ...partsOf(expression)])

function Row({ row, expression, editing }) {
	const isVariable = 'variable' in row
	let label = row.typeRef && !editing ? [createTextVNode(row.label), h('span', 'cib-boxed-type', `: ${row.typeRef}`)] : row.label
	if (editing && is(row.box, 'dmn:TypedChildExpression')) {
		label = [createTextVNode(row.label), componentNode(TypeRefEditor, { box: row.box })]
	}
	let value
	if (isVariable) {
		value = editing ? componentNode(IteratorVariableEditor, { expression }) : h('div', 'cib-boxed-variable', row.variable || '<unnamed>')
	} else if (editing && row.box) {
		value = [componentNode(KindEditor, { box: row.box }), componentNode(ChildExpression, { expression: row.expression })]
	} else {
		value = componentNode(ChildExpression, { expression: row.expression })
	}
	return h('div', 'cib-boxed-row', [h('div', 'cib-boxed-label', label), h('div', 'cib-boxed-value', value)])
}

// Nested boxed expressions are this view too. Literal expressions are read-only text, or the FEEL
// editor of dmn-js when editing; anything else gets the component dmn-js has for it
function ChildExpression({ expression }, context) {
	if (!expression) {
		return h('div', 'cib-boxed-empty', '–')
	}
	if (isDmn14BoxedExpression(expression)) {
		return componentNode(BoxedExpressionComponent, { expression })
	}
	if (is(expression, 'dmn:LiteralExpression') && !isEditing(context)) {
		return h('div', 'cib-boxed-literal', expression.text ?? '', { 'data-element-id': expression.id })
	}
	return componentNode(context.components.getComponent('expression', { expression }), { expression })
}

function IteratorVariableEditor({ expression }, context) {
	const modeling = context.injector.get('modeling')
	const translate = context.injector.get('translate')
	return componentNode(Input, {
		className: 'cib-boxed-variable-input',
		label: translate('Iterator variable'),
		value: expression.iteratorVariable ?? '',
		onChange: iteratorVariable => modeling.updateProperties(expression, { iteratorVariable })
	})
}

function TypeRefEditor({ box }, context) {
	const modeling = context.injector.get('modeling')
	const dataTypes = context.injector.get('dataTypes')
	const translate = context.injector.get('translate')
	return h('div', 'cib-boxed-type-input', componentNode(InputSelect, {
		label: translate('Type'),
		value: box.typeRef ?? '',
		options: dataTypes.getAll().map(type => ({ label: translate(type), value: type })),
		onChange: typeRef => modeling.updateProperties(box, { typeRef: typeRef || undefined })
	}))
}

// What a part is: a literal expression, or one of the boxed expressions; changing it starts it new
function KindEditor({ box }, context) {
	const moddle = context.injector.get('moddle')
	const translate = context.injector.get('translate')
	const current = kindOf(box.value)?.id ?? (is(box.value, 'dmn:LiteralExpression') ? 'literal' : '')
	const options = [
		...(current ? [] : [{ label: '', value: '' }]),
		{ label: translate('Literal expression'), value: 'literal' },
		...KINDS.map(kind => ({ label: translate(kind.label), value: kind.id }))
	]
	const commandStack = context.injector.get('commandStack')
	const onChange = id => {
		if (!id || id === current) return
		const value = id === 'literal'
			? createLiteralExpression(moddle)
			: createBoxedExpression(moddle, KINDS.find(kind => kind.id === id).type)
		commandStack.execute(REPLACE_PART, { box, value })
	}
	return componentNode(Select, { className: 'cib-boxed-kind', label: translate('Kind of expression'), value: current, options, onChange })
}

const createLiteralExpression = moddle => {
	const literal = moddle.create('dmn:LiteralExpression', { text: '' })
	if (moddle.ids) literal.id = moddle.ids.nextPrefixed('LiteralExpression_', literal)
	return literal
}

/** Registers the view with the boxed expression view of dmn-js. */
export class BoxedExpressionComponentProvider {
	constructor(components) {
		components.onGetComponent('expression', ({ expression }) => isDmn14BoxedExpression(expression) ? BoxedExpressionComponent : undefined)
	}
}
BoxedExpressionComponentProvider.$inject = ['components']

/** For the additionalModules of the boxed expression view. */
export const BoxedExpressionsModule = {
	__init__: ['cibBoxedExpressionComponents'],
	cibBoxedExpressionComponents: ['type', BoxedExpressionComponentProvider]
}

const REPLACE_PART = 'cib.boxedExpression.replacePart'

/**
 * Puts another expression into a part of a boxed expression, undoably. The updateProperties of dmn-js
 * cannot: it takes an object as properties to update in the one there.
 */
export class ReplacePartHandler {
	execute(context) {
		const { box, value } = context
		context.oldValue = box.value
		value.$parent = box
		box.value = value
		return [box]
	}

	revert(context) {
		const { box, oldValue } = context
		box.value = oldValue
		return [box]
	}
}

/** Registers the commands of the editing with the boxed expression view. */
export class BoxedExpressionCommands {
	constructor(commandStack) {
		commandStack.registerHandler(REPLACE_PART, ReplacePartHandler)
	}
}
BoxedExpressionCommands.$inject = ['commandStack']

/** For the additionalModules of the boxed expression view of a modeler: the boxed expressions can be edited. */
export const BoxedExpressionsEditingModule = {
	__init__: ['cibBoxedExpressionCommands'],
	cibBoxedExpressionCommands: ['type', BoxedExpressionCommands],
	cibBoxedExpressionEditing: ['value', true]
}

/** Shows the drill-down of dmn-js on a decision with such a boxed expression, as on a decision table. */
export class BoxedExpressionDrillDown {
	constructor(eventBus, drillDown) {
		eventBus.on('shape.added', ({ element }) => {
			if (isDmn14BoxedExpression(getBoxedExpression(element))) {
				drillDown.addOverlay(element, 'dmn-icon-literal-expression', 'Open boxed expression')
			}
		})
	}
}
BoxedExpressionDrillDown.$inject = ['eventBus', 'drillDown']

/** For the additionalModules of the DRD view. */
export const BoxedExpressionsDrillDownModule = {
	__init__: ['cibBoxedExpressionDrillDown'],
	cibBoxedExpressionDrillDown: ['type', BoxedExpressionDrillDown]
}

/**
 * Adds the boxed expressions to the menu of the DRD that changes what a decision is ("Decision table",
 * "Literal expression"). Like those, it replaces the decision: with the same name and a new id.
 */
export class BoxedExpressionReplaceMenu {
	constructor(popupMenu, drdFactory, moddle, replace, rules, translate) {
		this._drdFactory = drdFactory
		this._moddle = moddle
		this._replace = replace
		this._rules = rules
		this._translate = translate
		popupMenu.registerProvider('dmn-replace', this)
	}

	getPopupMenuEntries(element) {
		const decision = element.businessObject
		if (!is(decision, 'dmn:Decision') || !this._rules.allowed('shape.replace', { element })) {
			return {}
		}
		return Object.fromEntries(KINDS.filter(kind => !is(decision.decisionLogic, kind.type)).map(kind => [`replace-with-${kind.id}`, {
			label: this._translate(kind.label),
			className: 'dmn-icon-literal-expression',
			action: () => this.replaceWith(element, kind.type)
		}]))
	}

	replaceWith(element, type) {
		const name = element.businessObject.name
		const decision = this._drdFactory.create('dmn:Decision', { name })
		const logic = createBoxedExpression(this._moddle, type)
		logic.$parent = decision
		decision.decisionLogic = logic
		const variable = this._drdFactory.create('dmn:InformationItem', { name })
		variable.$parent = decision
		decision.variable = variable
		return this._replace.replaceElement(element, { type: 'dmn:Decision', businessObject: decision, width: element.width, height: element.height })
	}
}
BoxedExpressionReplaceMenu.$inject = ['popupMenu', 'drdFactory', 'moddle', 'replace', 'rules', 'translate']

/** For the additionalModules of the DRD view of a modeler: a decision can be turned into a boxed expression. */
export const BoxedExpressionsReplaceModule = {
	__init__: ['cibBoxedExpressionReplaceMenu'],
	cibBoxedExpressionReplaceMenu: ['type', BoxedExpressionReplaceMenu]
}

/** A dmn-js Modeler or Viewer that opens decisions with these boxed expressions in the boxed expression view. */
export const withBoxedExpressionViews = DmnJS => class extends DmnJS {
	_getViewProviders() {
		return super._getViewProviders().map(provider => provider.id !== 'boxedExpression' ? provider : {
			...provider,
			opens: element => provider.opens(element) || (is(element, 'dmn:Decision') && isDmn14BoxedExpression(element.decisionLogic))
		})
	}
}
