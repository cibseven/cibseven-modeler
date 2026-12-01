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
import { describe, it, expect } from 'vitest'
import { DmnModdle } from 'dmn-moddle'
import dmn13 from 'dmn-moddle/resources/dmn/json/dmn13.json'
import dmndi13 from 'dmn-moddle/resources/dmn/json/dmndi13.json'
import { dmnModdleExtensions, dmnPackage, dmndiPackage } from '../../utils/dmnModdleExtension.js'
import { toDmn13, fromDmn13 } from '../../utils/dmnVersion.js'

const literal = (id, text) => `<literalExpression id="${id}"><text>${text}</text></literalExpression>`

// A DMN 1.5 file with every model element DMN 1.4 and 1.5 added
const DMN15 = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20230324/MODEL/" id="GroupTicket" name="Group ticket" namespace="http://camunda.org/schema/1.0/dmn">
  <itemDefinition id="tAge" name="tAge">
    <typeRef>number</typeRef>
    <typeConstraint id="tAgeConstraint"><text>[0..120]</text></typeConstraint>
  </itemDefinition>
  <decision id="children" name="Children">
    <filter id="childrenFilter">
      <in id="childrenIn">${literal('childrenList', 'ages')}</in>
      <match id="childrenMatch">${literal('childrenCondition', 'item &lt; 14')}</match>
    </filter>
  </decision>
  <decision id="prices" name="Prices">
    <for id="pricesFor" iteratorVariable="age">
      <in id="pricesIn" typeRef="tNumberList">${literal('pricesList', 'ages')}</in>
      <return id="pricesReturn">
        <conditional id="priceConditional">
          <if id="priceIf">${literal('priceIsChild', 'age &lt; 14')}</if>
          <then id="priceThen">${literal('priceChild', '10')}</then>
          <else id="priceElse">${literal('priceAdult', '20')}</else>
        </conditional>
      </return>
    </for>
  </decision>
  <decision id="allAdults" name="All adults">
    <every id="allAdultsEvery" iteratorVariable="age">
      <in id="allAdultsIn">${literal('allAdultsList', 'ages')}</in>
      <satisfies id="allAdultsSatisfies">${literal('allAdultsCondition', 'age &gt;= 18')}</satisfies>
    </every>
  </decision>
  <decision id="anyChild" name="Any child">
    <some id="anyChildSome" iteratorVariable="age">
      <in id="anyChildIn">${literal('anyChildList', 'ages')}</in>
      <satisfies id="anyChildSatisfies">${literal('anyChildCondition', 'age &lt; 14')}</satisfies>
    </some>
  </decision>
</definitions>`

const read = (moddle, xml) => moddle.fromXML(toDmn13(xml).xml, 'dmn:Definitions')
const write = async (moddle, definitions) => fromDmn13((await moddle.toXML(definitions)).xml, '1.5')
const decision = (definitions, id) => definitions.drgElement.find(element => element.id === id)

describe('dmnModdleExtensions', () => {
  it('replaces the DMN 1.3 and DMNDI 1.3 packages of dmn-moddle, which it extends', () => {
    expect(dmnModdleExtensions).toEqual({ dmn: dmnPackage, dmndi: dmndiPackage })
    expect([dmnPackage.uri, dmnPackage.prefix]).toEqual([dmn13.uri, 'dmn'])
    expect([dmndiPackage.uri, dmndiPackage.prefix]).toEqual([dmndi13.uri, 'dmndi'])
    // every DMN 1.3 and DMNDI 1.3 type is still there
    expect(dmnPackage.types.map(type => type.name)).toEqual(expect.arrayContaining(dmn13.types.map(type => type.name)))
    expect(dmndiPackage.types.map(type => type.name)).toEqual(dmndi13.types.map(type => type.name))
  })

  it('does not change the packages of dmn-moddle themselves', () => {
    const itemDefinition = dmn13.types.find(type => type.name === 'ItemDefinition')
    expect(itemDefinition.properties.map(p => p.name)).not.toContain('typeConstraint')
    const diagram = dmndi13.types.find(type => type.name === 'DMNDiagram')
    expect(diagram.properties.map(p => p.name)).not.toContain('useAlternativeInputDataShape')
  })

  it('leaves the elements out without it, as dmn-js would', async () => {
    const { warnings } = await read(new DmnModdle(), DMN15)
    expect(warnings.map(w => w.message).join('\n')).toMatch(/typeConstraint|filter|conditional/)
  })

  describe('reading', () => {
    const moddle = new DmnModdle(dmnModdleExtensions)

    it('reads every DMN 1.4 and 1.5 element without a warning', async () => {
      const { warnings } = await read(moddle, DMN15)
      expect(warnings).toEqual([])
    })

    it('reads a filter', async () => {
      const { rootElement } = await read(moddle, DMN15)
      const filter = decision(rootElement, 'children').decisionLogic
      expect(filter.$type).toBe('dmn:Filter')
      expect(filter.in.value.text).toBe('ages')
      expect(filter.match.value.text).toBe('item < 14')
    })

    it('reads a for with its iterator variable, a typed in and a conditional to return', async () => {
      const { rootElement } = await read(moddle, DMN15)
      const forExpression = decision(rootElement, 'prices').decisionLogic
      expect(forExpression.$type).toBe('dmn:For')
      expect(forExpression.iteratorVariable).toBe('age')
      expect(forExpression.in.typeRef).toBe('tNumberList')
      const conditional = forExpression.return.value
      expect(conditional.$type).toBe('dmn:Conditional')
      expect([conditional.if, conditional.then, conditional.else].map(child => child.value.text)).toEqual(['age < 14', '10', '20'])
    })

    it.each([['allAdults', 'dmn:Every', 'age >= 18'], ['anyChild', 'dmn:Some', 'age < 14']])('reads the quantifier of %s', async (id, type, condition) => {
      const { rootElement } = await read(moddle, DMN15)
      const quantified = decision(rootElement, id).decisionLogic
      expect(quantified.$type).toBe(type)
      expect(quantified.$instanceOf('dmn:Expression')).toBe(true)
      expect(quantified.satisfies.value.text).toBe(condition)
    })

    it('reads the type constraint of an item definition', async () => {
      const { rootElement } = await read(moddle, DMN15)
      expect(rootElement.itemDefinition[0].typeConstraint.text).toBe('[0..120]')
    })
  })

  describe('writing', () => {
    const moddle = new DmnModdle(dmnModdleExtensions)

    it('writes the file back with every element and attribute', async () => {
      const { rootElement } = await read(moddle, DMN15)
      const xml = await write(moddle, rootElement)

      for (const fragment of [
        '<typeConstraint id="tAgeConstraint">', '<filter id="childrenFilter">', '<match id="childrenMatch">',
        '<for id="pricesFor" iteratorVariable="age">', '<in id="pricesIn" typeRef="tNumberList">', '<return id="pricesReturn">',
        '<conditional id="priceConditional">', '<if id="priceIf">', '<then id="priceThen">', '<else id="priceElse">',
        '<every id="allAdultsEvery" iteratorVariable="age">', '<some id="anyChildSome" iteratorVariable="age">',
        '<satisfies id="anyChildSatisfies">', 'xmlns="https://www.omg.org/spec/DMN/20230324/MODEL/"'
      ]) {
        expect(xml).toContain(fragment)
      }
    })

    it('writes the type constraint after the type, in schema order', async () => {
      const { rootElement } = await read(moddle, DMN15)
      const xml = await write(moddle, rootElement)
      expect(xml.indexOf('<typeRef>number</typeRef>')).toBeLessThan(xml.indexOf('<typeConstraint'))
    })

    // DMNDI 1.5 added only this attribute. Unknown, it would be a warning, which opens the file view only
    it('reads and keeps the useAlternativeInputDataShape of a DMNDI 1.5 diagram', async () => {
      const withDiagram = DMN15
        .replace('<definitions xmlns=', '<definitions xmlns:dmndi="https://www.omg.org/spec/DMN/20230324/DMNDI/" xmlns:dc="http://www.omg.org/spec/DMN/20180521/DC/" xmlns=')
        .replace('</definitions>', `  <dmndi:DMNDI>
    <dmndi:DMNDiagram id="Diagram" useAlternativeInputDataShape="true">
      <dmndi:DMNShape id="ChildrenShape" dmnElementRef="children"><dc:Bounds height="80" width="180" x="160" y="100" /></dmndi:DMNShape>
    </dmndi:DMNDiagram>
  </dmndi:DMNDI>
</definitions>`)
      const { rootElement, warnings } = await read(moddle, withDiagram)
      expect(warnings).toEqual([])
      expect(rootElement.dmnDI.diagrams[0].useAlternativeInputDataShape).toBe(true)

      const xml = await write(moddle, rootElement)
      expect(xml).toMatch(/<dmndi:DMNDiagram id="Diagram" useAlternativeInputDataShape="true">/)
      expect(xml).toContain('xmlns:dmndi="https://www.omg.org/spec/DMN/20230324/DMNDI/"')
    })

    it('reads what it wrote as it read the original', async () => {
      const first = await read(moddle, DMN15)
      const second = await read(moddle, await write(moddle, first.rootElement))
      expect(second.warnings).toEqual([])
      expect(await write(moddle, second.rootElement)).toBe(await write(moddle, first.rootElement))
    })
  })
})
