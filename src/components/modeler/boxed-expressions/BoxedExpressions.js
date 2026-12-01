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

// Read-only views of the boxed expressions DMN 1.4 added (conditional, filter, for, every, some),
// which dmn-moddle reads through dmnModdleExtension.js and dmn-js has no view for:
// - a component for the boxed expression view of dmn-js, which looks its components up by expression
// - a drill-down from the decision in the DRD
// - a view provider, so that dmn-js opens these decisions in the boxed expression view
// They show the expressions; changing them is left to the XML editor.

// Inferno, as the dmn-js views use it (the same copy: dmn-js renders the components)
import { createVNode, createComponentVNode, createTextVNode } from 'inferno'
import { is, getBoxedExpression } from 'dmn-js-shared/lib/util/ModelUtil'

const HTML_ELEMENT = 1
const COMPONENT = 2
const UNKNOWN_CHILDREN = 0

const h = (tag, className, children, props) => createVNode(HTML_ELEMENT, tag, className, children, UNKNOWN_CHILDREN, props)
const componentNode = (type, props) => createComponentVNode(COMPONENT, type, props)

const TYPES = ['dmn:Conditional', 'dmn:Filter', 'dmn:For', 'dmn:Every', 'dmn:Some']

/** Whether the expression is one of the boxed expressions DMN 1.4 added. */
export const isDmn14BoxedExpression = expression => !!expression && TYPES.some(type => is(expression, type))

const child = (label, childExpression) => ({ label, expression: childExpression?.value, typeRef: childExpression?.typeRef })

/**
 * The rows of a boxed expression, in the order of the DMN notation: a keyword and what it applies
 * to. The iterators name their variable in the first row.
 */
export const rowsOf = expression => {
	if (is(expression, 'dmn:Conditional')) {
		return [child('if', expression.if), child('then', expression.then), child('else', expression.else)]
	}
	if (is(expression, 'dmn:Filter')) {
		return [child('in', expression.in), child('match', expression.match)]
	}
	const keyword = is(expression, 'dmn:For') ? 'for' : is(expression, 'dmn:Every') ? 'every' : 'some'
	return [
		{ label: keyword, variable: expression.iteratorVariable },
		child('in', expression.in),
		is(expression, 'dmn:For') ? child('return', expression.return) : child('satisfies', expression.satisfies)
	]
}

function BoxedExpression({ expression }) {
	const rows = rowsOf(expression)
	return h('div', `cib-boxed-expression cib-boxed-${expression.$type.split(':')[1].toLowerCase()}`, rows.map(row => componentNode(Row, { row })), {
		'data-element-id': expression.id
	})
}

function Row({ row }) {
	const label = row.typeRef ? [createTextVNode(row.label), h('span', 'cib-boxed-type', `: ${row.typeRef}`)] : row.label
	const value = 'variable' in row
		? h('div', 'cib-boxed-variable', row.variable || '<unnamed>')
		: componentNode(ChildExpression, { expression: row.expression })
	return h('div', 'cib-boxed-row', [h('div', 'cib-boxed-label', label), h('div', 'cib-boxed-value', value)])
}

// Nested boxed expressions are this view too, literal expressions read-only text; anything else
// gets the component dmn-js has for it
function ChildExpression({ expression }, context) {
	if (!expression) {
		return h('div', 'cib-boxed-empty', '–')
	}
	if (isDmn14BoxedExpression(expression)) {
		return componentNode(BoxedExpression, { expression })
	}
	if (is(expression, 'dmn:LiteralExpression')) {
		return h('div', 'cib-boxed-literal', expression.text ?? '', { 'data-element-id': expression.id })
	}
	return componentNode(context.components.getComponent('expression', { expression }), { expression })
}

/** Registers the view with the boxed expression view of dmn-js. */
export class BoxedExpressionComponentProvider {
	constructor(components) {
		components.onGetComponent('expression', ({ expression }) => isDmn14BoxedExpression(expression) ? BoxedExpression : undefined)
	}
}
BoxedExpressionComponentProvider.$inject = ['components']

/** For the additionalModules of the boxed expression view. */
export const BoxedExpressionsModule = {
	__init__: ['cibBoxedExpressionComponents'],
	cibBoxedExpressionComponents: ['type', BoxedExpressionComponentProvider]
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

/** A dmn-js Modeler or Viewer that opens decisions with these boxed expressions in the boxed expression view. */
export const withBoxedExpressionViews = DmnJS => class extends DmnJS {
	_getViewProviders() {
		return super._getViewProviders().map(provider => provider.id !== 'boxedExpression' ? provider : {
			...provider,
			opens: element => provider.opens(element) || (is(element, 'dmn:Decision') && isDmn14BoxedExpression(element.decisionLogic))
		})
	}
}
