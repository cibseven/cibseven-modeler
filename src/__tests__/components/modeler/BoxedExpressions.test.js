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
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { DmnModdle } from 'dmn-moddle'
import DmnJS from 'dmn-js/lib/Modeler'
import { dmnModdleExtensions } from '../../../utils/dmnModdleExtension.js'
import { toDmn13 } from '../../../utils/dmnVersion.js'
import {
	isDmn14BoxedExpression, rowsOf, BoxedExpressionsModule, BoxedExpressionsDrillDownModule, BoxedExpressionDrillDown, withBoxedExpressionViews,
	BoxedExpressionsEditingModule, BoxedExpressionReplaceMenu, BoxedExpressionsReplaceModule, createBoxedExpression, KINDS
} from '../../../components/modeler/boxed-expressions/BoxedExpressions.js'

const literal = text => `<literalExpression><text>${text}</text></literalExpression>`

// A DMN 1.4 file with every boxed expression of DMN 1.4, a decision table and a literal expression;
// without a DRD, so that dmn-js opens a decision first, which jsdom can render
const DMN14 = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20211108/MODEL/" id="Group" name="Group" namespace="http://camunda.org/schema/1.0/dmn">
  <decision id="price" name="Group price">
    <variable name="price" typeRef="number" />
    <conditional id="priceConditional">
      <if>${literal('count(children) &gt;= 2')}</if>
      <then>${literal('sum(prices) * 0.8')}</then>
      <else>${literal('sum(prices)')}</else>
    </conditional>
  </decision>
  <decision id="children" name="Children">
    <filter id="childrenFilter">
      <in>${literal('ages')}</in>
      <match>${literal('item &lt; 14')}</match>
    </filter>
  </decision>
  <decision id="prices" name="Prices">
    <for id="pricesFor" iteratorVariable="age">
      <in typeRef="tNumberList">${literal('ages')}</in>
      <return>
        <conditional id="memberPrice">
          <if>${literal('age &lt; 14')}</if>
          <then>${literal('10')}</then>
          <else>${literal('20')}</else>
        </conditional>
      </return>
    </for>
  </decision>
  <decision id="allAdults" name="All adults">
    <every id="allAdultsEvery" iteratorVariable="age">
      <in>${literal('ages')}</in>
      <satisfies>${literal('age &gt;= 18')}</satisfies>
    </every>
  </decision>
  <decision id="anyChild" name="Any child">
    <some id="anyChildSome">
      <in>${literal('ages')}</in>
      <satisfies><context id="nested" /></satisfies>
    </some>
  </decision>
  <decision id="unfinished" name="Unfinished">
    <filter id="unfinishedFilter"><in>${literal('ages')}</in></filter>
  </decision>
  <decision id="table" name="Table">
    <decisionTable id="decisionTable"><output id="out" name="out" typeRef="string" /></decisionTable>
  </decision>
  <decision id="literal" name="Literal">
    <literalExpression id="literalExpression"><text>1</text></literalExpression>
  </decision>
</definitions>`

const readDecisions = async () => {
	const { rootElement } = await new DmnModdle(dmnModdleExtensions).fromXML(toDmn13(DMN14).xml, 'dmn:Definitions')
	return Object.fromEntries(rootElement.drgElement.map(decision => [decision.id, decision]))
}

describe('BoxedExpressions', () => {
	describe('isDmn14BoxedExpression', () => {
		it('is true for the boxed expressions DMN 1.4 added only', async () => {
			const decisions = await readDecisions()
			expect(['price', 'children', 'prices', 'allAdults', 'anyChild'].map(id => isDmn14BoxedExpression(decisions[id].decisionLogic)))
				.toEqual([true, true, true, true, true])
			expect(isDmn14BoxedExpression(decisions.table.decisionLogic)).toBe(false)
			expect(isDmn14BoxedExpression(decisions.literal.decisionLogic)).toBe(false)
			expect(isDmn14BoxedExpression(undefined)).toBe(false)
		})
	})

	describe('rowsOf', () => {
		const labels = rows => rows.map(row => row.label)

		it('gives the rows of each boxed expression in the order of the DMN notation', async () => {
			const decisions = await readDecisions()
			expect(labels(rowsOf(decisions.price.decisionLogic))).toEqual(['if', 'then', 'else'])
			expect(labels(rowsOf(decisions.children.decisionLogic))).toEqual(['in', 'match'])
			expect(labels(rowsOf(decisions.prices.decisionLogic))).toEqual(['for', 'in', 'return'])
			expect(labels(rowsOf(decisions.allAdults.decisionLogic))).toEqual(['every', 'in', 'satisfies'])
			expect(labels(rowsOf(decisions.anyChild.decisionLogic))).toEqual(['some', 'in', 'satisfies'])
		})

		it('names the iterator variable and the type of what it iterates over', async () => {
			const [variable, collection, result] = rowsOf((await readDecisions()).prices.decisionLogic)
			expect(variable.variable).toBe('age')
			expect(collection.typeRef).toBe('tNumberList')
			expect(collection.expression.text).toBe('ages')
			expect(result.expression.$type).toBe('dmn:Conditional')
		})
	})

	describe('BoxedExpressionDrillDown', () => {
		const shapeOf = decision => ({ businessObject: decision })

		it('offers the drill-down on a decision with a boxed expression of DMN 1.4 only', async () => {
			const decisions = await readDecisions()
			const listeners = {}
			const eventBus = { on: (event, listener) => { listeners[event] = listener } }
			const drillDown = { addOverlay: vi.fn() }
			new BoxedExpressionDrillDown(eventBus, drillDown)

			for (const id of ['price', 'table', 'literal']) {
				listeners['shape.added']({ element: shapeOf(decisions[id]) })
			}

			expect(drillDown.addOverlay).toHaveBeenCalledTimes(1)
			expect(drillDown.addOverlay).toHaveBeenCalledWith(shapeOf(decisions.price), 'dmn-icon-literal-expression', 'Open boxed expression')
		})

		it('is a DRD module that runs on start', () => {
			expect(BoxedExpressionsDrillDownModule.__init__).toEqual(['cibBoxedExpressionDrillDown'])
			expect(BoxedExpressionsDrillDownModule.cibBoxedExpressionDrillDown).toEqual(['type', BoxedExpressionDrillDown])
		})
	})

	// dmn-js itself, with the views: it renders the boxed expression view as HTML
	describe('in dmn-js', () => {
		let container
		let modeler

		beforeEach(async () => {
			container = document.createElement('div')
			document.body.appendChild(container)
			modeler = new (withBoxedExpressionViews(DmnJS))({
				container,
				moddleExtensions: dmnModdleExtensions,
				boxedExpression: { additionalModules: [BoxedExpressionsModule] }
			})
			await modeler.importXML(toDmn13(DMN14).xml)
		})

		afterEach(() => {
			modeler.destroy()
			container.remove()
		})

		const open = async id => {
			await modeler.open(modeler.getViews().find(view => view.element.id === id))
			return container.querySelector('.dmn-boxed-expression-container')
		}
		const rowTexts = box => [...box.querySelectorAll(':scope > .cib-boxed-row')]
			.map(row => [...row.children].map(cell => cell.textContent))

		it('opens every decision with a boxed expression of DMN 1.4 in the boxed expression view', () => {
			const viewTypes = Object.fromEntries(modeler.getViews().map(view => [view.element.id, view.type]))
			expect(viewTypes).toMatchObject({
				price: 'boxedExpression', children: 'boxedExpression', prices: 'boxedExpression', allAdults: 'boxedExpression',
				anyChild: 'boxedExpression', table: 'decisionTable', literal: 'literalExpression'
			})
		})

		it('shows a conditional', async () => {
			const view = await open('price')
			const box = view.querySelector('.cib-boxed-conditional')
			expect(box.dataset.elementId).toBe('priceConditional')
			expect(rowTexts(box)).toEqual([['if', 'count(children) >= 2'], ['then', 'sum(prices) * 0.8'], ['else', 'sum(prices)']])
		})

		it('shows a filter', async () => {
			const view = await open('children')
			expect(rowTexts(view.querySelector('.cib-boxed-filter'))).toEqual([['in', 'ages'], ['match', 'item < 14']])
		})

		it('shows a for with the type of its collection and a nested conditional', async () => {
			const view = await open('prices')
			const box = view.querySelector('.cib-boxed-for')
			const [variable, collection, result] = rowTexts(box)
			expect(variable).toEqual(['for', 'age'])
			expect(collection).toEqual(['in: tNumberList', 'ages'])
			expect(result[0]).toBe('return')
			expect(rowTexts(box.querySelector('.cib-boxed-conditional'))).toEqual([['if', 'age < 14'], ['then', '10'], ['else', '20']])
		})

		it('shows an every', async () => {
			const view = await open('allAdults')
			expect(rowTexts(view.querySelector('.cib-boxed-every'))).toEqual([['every', 'age'], ['in', 'ages'], ['satisfies', 'age >= 18']])
		})

		it('shows a some without a variable, and hands an expression it does not know to dmn-js', async () => {
			const view = await open('anyChild')
			const [variable, , condition] = rowTexts(view.querySelector('.cib-boxed-some'))
			expect(variable).toEqual(['some', '<unnamed>'])
			// dmn-js has no component for a context: its fallback says so
			expect(condition[1]).toContain('dmn:Context is not supported')
		})

		it('shows a dash where an expression is missing', async () => {
			const view = await open('unfinished')
			expect(rowTexts(view.querySelector('.cib-boxed-filter'))).toEqual([['in', 'ages'], ['match', '–']])
		})

		it('shows the expressions read-only: nothing in them can be edited', async () => {
			const view = await open('price')
			const box = view.querySelector('.cib-boxed-conditional')
			expect(box.querySelectorAll('[contenteditable], input, textarea')).toHaveLength(0)
		})

		it('shows the name and the result variable of the decision as dmn-js does around a boxed expression', async () => {
			const view = await open('price')
			expect(view.querySelector('.element-properties .element-name').value).toBe('Group price')
			expect(view.querySelector('.element-variable-name').textContent).toContain('price')
		})
	})

	describe('createBoxedExpression', () => {
		const moddle = () => {
			const instance = new DmnModdle(dmnModdleExtensions)
			let next = 0
			instance.ids = { nextPrefixed: prefix => `${prefix}${++next}` }
			return instance
		}

		it.each(KINDS.map(kind => [kind.type, kind]))('creates a %s with an empty literal expression in each part', (type, kind) => {
			const expression = createBoxedExpression(moddle(), type)

			expect(expression.$type).toBe(type)
			expect(expression.id).toMatch(new RegExp(`^${type.split(':')[1]}_`))
			for (const part of kind.parts) {
				expect(expression[part].$parent).toBe(expression)
				expect(expression[part].value.$type).toBe('dmn:LiteralExpression')
				expect(expression[part].value.text).toBe('')
				expect(expression[part].value.$parent).toBe(expression[part])
			}
			expect(expression.iteratorVariable).toBe(kind.iterator ? 'item' : undefined)
		})

		it('makes the collection of an iterator typed, the one of a filter not', () => {
			expect(createBoxedExpression(moddle(), 'dmn:For').in.$type).toBe('dmn:TypedChildExpression')
			expect(createBoxedExpression(moddle(), 'dmn:Filter').in.$type).toBe('dmn:ChildExpression')
		})

		it('creates elements without ids where the moddle has no id generator', () => {
			expect(createBoxedExpression(new DmnModdle(dmnModdleExtensions), 'dmn:Conditional').id).toBeUndefined()
		})
	})

	describe('BoxedExpressionReplaceMenu', () => {
		const setUp = (allowed = true) => {
			const popupMenu = { registerProvider: vi.fn() }
			const drdFactory = { create: (type, attrs) => ({ $type: type, ...attrs }) }
			const moddle = new DmnModdle(dmnModdleExtensions)
			const replace = { replaceElement: vi.fn(() => 'replaced') }
			const rules = { allowed: vi.fn(() => allowed) }
			const menu = new BoxedExpressionReplaceMenu(popupMenu, drdFactory, moddle, replace, rules, label => `t:${label}`)
			return { menu, popupMenu, replace, rules }
		}

		it('adds itself to the menu that changes what a decision is', () => {
			const { menu, popupMenu } = setUp()
			expect(popupMenu.registerProvider).toHaveBeenCalledWith('dmn-replace', menu)
			expect(BoxedExpressionsReplaceModule.cibBoxedExpressionReplaceMenu).toEqual(['type', BoxedExpressionReplaceMenu])
		})

		it('offers every boxed expression of DMN 1.4 but the one the decision is', async () => {
			const { menu } = setUp()
			const decisions = await readDecisions()
			const entries = menu.getPopupMenuEntries({ businessObject: decisions.price })
			expect(Object.keys(entries)).toEqual(['replace-with-filter', 'replace-with-for', 'replace-with-every', 'replace-with-some'])
			expect(entries['replace-with-for']).toMatchObject({ label: 't:For', className: 'dmn-icon-literal-expression' })
			expect(Object.keys(menu.getPopupMenuEntries({ businessObject: decisions.table }))).toHaveLength(5)
		})

		it('offers nothing for other elements or where the decision may not be replaced', async () => {
			expect(setUp().menu.getPopupMenuEntries({ businessObject: { $instanceOf: () => false } })).toEqual({})
			expect(setUp(false).menu.getPopupMenuEntries({ businessObject: (await readDecisions()).table })).toEqual({})
		})

		it('replaces the decision with one of the same name that has the boxed expression and a result variable', async () => {
			const { menu, replace } = setUp()
			const element = { businessObject: (await readDecisions()).table, width: 180, height: 80 }

			expect(menu.getPopupMenuEntries(element)['replace-with-every'].action()).toBe('replaced')

			const [replaced, { type, businessObject, width, height }] = replace.replaceElement.mock.calls[0]
			expect(replaced).toBe(element)
			expect([type, width, height]).toEqual(['dmn:Decision', 180, 80])
			expect(businessObject.name).toBe('Table')
			expect(businessObject.decisionLogic.$type).toBe('dmn:Every')
			expect(businessObject.decisionLogic.$parent).toBe(businessObject)
			expect(businessObject.variable).toMatchObject({ $type: 'dmn:InformationItem', name: 'Table', $parent: businessObject })
		})
	})

	// the dmn-js modeler with the editing module: the parts of a boxed expression can be changed, and undone
	describe('editing in the dmn-js modeler', () => {
		let container
		let modeler

		beforeEach(async () => {
			container = document.createElement('div')
			document.body.appendChild(container)
			modeler = new (withBoxedExpressionViews(DmnJS))({
				container,
				moddleExtensions: dmnModdleExtensions,
				boxedExpression: { additionalModules: [BoxedExpressionsModule, BoxedExpressionsEditingModule] }
			})
			await modeler.importXML(toDmn13(DMN14).xml)
		})

		afterEach(() => {
			modeler.destroy()
			container.remove()
		})

		const open = async id => {
			await modeler.open(modeler.getViews().find(view => view.element.id === id))
			return container.querySelector('.dmn-boxed-expression-container')
		}
		const decision = id => modeler.getDefinitions().drgElement.find(element => element.id === id)
		const kindSelects = box => [...box.querySelectorAll(':scope > .cib-boxed-row > .cib-boxed-value > .cib-boxed-kind')]
		const change = (element, value, event = 'change') => {
			element.value = value
			element.dispatchEvent(new Event(event, { bubbles: true }))
		}

		it('edits each part with the FEEL editor of dmn-js and says what the part is', async () => {
			const box = (await open('price')).querySelector('.cib-boxed-conditional')
			expect(box.classList).toContain('cib-boxed-editing')
			expect(kindSelects(box).map(select => select.value))
				.toEqual(['literal', 'literal', 'literal'])
			expect(box.querySelectorAll('[contenteditable="true"]')).toHaveLength(3)
			expect(box.textContent).toContain('sum(prices) * 0.8')
		})

		it('turns a part into another boxed expression, which can be undone', async () => {
			const view = await open('price')
			const [, then] = kindSelects(view.querySelector('.cib-boxed-conditional'))

			change(then, 'filter')

			const thenPart = decision('price').decisionLogic.then
			expect(thenPart.value.$type).toBe('dmn:Filter')
			expect(thenPart.value.$parent).toBe(thenPart)
			expect(view.querySelector('.cib-boxed-conditional .cib-boxed-filter')).not.toBeNull()

			modeler.getActiveViewer().get('commandStack').undo()

			expect(decision('price').decisionLogic.then.value.text).toBe('sum(prices) * 0.8')
			expect(view.querySelector('.cib-boxed-conditional .cib-boxed-filter')).toBeNull()
		})

		it('turns a nested boxed expression back into a literal expression', async () => {
			const view = await open('prices')
			const returnKind = kindSelects(view.querySelector('.cib-boxed-for')).pop()
			expect(returnKind.value).toBe('conditional')

			change(returnKind, 'literal')

			expect(decision('prices').decisionLogic.return.value).toMatchObject({ $type: 'dmn:LiteralExpression', text: '' })
		})

		it('changes nothing when the kind a part already is is chosen', async () => {
			const view = await open('price')
			const before = decision('price').decisionLogic.if.value
			change(view.querySelector('.cib-boxed-kind'), 'literal')
			expect(decision('price').decisionLogic.if.value).toBe(before)
		})

		it('renames the iterator variable', async () => {
			const view = await open('prices')
			change(view.querySelector('.cib-boxed-variable-input'), 'member')
			expect(decision('prices').decisionLogic.iteratorVariable).toBe('member')
		})

		it('sets and clears the type of the collection of an iterator', async () => {
			const view = await open('prices')
			const input = view.querySelector('.cib-boxed-type-input input')
			expect(input.value).toBe('tNumberList')

			change(input, 'number', 'input')
			expect(decision('prices').decisionLogic.in.typeRef).toBe('number')

			change(input, '', 'input')
			expect(decision('prices').decisionLogic.in.typeRef).toBeUndefined()
		})

		it('shows a part that has no expression as a dash, without a kind to choose', async () => {
			const view = await open('unfinished')
			const rows = view.querySelectorAll('.cib-boxed-filter > .cib-boxed-row')
			expect(rows[1].querySelector('.cib-boxed-kind')).toBeNull()
			expect(rows[1].textContent).toContain('–')
		})
	})
})
