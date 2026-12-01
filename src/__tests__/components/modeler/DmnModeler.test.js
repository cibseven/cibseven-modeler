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
import { mount, flushPromises } from '@vue/test-utils'

const dmnInstance = vi.hoisted(() => {
  const canvas = { zoom: vi.fn() }
  const minimap = { toggle: vi.fn() }
  const searchPad = { toggle: vi.fn() }
  const propertiesPanel = { attachTo: vi.fn(), detach: vi.fn() }
  const eventBus = { on: vi.fn() }
  const commandStack = { execute: vi.fn() }
  const moddle = { create: vi.fn() }
  const definitions = { $type: 'dmn:Definitions' }
  const dataTypesModal = { open: vi.fn() }
  const viewer = {
    on: vi.fn(),
    get: vi.fn((name) => {
      if (name === 'propertiesPanel') return propertiesPanel
      if (name === 'eventBus') return eventBus
      if (name === 'canvas') return canvas
      if (name === 'minimap') return minimap
      if (name === 'searchPad') return searchPad
      if (name === 'commandStack') return commandStack
      if (name === 'moddle') return moddle
      return null
    }),
  }
  return {
    canvas,
    minimap,
    searchPad,
    propertiesPanel,
    viewer,
    commandStack,
    moddle,
    definitions,
    dataTypesModal,
    instance: {
      saveXML: vi.fn().mockResolvedValue({ xml: '<dmn/>' }),
      getActiveViewer: vi.fn(() => viewer),
      getActiveView: vi.fn(() => ({ type: 'drd' })),
      getDefinitions: vi.fn(() => definitions),
      on: vi.fn(),
      destroy: vi.fn(),
      get: vi.fn(),
    },
  }
})

const modelerMocks = vi.hoisted(() => ({
  validate: vi.fn().mockResolvedValue(true),
  saveXmlAfterUpdate: vi.fn(),
  toggleConsole: vi.fn(),
  addLineWithErrorToConsole: vi.fn(),
  copyLine: vi.fn(),
  cleanConsole: vi.fn(),
  isConsolePanelShowing: vi.fn(() => false),
  isConsoleOpen: { value: false },
  processHistoryListComp: { value: [] },
  changeActiveVersion: vi.fn(),
  activeVersion: { value: -1 },
  toggleVersionNotSaved: vi.fn(),
  toggleEnableSave: vi.fn(),
  saveDecisionTable: vi.fn(),
}))

const panelMocks = vi.hoisted(() => ({
  updateParentHeight: vi.fn(),
  updateParentWidth: vi.fn(),
  parentWidth: { value: 700 },
  parentHeight: { value: 600 },
}))

vi.mock('dmn-js/lib/Modeler', () => ({
  default: vi.fn(function () {
    return dmnInstance.instance
  }),
}))

vi.mock('@bpmn-io/dmn-migrate', () => ({
  migrateDiagram: vi.fn((xml) => Promise.resolve(xml)),
}))

vi.mock('dmn-js-properties-panel', () => ({
  DmnPropertiesPanelModule: {},
  DmnPropertiesProviderModule: {},
  CamundaPropertiesProviderModule: {},
}))

vi.mock('diagram-js-minimap', () => ({ default: {} }))
vi.mock('camunda-dmn-moddle/resources/camunda.json', () => ({ default: {} }))

vi.mock('../../../composables/useModeler.js', () => ({
  default: () => modelerMocks,
}))

vi.mock('../../../composables/usePropertiesPanel.js', () => ({
  default: () => panelMocks,
}))

import DmnModeler from '../../../components/modeler/DmnModeler.vue'
import { defaultTabElement } from '../../helpers/modelerTestUtils.js'

const layoutStubs = {
  PropertiesPanel: {
    name: 'PropertiesPanel',
    template: '<div class="properties-panel-stub" ref="propertiesPanelEl" />',
    methods: { _changeWidth: vi.fn(() => 400), _resetPropertiesPanelWidth: vi.fn(), _restorePropertiesPanelWidth: vi.fn() },
  },
  ConsolePanel: {
    name: 'ConsolePanel',
    template: '<div class="console-panel-stub" />',
    props: ['isModelerVisible', 'parentHeight', 'rightPos', 'processID'],
  },
  MonacoThemeScope: { template: '<div><slot /></div>' },
  MonacoConsole: { template: '<div class="monaco-console-stub" />' },
  MenuActionButtons: { template: '<div><slot name="leftButtons" /><slot name="rightButtons" /></div>' },
  DataTypesModal: { name: 'DataTypesModal', template: '<div />', methods: { open(options) { dmnInstance.dataTypesModal.open(options) } } },
}

function mountDmnModeler(props = {}, provide = {}) {
  return mount(DmnModeler, {
    props: {
      xml: '',
      tabElementIndex: 0,
      tabElement: defaultTabElement,
      isModelerVisible: false,
      isActiveTab: true,
      consoleErrors: '',
      ...props,
    },
    global: {
      stubs: layoutStubs,
      mocks: { $t: (k) => k },
      provide,
    },
  })
}

describe('DmnModeler', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    modelerMocks.isConsoleOpen.value = false
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('rendering', () => {
    it('mounts and renders canvas', async () => {
      const wrapper = mountDmnModeler()
      await flushPromises()
      expect(wrapper.find('.canvas').exists()).toBe(true)
    })

    it('renders zoom control buttons', async () => {
      const wrapper = mountDmnModeler()
      await flushPromises()
      expect(wrapper.findAll('button').length).toBeGreaterThanOrEqual(4)
    })

    it('renders console panel stub', async () => {
      const wrapper = mountDmnModeler()
      await flushPromises()
      expect(wrapper.find('.console-panel-stub').exists()).toBe(true)
    })
  })

  describe('zoom controls', () => {
    it('zoomIn calls canvas zoom', async () => {
      const wrapper = mountDmnModeler()
      await flushPromises()
      dmnInstance.canvas.zoom.mockClear()
      await wrapper.findAll('button')[0].trigger('click')
      expect(dmnInstance.canvas.zoom).toHaveBeenCalled()
    })

    it('toggleMinimap toggles minimap', async () => {
      const wrapper = mountDmnModeler()
      await flushPromises()
      const minimapBtn = wrapper.findAll('button').find(b => b.attributes('aria-pressed') !== undefined)
      if (minimapBtn) {
        await minimapBtn.trigger('click')
        expect(dmnInstance.minimap.toggle).toHaveBeenCalled()
      }
    })
  })

  // Only the diagram (DRD) view has a search, so the button follows that view
  describe('search button', () => {
    const fire = name => dmnInstance.viewer.on.mock.calls.filter(([event]) => event === name).at(-1)[1]()

    it('opens the same search as Ctrl+F in the diagram view', async () => {
      const wrapper = mountDmnModeler()
      await flushPromises()
      dmnInstance.searchPad.toggle.mockClear()

      await wrapper.find('button.search-elements').trigger('click')

      expect(dmnInstance.searchPad.toggle).toHaveBeenCalledTimes(1)
    })

    it('shows the search as open until it closes', async () => {
      const wrapper = mountDmnModeler()
      await flushPromises()
      const button = () => wrapper.find('button.search-elements')

      fire('searchPad.opened')
      await flushPromises()
      expect(button().attributes('aria-pressed')).toBe('true')

      fire('searchPad.closed')
      await flushPromises()
      expect(button().attributes('aria-pressed')).toBe('false')
    })

    // The search closes on any click that reaches the page, so the opening click must not get there
    it('keeps its click from reaching the page', async () => {
      const wrapper = mountDmnModeler()
      await flushPromises()
      const reached = vi.fn()
      wrapper.element.addEventListener('click', reached)

      wrapper.find('button.search-elements').element.dispatchEvent(new MouseEvent('click', { bubbles: true }))

      expect(reached).not.toHaveBeenCalled()
    })

    it('is not offered in a decision table, which has no search', async () => {
      const wrapper = mountDmnModeler()
      await flushPromises()

      fire('propertiesPanel.detach')
      await flushPromises()

      expect(wrapper.find('button.search-elements').exists()).toBe(false)
    })

    // Zoom, fit and the minimap work on the diagram canvas, which a decision table does not have
    it('offers only fullscreen in a decision table', async () => {
      const wrapper = mountDmnModeler()
      await flushPromises()
      const labels = () => wrapper.findAll('button').map(button => button.attributes('aria-label'))
      expect(labels()).toEqual(expect.arrayContaining(['buttons.zoomIn', 'buttons.zoomOut', 'buttons.resetViewport', 'buttons.minimap']))

      fire('propertiesPanel.detach')
      await flushPromises()

      expect(labels()).not.toContain('buttons.zoomIn')
      expect(labels()).not.toContain('buttons.zoomOut')
      expect(labels()).not.toContain('buttons.resetViewport')
      expect(labels()).not.toContain('buttons.minimap')
      expect(labels()).toContain('buttons.fullscreen')
    })

    it('offers them all again back in the diagram', async () => {
      const wrapper = mountDmnModeler()
      await flushPromises()
      fire('propertiesPanel.detach')
      await flushPromises()

      fire('propertiesPanel.attach')
      await flushPromises()

      const labels = wrapper.findAll('button').map(button => button.attributes('aria-label'))
      expect(labels).toEqual(expect.arrayContaining(['buttons.zoomIn', 'buttons.minimap', 'buttons.searchElements', 'buttons.fullscreen']))
    })

    // Coming back to a tab re-attached the panel, and its attach event made the table look like the diagram
    it('keeps them hidden when the tab of a decision table is opened again', async () => {
      const wrapper = mountDmnModeler()
      await flushPromises()
      fire('propertiesPanel.detach')
      await flushPromises()
      dmnInstance.instance.getActiveView.mockReturnValue({ type: 'decisionTable' })
      dmnInstance.propertiesPanel.attachTo.mockClear()

      await wrapper.setProps({ isActiveTab: false })
      await wrapper.setProps({ isActiveTab: true })
      await flushPromises()

      expect(dmnInstance.propertiesPanel.attachTo).not.toHaveBeenCalled()
      expect(wrapper.findAll('button').map(button => button.attributes('aria-label'))).not.toContain('buttons.zoomIn')
      dmnInstance.instance.getActiveView.mockReturnValue({ type: 'drd' })
    })

    it('brings the properties panel back when the tab of a diagram is opened again', async () => {
      const wrapper = mountDmnModeler()
      await flushPromises()
      dmnInstance.propertiesPanel.attachTo.mockClear()

      await wrapper.setProps({ isActiveTab: false })
      await wrapper.setProps({ isActiveTab: true })
      await flushPromises()

      expect(dmnInstance.propertiesPanel.attachTo).toHaveBeenCalled()
    })

    it('does nothing in a view without a search', async () => {
      const wrapper = mountDmnModeler()
      await flushPromises()
      dmnInstance.viewer.get.mockImplementationOnce(() => { throw new Error('No provider for "searchPad"') })

      await wrapper.find('button.search-elements').trigger('click')

      expect(dmnInstance.searchPad.toggle).not.toHaveBeenCalled()
    })
  })

  describe('lifecycle', () => {
    it('emits resizeTabNav on mount', async () => {
      const wrapper = mountDmnModeler()
      await flushPromises()
      expect(wrapper.emitted('resizeTabNav')).toBeTruthy()
    })

    it('lets dmn-js read the model elements of DMN 1.4 and 1.5, next to the Camunda extension', async () => {
      const DmnJS = (await import('dmn-js/lib/Modeler')).default
      const { dmnPackage, dmndiPackage } = await import('../../../utils/dmnModdleExtension.js')
      DmnJS.mockClear()
      mountDmnModeler()
      await flushPromises()
      expect(DmnJS.mock.calls[0][0].moddleExtensions).toEqual({ camunda: {}, dmn: dmnPackage, dmndi: dmndiPackage })
    })

    // Only the Drools DMN plugin evaluates DMN 1.4 boxed expressions: creating and editing them is switched on in the config
    describe('boxed expressions of DMN 1.4', () => {
      const optionsWith = async provide => {
        const DmnJS = (await import('dmn-js/lib/Modeler')).default
        DmnJS.mockClear()
        mountDmnModeler({}, provide)
        await flushPromises()
        return DmnJS.mock.calls[0][0]
      }

      it('shows them read-only by default', async () => {
        const { BoxedExpressionsModule, BoxedExpressionsDrillDownModule, BoxedExpressionsReplaceModule } = await import('../../../components/modeler/boxed-expressions/BoxedExpressions.js')
        const { DataTypesModule } = await import('../../../components/modeler/data-types/DataTypes.js')
        const options = await optionsWith({})
        expect(options.boxedExpression.additionalModules).toEqual([BoxedExpressionsModule, DataTypesModule])
        expect(options.drd.additionalModules).toContain(BoxedExpressionsDrillDownModule)
        expect(options.drd.additionalModules).not.toContain(BoxedExpressionsReplaceModule)
      })

      it.each([[false], ['true'], [undefined]])('stays read-only for dmnBoxedExpressionEditing %s', async value => {
        const { BoxedExpressionsModule } = await import('../../../components/modeler/boxed-expressions/BoxedExpressions.js')
        const { DataTypesModule } = await import('../../../components/modeler/data-types/DataTypes.js')
        const options = await optionsWith({ config: { modeler: { dmnBoxedExpressionEditing: value } } })
        expect(options.boxedExpression.additionalModules).toEqual([BoxedExpressionsModule, DataTypesModule])
      })

      it('lets them be created and edited where config.modeler.dmnBoxedExpressionEditing is true', async () => {
        const { BoxedExpressionsModule, BoxedExpressionsEditingModule, BoxedExpressionsReplaceModule } =
          await import('../../../components/modeler/boxed-expressions/BoxedExpressions.js')
        const { DataTypesModule } = await import('../../../components/modeler/data-types/DataTypes.js')
        const options = await optionsWith({ config: { modeler: { dmnBoxedExpressionEditing: true } } })
        expect(options.boxedExpression.additionalModules).toEqual([BoxedExpressionsModule, DataTypesModule, BoxedExpressionsEditingModule])
        expect(options.drd.additionalModules).toContain(BoxedExpressionsReplaceModule)
      })
    })

    // The data types of the file: in every type list, changed in a modal through commands of the DRD
    describe('data types', () => {
      it('offers them in the type lists of every view and can change them in the DRD', async () => {
        const DmnJS = (await import('dmn-js/lib/Modeler')).default
        const { DataTypesModule, ItemDefinitionCommandsModule } = await import('../../../components/modeler/data-types/DataTypes.js')
        DmnJS.mockClear()
        mountDmnModeler()
        await flushPromises()
        const options = DmnJS.mock.calls[0][0]
        expect(options.decisionTable.additionalModules).toEqual([DataTypesModule])
        expect(options.literalExpression.additionalModules).toEqual([DataTypesModule])
        expect(options.boxedExpression.additionalModules).toContain(DataTypesModule)
        expect(options.drd.additionalModules).toContain(ItemDefinitionCommandsModule)
      })

      it.each([[false], [true]])('opens the modal with the file and the DRD to change it in, read-only %s', async readOnly => {
        dmnInstance.dataTypesModal.open.mockClear()
        const wrapper = mountDmnModeler({ readOnly })
        await flushPromises()

        await wrapper.find('.data-types-button').trigger('click')

        expect(dmnInstance.dataTypesModal.open).toHaveBeenCalledWith({
          definitions: dmnInstance.definitions, commandStack: dmnInstance.commandStack, moddle: dmnInstance.moddle, readOnly
        })
      })

      it('does not open the modal without a view', async () => {
        dmnInstance.dataTypesModal.open.mockClear()
        const wrapper = mountDmnModeler()
        await flushPromises()
        dmnInstance.instance.getActiveViewer.mockReturnValueOnce(null)

        await wrapper.find('.data-types-button').trigger('click')

        expect(dmnInstance.dataTypesModal.open).not.toHaveBeenCalled()
      })
    })

    it('creates DmnJS modeler on mount', async () => {
      const DmnJS = (await import('dmn-js/lib/Modeler')).default
      mountDmnModeler()
      await flushPromises()
      expect(DmnJS).toHaveBeenCalled()
    })
  })

  /** DMN 1.4 and 1.5 files are read through the DMN 1.3 namespaces (utils/dmnVersion.js). */
  describe('DMN versions', () => {
    // The listener the modeler registered on the dmn-js instance for that event
    const listener = event => dmnInstance.instance.on.mock.calls.find(([name]) => name === event)?.[1]

    afterEach(() => {
      modelerMocks.validate.mockResolvedValue(true)
      dmnInstance.instance.getActiveViewer.mockImplementation(() => dmnInstance.viewer)
    })

    it('maps the namespaces on every import and back on every save', async () => {
      mountDmnModeler()
      await flushPromises()

      const imported = listener('import.parse.start')({ xml: '<definitions xmlns="https://www.omg.org/spec/DMN/20230324/MODEL/" />' })
      expect(imported).toContain('https://www.omg.org/spec/DMN/20191111/MODEL/')
      expect(listener('saveXML.serialized')({ xml: imported })).toContain('https://www.omg.org/spec/DMN/20230324/MODEL/')
    })

    it('opens a DMN 1.5 file view only when elements were left out, and says why', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const wrapper = mountDmnModeler({ tabElementIndex: 2 })
      await flushPromises()
      listener('import.parse.start')({ xml: '<definitions xmlns="https://www.omg.org/spec/DMN/20230324/MODEL/" />' })

      listener('import.done')({ error: null, warnings: [{ message: 'unparsable content <conditional> detected' }] })

      expect(wrapper.emitted('unsupportedContent').at(-1)).toEqual([true, 2])
      expect(wrapper.emitted('showToastMessage').at(-1)[0]).toMatchObject({ isSuccess: false, toastText: 'toastDmnUnsupportedContent' })
      expect(warn).toHaveBeenCalled()
    })

    it('keeps a DMN 1.5 file editable when nothing was left out', async () => {
      const wrapper = mountDmnModeler()
      await flushPromises()
      listener('import.parse.start')({ xml: '<definitions xmlns="https://www.omg.org/spec/DMN/20230324/MODEL/" />' })

      listener('import.done')({ error: null, warnings: [] })

      expect(wrapper.emitted('unsupportedContent').at(-1)).toEqual([false, 0])
      expect(wrapper.emitted('showToastMessage')).toBeFalsy()
    })

    // dmn-js 1.3 files have always dropped what dmn-moddle does not know; that stays as it was
    it('keeps a DMN 1.3 file editable even with warnings', async () => {
      const wrapper = mountDmnModeler()
      await flushPromises()
      listener('import.parse.start')({ xml: '<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" />' })

      listener('import.done')({ error: null, warnings: [{ message: 'unknown attribute' }] })

      expect(wrapper.emitted('unsupportedContent').at(-1)).toEqual([false, 0])
    })

    it('shows why a file cannot be opened instead of failing on the missing viewer and saving nothing', async () => {
      modelerMocks.validate.mockImplementation(async () => {
        listener('import.done')({ error: new Error('failed to parse document as <dmn:Definitions>'), warnings: [] })
        return false
      })
      dmnInstance.instance.getActiveViewer.mockReturnValue(null)

      const wrapper = mountDmnModeler({ xml: '<definitions xmlns="urn:unknown" />' })
      await flushPromises()

      expect(wrapper.emitted('showToastMessage').at(-1)[0]).toEqual({
        isSuccess: false, toastText: 'toastLoadErrorFile', bodyTextAlt: 'failed to parse document as <dmn:Definitions>'
      })
      expect(wrapper.emitted('updateIsButtonDisabled')).toBeFalsy()
      // No "no definitions loaded": nothing tries to write the model back
      await new Promise(resolve => setTimeout(resolve, 20))
      expect(dmnInstance.instance.saveXML).not.toHaveBeenCalled()
      // Mounting got through to the end
      expect(wrapper.emitted('resizeTabNav')).toBeTruthy()
    })

    it('writes the model back after a successful first import', async () => {
      const wrapper = mountDmnModeler({ xml: '<definitions />' })
      await flushPromises()
      await new Promise(resolve => setTimeout(resolve, 20))

      expect(wrapper.emitted('updateIsButtonDisabled')).toBeTruthy()
      expect(dmnInstance.instance.saveXML).toHaveBeenCalled()
      expect(wrapper.emitted('showToastMessage')).toBeFalsy()
    })
  })

  describe('exposed methods', () => {
    it('exposes togglePropertiesPanel', async () => {
      const wrapper = mountDmnModeler()
      await flushPromises()
      expect(wrapper.vm.togglePropertiesPanel).toBeDefined()
    })
  })
})
