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
	isDmn14BoxedExpression, rowsOf, BoxedExpressionsModule, BoxedExpressionsDrillDownModule, BoxedExpressionDrillDown, withBoxedExpressionViews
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
})
