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
import { DmnModdle } from 'dmn-moddle'
import EventBus from 'diagram-js/lib/core/EventBus'
import { toDmn13, fromDmn13, isNewerThanDmn13, mapDmnVersions, requiredVersion, versionToSave } from '../../utils/dmnVersion.js'

const DMN13 = '20191111'
const DMN14 = '20211108'
const DMN15 = '20230324'
const DC = 'http://www.omg.org/spec/DMN/20180521/DC/'

// DMN 1.4 kept the DMNDI namespace of DMN 1.3; DMN 1.5 has its own
const DMNDI_DATE = { [DMN13]: DMN13, [DMN14]: DMN13, [DMN15]: DMN15 }

// A decision table with a DRD shape, in the MODEL namespace of the given date and its DMNDI namespace
const dmn = (date, body = '', dmndiDate = DMNDI_DATE[date]) => `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/${date}/MODEL/" xmlns:dmndi="https://www.omg.org/spec/DMN/${dmndiDate}/DMNDI/" xmlns:dc="${DC}" id="TicketDecisions" name="Ticket decisions" namespace="http://camunda.org/schema/1.0/dmn">
  <decision id="ticketCategory" name="Ticket category">
    <decisionTable id="TicketCategoryTable">
      <input id="InputAge" label="Child">
        <inputExpression id="InputAgeExpression" typeRef="boolean">
          <text>age in range(childAgeBand)</text>
        </inputExpression>
      </input>
      <output id="OutputCategory" name="ticketCategory" typeRef="string" />
      <rule id="RuleChild">
        <inputEntry id="EntryChild">
          <text>true</text>
        </inputEntry>
        <outputEntry id="OutChild">
          <text>"child"</text>
        </outputEntry>
      </rule>
    </decisionTable>
  </decision>${body}
  <dmndi:DMNDI>
    <dmndi:DMNDiagram id="Diagram">
      <dmndi:DMNShape id="Shape_ticketCategory" dmnElementRef="ticketCategory">
        <dc:Bounds height="80" width="180" x="160" y="100" />
      </dmndi:DMNShape>
    </dmndi:DMNDiagram>
  </dmndi:DMNDI>
</definitions>`

const CONDITIONAL = `
  <decision id="discount" name="Discount">
    <conditional id="DiscountConditional">
      <if><literalExpression><text>age &lt; 14</text></literalExpression></if>
      <then><literalExpression><text>0.5</text></literalExpression></then>
      <else><literalExpression><text>0</text></literalExpression></else>
    </conditional>
  </decision>`

describe('toDmn13', () => {
  it('leaves a DMN 1.3 file as it is', () => {
    const xml = dmn(DMN13)
    expect(toDmn13(xml)).toEqual({ xml, version: '1.3' })
  })

  it.each([[DMN14, '1.4'], [DMN15, '1.5']])('maps the MODEL and DMNDI namespaces of %s to DMN 1.3', (date, version) => {
    expect(toDmn13(dmn(date))).toEqual({ xml: dmn(DMN13), version })
  })

  it('also reads a DMN 1.4 file that has a DMNDI namespace of its own date', () => {
    expect(toDmn13(dmn(DMN14, '', DMN14))).toEqual({ xml: dmn(DMN13), version: '1.4' })
  })

  it('keeps the DC namespace, which DMN 1.4 and 1.5 did not change', () => {
    expect(toDmn13(dmn(DMN15)).xml).toContain(`xmlns:dc="${DC}"`)
  })

  it.each([
    ['a DMN 1.1 file, which dmn-migrate converts', '<definitions xmlns="http://www.omg.org/spec/DMN/20151101/dmn.xsd" id="d" />'],
    ['a DMN 1.2 file, which dmn-migrate converts', '<definitions xmlns="http://www.omg.org/spec/DMN/20180521/MODEL/" id="d" />'],
    ['a version this mapping does not know', '<definitions xmlns="https://www.omg.org/spec/DMN/20991231/MODEL/" id="d" />'],
    ['an empty string', '']
  ])('returns %s unchanged, without a newer version', (name, xml) => {
    expect(toDmn13(xml).xml).toBe(xml)
    expect(isNewerThanDmn13(toDmn13(xml).version)).toBe(false)
  })

  it('copes with a missing file', () => {
    expect(toDmn13(undefined)).toEqual({ xml: undefined, version: null })
  })
})

describe('fromDmn13', () => {
  it.each([[DMN14, '1.4'], [DMN15, '1.5']])('gives DMN 1.3 XML the namespaces of %s back', (date, version) => {
    expect(fromDmn13(dmn(DMN13), version)).toBe(dmn(date))
  })

  it.each([['1.3'], [null], [undefined]])('leaves the XML alone for version %s', version => {
    expect(fromDmn13(dmn(DMN13), version)).toBe(dmn(DMN13))
  })

  it('leaves a missing XML alone', () => {
    expect(fromDmn13(undefined, '1.5')).toBeUndefined()
  })
})

/**
 * A stand-in for the dmn-js Manager: the same EventBus, fired the way Manager.importXML and
 * Manager.saveXML fire it (a listener's return value replaces the XML), with the dmn-moddle
 * dmn-js reads and writes with. Only the rendering of the views is left out.
 */
const createModeler = () => {
  const eventBus = new EventBus()
  const moddle = new DmnModdle()
  let definitions = null
  return {
    on: (...args) => eventBus.on(...args),
    async importXML(xml) {
      const parsedXml = eventBus.fire('import.parse.start', { xml }) || xml
      try {
        const { rootElement, warnings } = await moddle.fromXML(parsedXml, 'dmn:Definitions')
        definitions = rootElement
        eventBus.fire('import.done', { error: null, warnings })
        return { warnings }
      } catch (error) {
        definitions = null
        eventBus.fire('import.done', { error, warnings: error.warnings })
        throw error
      }
    },
    async saveXML() {
      const { xml } = await moddle.toXML(definitions, { format: true })
      return { xml: eventBus.fire('saveXML.serialized', { xml }) || xml }
    },
    getDefinitions: () => definitions,
  }
}

describe('requiredVersion', () => {
  it.each([
    ['nothing newer', '<definitions><decision id="d"><literalExpression /></decision></definitions>', '1.3'],
    ['a conditional', '<decision id="d"><conditional id="c">', '1.4'],
    ['a filter with the dmn prefix', '<dmn:decision id="d"><dmn:filter>', '1.4'],
    ['an empty for', '<for/>', '1.4'],
    ['every and some', '<every id="e" iteratorVariable="x"><some id="s">', '1.4'],
    ['a type constraint', '<itemDefinition><typeConstraint>', '1.5'],
    ['a type constraint and a conditional', '<conditional><typeConstraint>', '1.5'],
    ['the alternative input data shape', '<dmndi:DMNDiagram id="x" useAlternativeInputDataShape="true">', '1.5'],
    // names that only start like one of the elements
    ['a format and a forms element', '<camunda:formKey /><format /><forest>', '1.3'],
  ])('needs DMN %s for %s', (name, xml, version) => {
    expect(requiredVersion(xml)).toBe(version)
  })
})

describe('versionToSave', () => {
  it.each([
    ['1.3', '<conditional>', '1.4'],
    ['1.3', '<typeConstraint>', '1.5'],
    ['1.4', '<typeConstraint>', '1.5'],
    ['1.5', '<conditional>', '1.5'],
    ['1.4', '<decision>', '1.4'],
    [null, '<decision>', null],
    [null, '<conditional>', '1.4'],
  ])('saves a file read as %s with %s as %s', (readVersion, xml, version) => {
    expect(versionToSave(readVersion, xml)).toBe(version)
  })
})

describe('mapDmnVersions', () => {
  it('cannot import a DMN 1.5 file without it', async () => {
    await expect(createModeler().importXML(dmn(DMN15))).rejects.toThrow(/failed to parse document as <dmn:Definitions>/)
  })

  it('opens a DMN 1.5 file with the decision table, the FEEL 1.5 expression and the DRD', async () => {
    const modeler = createModeler()
    const onImport = vi.fn()
    mapDmnVersions(modeler, onImport)

    await modeler.importXML(dmn(DMN15))

    const definitions = modeler.getDefinitions()
    expect(definitions.drgElement[0].decisionLogic.input[0].inputExpression.text).toBe('age in range(childAgeBand)')
    expect(definitions.dmnDI.diagrams[0].diagramElements[0].dmnElementRef.id).toBe('ticketCategory')
    expect(onImport).toHaveBeenCalledWith({ version: '1.5', error: null, warnings: [] })
  })

  it.each([
    ['1.4', DMN14, DMN13],
    ['1.5', DMN15, DMN15],
  ])('saves a DMN %s file in its own namespaces, not as DMN 1.3', async (version, modelDate, dmndiDate) => {
    const modeler = createModeler()
    mapDmnVersions(modeler)
    await modeler.importXML(dmn(modelDate))

    const { xml } = await modeler.saveXML()

    expect(xml).toContain(`xmlns="https://www.omg.org/spec/DMN/${modelDate}/MODEL/"`)
    expect(xml).toContain(`xmlns:dmndi="https://www.omg.org/spec/DMN/${dmndiDate}/DMNDI/"`)
    expect(xml).not.toContain(`${DMN13}/MODEL/`)
    expect(xml).toContain('age in range(childAgeBand)')
  })

  // The engine deploys a DMN 1.4 file only with the DMNDI namespace of DMN 1.3
  it('saves a DMN 1.4 file that had a DMNDI namespace of its own date with the DMN 1.3 DMNDI', async () => {
    const modeler = createModeler()
    mapDmnVersions(modeler)
    await modeler.importXML(dmn(DMN14, '', DMN14))

    const { xml } = await modeler.saveXML()

    expect(xml).toContain(`xmlns:dmndi="https://www.omg.org/spec/DMN/${DMN13}/DMNDI/"`)
    expect(xml).not.toContain(`${DMN14}/DMNDI/`)
  })

  // A boxed conditional or a type constraint does not exist in DMN 1.3: the engine rejects such a DMN 1.3 file
  describe('a file that got content of a newer DMN version', () => {
    const listenersOf = () => {
      const listeners = {}
      const modeler = { on: (event, listener) => { listeners[event] = listener } }
      mapDmnVersions(modeler)
      return listeners
    }
    const withContent = (date, content) => dmn(date).replace('</definitions>', `${content}\n</definitions>`)
    const CONDITIONAL_DECISION = '<decision id="d" name="d"><conditional id="c" /></decision>'
    const ITEM_DEFINITION = '<itemDefinition id="t" name="t"><typeConstraint><text>[0..9]</text></typeConstraint></itemDefinition>'

    it.each([
      ['a DMN 1.3 file with a boxed conditional', DMN13, CONDITIONAL_DECISION, DMN14, DMN13],
      ['a DMN 1.3 file with a type constraint', DMN13, ITEM_DEFINITION, DMN15, DMN15],
      ['a DMN 1.4 file with a type constraint', DMN14, ITEM_DEFINITION, DMN15, DMN15],
      ['a DMN 1.5 file with a boxed conditional', DMN15, CONDITIONAL_DECISION, DMN15, DMN15],
      ['a DMN 1.4 file with a boxed conditional', DMN14, CONDITIONAL_DECISION, DMN14, DMN13],
    ])('saves %s in the version it needs', (name, fileDate, content, modelDate, dmndiDate) => {
      const listeners = listenersOf()
      const importable = listeners['import.parse.start']({ xml: dmn(fileDate) })

      // what dmn-js writes: the DMN 1.3 namespaces, with the new content
      const xml = listeners['saveXML.serialized']({ xml: withContent(DMN13, content).replace(dmn(DMN13), importable) })

      expect(xml).toContain(`xmlns="https://www.omg.org/spec/DMN/${modelDate}/MODEL/"`)
      expect(xml).toContain(`xmlns:dmndi="https://www.omg.org/spec/DMN/${dmndiDate}/DMNDI/"`)
    })

    it('saves a file dmn-migrate converted (no version) with a boxed conditional as DMN 1.4', () => {
      const listeners = listenersOf()
      listeners['import.parse.start']({ xml: '<definitions xmlns="http://www.omg.org/spec/DMN/20151101/dmn.xsd" id="d" />' })

      const xml = listeners['saveXML.serialized']({ xml: withContent(DMN13, CONDITIONAL_DECISION) })

      expect(xml).toContain(`xmlns="https://www.omg.org/spec/DMN/${DMN14}/MODEL/"`)
    })

    it('leaves a DMN 1.3 file without such content DMN 1.3', () => {
      const listeners = listenersOf()
      listeners['import.parse.start']({ xml: dmn(DMN13) })
      expect(listeners['saveXML.serialized']({ xml: dmn(DMN13) })).toBe(dmn(DMN13))
    })
  })

  it('saves a DMN 1.3 file as DMN 1.3 after a DMN 1.5 file was open before', async () => {
    const modeler = createModeler()
    mapDmnVersions(modeler)
    await modeler.importXML(dmn(DMN15))
    await modeler.importXML(dmn(DMN13))

    const { xml } = await modeler.saveXML()

    expect(xml).toContain(`https://www.omg.org/spec/DMN/${DMN13}/MODEL/`)
    expect(xml).not.toContain(DMN15)
  })

  it('reports what DMN 1.3 does not know as warnings: those elements are left out', async () => {
    const modeler = createModeler()
    const onImport = vi.fn()
    mapDmnVersions(modeler, onImport)

    await modeler.importXML(dmn(DMN15, CONDITIONAL))

    const { warnings, version } = onImport.mock.calls[0][0]
    expect(version).toBe('1.5')
    expect(warnings.map(w => w.message).join('\n')).toMatch(/conditional/)
    expect((await modeler.saveXML()).xml).not.toContain('conditional')
  })

  it('reports a failed import with its error', async () => {
    const modeler = createModeler()
    const onImport = vi.fn()
    mapDmnVersions(modeler, onImport)

    await expect(modeler.importXML('<definitions')).rejects.toThrow()

    expect(onImport).toHaveBeenCalledWith(expect.objectContaining({ error: expect.any(Error), warnings: expect.any(Array) }))
  })

  it('works without a callback', async () => {
    const modeler = createModeler()
    mapDmnVersions(modeler)
    await expect(modeler.importXML(dmn(DMN15))).resolves.toEqual({ warnings: [] })
  })
})
