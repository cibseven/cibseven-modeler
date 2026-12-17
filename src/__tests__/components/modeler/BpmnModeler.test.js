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

const bpmnInstance = vi.hoisted(() => {
  const canvas = {
    zoom: vi.fn(),
    viewbox: vi.fn(() => ({ width: 100, height: 100 })),
    resized: vi.fn(),
  }
  const minimap = { toggle: vi.fn() }
  const searchPad = { toggle: vi.fn() }
  const propertiesPanel = { attachTo: vi.fn(), detach: vi.fn() }
  const eventBus = { on: vi.fn() }
  const commandStack = { undo: vi.fn(), redo: vi.fn() }
  return {
    canvas,
    minimap,
    searchPad,
    propertiesPanel,
    eventBus,
    instance: {
      importXML: vi.fn().mockResolvedValue(undefined),
      saveXML: vi.fn().mockResolvedValue({ xml: '<bpmn/>' }),
      on: vi.fn(),
      destroy: vi.fn(),
      get: vi.fn((name) => {
        if (name === 'canvas') return canvas
        if (name === 'minimap') return minimap
        if (name === 'searchPad') return searchPad
        if (name === 'propertiesPanel') return propertiesPanel
        if (name === 'eventBus') return eventBus
        if (name === 'elementRegistry') return { _elements: {} }
        if (name === 'commandStack') return commandStack
        return null
      }),
      getActiveViewer: vi.fn(),
    },
  }
})

const modelerMocks = vi.hoisted(() => ({
  saveProcess: vi.fn(),
  validate: vi.fn().mockResolvedValue(undefined),
  getElementRegistryFromModeler: vi.fn(),
  getProcessInformation: vi.fn(() => ({ id: 'Process_1', name: 'Process' })),
  toggleVersionNotSaved: vi.fn(),
  toggleEnableSave: vi.fn(),
  saveXmlAfterUpdate: vi.fn(),
  changeActiveVersion: vi.fn(),
  isStoredVersion: vi.fn().mockResolvedValue(false),
  activeVersion: { value: -1 },
  processHistoryListComp: { value: [] },
  isShowModalListSelector: { value: false },
  listDataForSelector: { value: [] },
  templatesList: { value: [] },
  typeOfSelector: { value: null },
  toggleConsole: vi.fn(),
  addLineWithErrorToConsole: vi.fn(),
  copyLine: vi.fn(),
  cleanConsole: vi.fn(),
  isConsolePanelShowing: vi.fn(() => false),
  isConsoleOpen: { value: false },
}))

const navigationMocks = vi.hoisted(() => ({
  stop: vi.fn(),
  installLintProblemNavigation: vi.fn(),
  showElementProblem: vi.fn(() => null),
  findProblemElement: vi.fn(() => ({ id: 'Task_1' })),
}))

const panelMocks = vi.hoisted(() => ({
  updateParentHeight: vi.fn(),
  updateParentWidth: vi.fn(),
  parentWidth: { value: 700 },
  parentHeight: { value: 600 },
}))

vi.mock('bpmn-js/lib/Modeler', () => ({
  default: vi.fn(function () {
    return bpmnInstance.instance
  }),
}))

vi.mock('bpmn-js-properties-panel', () => ({
  BpmnPropertiesProviderModule: {},
  BpmnPropertiesPanelModule: {},
  CamundaPlatformPropertiesProviderModule: {},
}))
vi.mock('bpmn-js-element-templates', () => ({ ElementTemplatesPropertiesProviderModule: {} }))
vi.mock('../../../components/modeler/element-templates/ScopedGroupsModule.js', () => ({ default: {} }))
vi.mock('@bpmn-io/element-template-chooser', () => ({ default: {} }))
vi.mock('../../../components/modeler/element-templates/IconRendererModule.js', () => ({ default: {} }))
vi.mock('camunda-bpmn-moddle/resources/camunda.json', () => ({ default: {} }))
vi.mock('bpmn-js-bpmnlint', () => ({ default: {} }))
vi.mock('../../../../linterConfig', () => ({ default: {} }))
vi.mock('bpmn-js-color-picker', () => ({ default: {} }))
vi.mock('bpmn-js/lib/features/search', () => ({ default: {} }))
vi.mock('diagram-js-minimap', () => ({ default: {} }))
vi.mock('camunda-bpmn-js-behaviors/lib/camunda-platform', () => ({ default: {} }))
vi.mock('../../../i18n.js', () => ({
  customTranslate: vi.fn(),
  translateValue: vi.fn(),
}))
vi.mock('../../../utils.js', () => ({
  checkJSON: vi.fn(() => []),
}))
vi.mock('../../../utils/domUtils.js', () => ({
  waitForElement: vi.fn().mockResolvedValue(document.createElement('div')),
}))
vi.mock('../../../plugins/pluginsConfig', () => ({
  getPlugin: vi.fn(() => null),
}))

// The real autosave, with its settle call watched
const autosaveMocks = vi.hoisted(() => ({ settle: null, schedule: null, cancel: null }))
vi.mock('../../../composables/useAutosave.js', async importOriginal => {
  const { spyOnAutosave } = await import('../../helpers/loadVersionHookTests.js')
  return spyOnAutosave(await importOriginal(), autosaveMocks)
})
vi.mock('../../../utils/problemNavigation.js', () => ({
  installLintProblemNavigation: navigationMocks.installLintProblemNavigation,
  showElementProblem: navigationMocks.showElementProblem,
  findProblemElement: navigationMocks.findProblemElement,
}))
vi.mock('../../../composables/useModeler.js', () => ({
  default: () => modelerMocks,
}))
vi.mock('../../../composables/usePropertiesPanel.js', () => ({
  default: () => panelMocks,
}))
vi.mock('../../../composables/customizedTemplateModal.js', () => ({
  default: () => ({
    addCustomizeTemplateButton: vi.fn(),
    customizedModalElementTemplatesData: vi.fn(),
    applyTemplateToTask: vi.fn(),
  }),
}))
vi.mock('../../../composables/useMonacoEditor.js', () => ({
  default: () => ({
    createMonacoEditorForScripts: vi.fn(() => ({ getModel: () => ({ onDidChangeContent: vi.fn() }), getValue: vi.fn(), setValue: vi.fn() })),
  }),
}))

import BpmnModeler from '../../../components/modeler/BpmnModeler.vue'
import bpmnModelerSource from '../../../components/modeler/BpmnModeler.vue?raw'
import { getPlugin } from '../../../plugins/pluginsConfig'
import { translateValue } from '../../../i18n.js'
import { defaultTabElement } from '../../helpers/modelerTestUtils.js'
import { describeLoadVersionHook } from '../../helpers/loadVersionHookTests.js'

const mockMonaco = {
  editor: {
    create: vi.fn(),
    setTheme: vi.fn(),
  },
}

const layoutStubs = {
  PropertiesPanel: {
    name: 'PropertiesPanel',
    template: '<div class="properties-panel-stub" />',
    data: () => ({ propertiesPanelEl: null }),
    methods: { _changeWidth: vi.fn(() => 400), _expand: vi.fn(), _resetPropertiesPanelWidth: vi.fn() },
  },
  ConsolePanel: { name: 'ConsolePanel', template: '<div class="console-panel-stub" />' },
  MonacoThemeScope: { template: '<div><slot /></div>' },
  MonacoConsole: { template: '<div />' },
  MenuActionButtons: { template: '<div><slot name="leftButtons" /><slot name="rightButtons" /></div>' },
  ListSelector: { template: '<div class="list-selector-stub" />' },
  ElementTemplatesModal: { template: '<div />' },
  ScriptEditorModal: { template: '<div />' },
}

function mountBpmnModeler(props = {}, extraProvides = {}) {
  return mount(BpmnModeler, {
    props: {
      diagramType: 'bpmn-c7',
      clipboard: {},
      xml: '<bpmn:definitions></bpmn:definitions>',
      tabElementIndex: 0,
      tabElement: defaultTabElement,
      isModelerVisible: false,
      isActiveTab: true,
      elementTemplateJson: [],
      consoleErrors: '',
      ...props,
    },
    global: {
      stubs: layoutStubs,
      mocks: { $t: (k) => k },
      provide: {
        monaco: mockMonaco,
        config: { modeler: {} },
        extraBpmnModules: [],
        ...extraProvides,
      },
    },
  })
}

describe('BpmnModeler', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    bpmnInstance.instance.saveXML.mockResolvedValue({ xml: '<bpmn/>' })
    modelerMocks.isConsoleOpen.value = false
    navigationMocks.installLintProblemNavigation.mockReturnValue(navigationMocks.stop)
  })

  describe('rendering', () => {
    it('mounts and renders canvas', async () => {
      const wrapper = mountBpmnModeler()
      await flushPromises()
      expect(wrapper.find('.canvas').exists()).toBe(true)
    })

    it('renders zoom buttons', async () => {
      const wrapper = mountBpmnModeler()
      await flushPromises()
      expect(wrapper.findAll('button').length).toBeGreaterThanOrEqual(4)
    })

    it('renders list selector stub', async () => {
      const wrapper = mountBpmnModeler()
      await flushPromises()
      expect(wrapper.find('.list-selector-stub').exists()).toBe(true)
    })

    it('renders console panel', async () => {
      const wrapper = mountBpmnModeler()
      await flushPromises()
      expect(wrapper.find('.console-panel-stub').exists()).toBe(true)
    })
  })

  describe('zoom controls', () => {
    it('zoomIn increases canvas zoom', async () => {
      const wrapper = mountBpmnModeler()
      await flushPromises()
      bpmnInstance.canvas.zoom.mockClear()
      await wrapper.findAll('button')[0].trigger('click')
      expect(bpmnInstance.canvas.zoom).toHaveBeenCalled()
    })

    // .btn-light, .border and .text-secondary would bring the theme's gray hover and need !important to override
    it('draws the canvas buttons as plain small buttons', async () => {
      const wrapper = mountBpmnModeler()
      await flushPromises()
      const buttons = wrapper.findAll('.canvas-controls button')
      expect(buttons).toHaveLength(6)
      buttons.forEach(b => {
        expect(b.classes()).toEqual(expect.arrayContaining(['btn', 'btn-sm']))
        expect(b.classes()).not.toContain('btn-light')
        expect(b.classes()).not.toContain('border')
        expect(b.classes()).not.toContain('text-secondary')
      })
    })

    // jsdom applies no styles: white with a gray-600 border on hover, secondary when switched on
    it('styles the canvas buttons through the button variables alone', () => {
      const css = bpmnModelerSource.replace(/\r\n/g, '\n')
      const rules = css.match(/\.canvas-controls \.btn[^{]*\{[^}]*\}/g).join('\n')
      expect(rules).not.toMatch(/!important/)
      expect(rules).toMatch(/--bs-btn-hover-bg: var\(--bs-white\)/)
      expect(rules).toMatch(/--bs-btn-hover-border-color: var\(--bs-gray-600\)/)
      expect(rules).toMatch(/--bs-btn-active-bg: var\(--bs-secondary\)/)
    })

    it('toggleMinimap calls minimap toggle', async () => {
      const wrapper = mountBpmnModeler()
      await flushPromises()
      const buttons = wrapper.findAll('button')
      const minimapBtn = buttons.find(b => b.attributes('aria-pressed') !== undefined)
      if (minimapBtn) {
        await minimapBtn.trigger('click')
        expect(bpmnInstance.minimap.toggle).toHaveBeenCalled()
      }
    })
  })

  // The search is only reachable with Ctrl+F while the canvas has focus; the button makes it visible
  describe('search button', () => {
    const fire = name => bpmnInstance.eventBus.on.mock.calls.filter(([event]) => event === name).at(-1)[1]()

    it('opens the same search as Ctrl+F', async () => {
      const wrapper = mountBpmnModeler()
      await flushPromises()
      bpmnInstance.searchPad.toggle.mockClear()

      await wrapper.find('button.search-elements').trigger('click')

      expect(bpmnInstance.searchPad.toggle).toHaveBeenCalledTimes(1)
    })

    it('shows the search as open until it closes, however it was closed', async () => {
      const wrapper = mountBpmnModeler()
      await flushPromises()
      const button = () => wrapper.find('button.search-elements')
      expect(button().attributes('aria-pressed')).toBe('false')

      fire('searchPad.opened')
      await flushPromises()
      expect(button().attributes('aria-pressed')).toBe('true')
      // The look of a pressed button: a dark fill would hide the grey icon
      expect(button().classes()).toContain('active')
      expect(button().classes()).not.toContain('btn-secondary')

      // Escape or picking a result closes it without the button
      fire('searchPad.closed')
      await flushPromises()
      expect(button().attributes('aria-pressed')).toBe('false')
      expect(button().classes()).not.toContain('active')
    })

    // The search closes on any click that reaches the page, so the opening click must not get there
    it('keeps its click from reaching the page', async () => {
      const wrapper = mountBpmnModeler()
      await flushPromises()
      const reached = vi.fn()
      wrapper.element.addEventListener('click', reached)

      wrapper.find('button.search-elements').element.dispatchEvent(new MouseEvent('click', { bubbles: true }))

      expect(reached).not.toHaveBeenCalled()
    })

    it('names the shortcut', async () => {
      const wrapper = mountBpmnModeler()
      await flushPromises()

      expect(wrapper.find('button.search-elements').attributes('aria-label')).toBe('buttons.searchElements')
    })
  })

  describe('lifecycle', () => {
    it('emits resizeTabNav on mount', async () => {
      const wrapper = mountBpmnModeler()
      await flushPromises()
      expect(wrapper.emitted('resizeTabNav')).toBeTruthy()
    })

    it('emits showDiagram on successful open', async () => {
      const wrapper = mountBpmnModeler()
      await flushPromises()
      expect(wrapper.emitted('showDiagram')).toBeTruthy()
    })

    it('creates bpmn Modeler instance', async () => {
      const BpmnJS = (await import('bpmn-js/lib/Modeler')).default
      mountBpmnModeler()
      await flushPromises()
      expect(BpmnJS).toHaveBeenCalled()
    })
  })

  describe('bpmn-tools slot', () => {
    const BpmnToolStub = { name: 'BpmnToolStub', props: ['tabElement'], template: '<div class="bpmn-tool-stub" />' }

    afterEach(() => {
      getPlugin.mockReturnValue(null)
    })

    it('hands the plugin the tab', async () => {
      getPlugin.mockReturnValue(BpmnToolStub)
      const wrapper = mountBpmnModeler()
      await flushPromises()

      expect(wrapper.findComponent(BpmnToolStub).props('tabElement')).toStrictEqual(defaultTabElement)
    })

    it('is not rendered on a read-only tab, as the tools change the diagram', async () => {
      getPlugin.mockReturnValue(BpmnToolStub)
      const wrapper = mountBpmnModeler({ readOnly: true })
      await flushPromises()

      expect(wrapper.findComponent(BpmnToolStub).exists()).toBe(false)
    })
  })

  // diagram-js stops an event at a listener that returns a value; the overlays, lint markers among
  // them, follow a moved element only from a later element.changed listener
  describe('diagram event listeners', () => {
    it.each(['element.changed', 'element.click'])('hand nothing back to %s, so the event goes on', async event => {
      mountBpmnModeler()
      await flushPromises()
      const listener = bpmnInstance.instance.on.mock.calls.filter(([name]) => name === event).at(-1)[1]

      expect(listener({ element: { id: 'Task_1', type: 'bpmn:Task', businessObject: { $type: 'bpmn:Task' }, di: { bpmnElement: { $type: 'bpmn:Task' } } } })).toBeUndefined()
      await flushPromises()
    })
  })

  describe('going to a problem', () => {
    it('lets the lint problems lead to their element, and stops on unmount', async () => {
      const wrapper = mountBpmnModeler()
      await flushPromises()

      const [modeler, onProblem, getLabel] = navigationMocks.installLintProblemNavigation.mock.calls[0]
      expect(modeler).toBe(bpmnInstance.instance)
      translateValue.mockClear()
      getLabel()
      expect(translateValue).toHaveBeenCalledWith('lintProblemsLabel')

      onProblem({ elementId: 'Task_1', field: null })
      expect(navigationMocks.showElementProblem).toHaveBeenCalledWith(bpmnInstance.instance, { elementId: 'Task_1', field: null }, expect.any(Object))

      wrapper.unmount()
      expect(navigationMocks.stop).toHaveBeenCalled()
    })

    it('shows a problem of the deployment the same way', async () => {
      const wrapper = mountBpmnModeler()
      await flushPromises()

      wrapper.vm.showProblem({ elementIds: ['Process_1'], field: 'historyTimeToLive' })
      expect(navigationMocks.showElementProblem).toHaveBeenCalledWith(bpmnInstance.instance,
        { elementIds: ['Process_1'], field: 'historyTimeToLive' },
        expect.objectContaining({ openPanel: expect.any(Function) }))
    })

    it('can show a problem only when the diagram has one of its elements', async () => {
      const wrapper = mountBpmnModeler()
      await flushPromises()

      expect(wrapper.vm.canShowProblem({ elementIds: ['Task_1'] })).toBe(true)
      navigationMocks.findProblemElement.mockReturnValueOnce(null)
      expect(wrapper.vm.canShowProblem({ elementIds: ['Signal_1'] })).toBe(false)
      expect(navigationMocks.findProblemElement).toHaveBeenLastCalledWith(bpmnInstance.instance, { elementIds: ['Signal_1'] })
    })

    it('waits with a problem of a tab that is not shown until the user comes back to it', async () => {
      const chatOnTabChange = vi.fn()
      const wrapper = mountBpmnModeler({ isActiveTab: false, activePropertiesTab: 'chat', chatOnTabChange })
      await flushPromises()

      wrapper.vm.showProblem({ elementIds: ['Task_1'] })
      expect(navigationMocks.showElementProblem).not.toHaveBeenCalled()

      await wrapper.setProps({ isActiveTab: true })
      await flushPromises()
      expect(navigationMocks.showElementProblem).toHaveBeenCalledTimes(1)
      expect(navigationMocks.showElementProblem.mock.calls[0][1]).toEqual({ elementIds: ['Task_1'] })

      await wrapper.setProps({ isActiveTab: false })
      await wrapper.setProps({ isActiveTab: true })
      await flushPromises()
      expect(navigationMocks.showElementProblem).toHaveBeenCalledTimes(1)
      expect(chatOnTabChange).not.toHaveBeenCalled()
    })

    it('sets up the script editor of a script task it goes to, as a click on the shape does', async () => {
      const wrapper = mountBpmnModeler()
      await flushPromises()
      const panel = document.createElement('div')
      panel.innerHTML = '<textarea id="bio-properties-panel-scriptValue"></textarea>'
      wrapper.findComponent({ name: 'PropertiesPanel' }).vm.propertiesPanelEl = panel
      await flushPromises()
      navigationMocks.showElementProblem.mockReturnValueOnce({ type: 'bpmn:ScriptTask', di: { bpmnElement: { scriptFormat: 'javascript' } } })

      wrapper.vm.showProblem({ elementIds: ['Script_1'] })

      await vi.waitFor(() => expect(panel.querySelector('#monaco-editor-script-task-wrapper')).not.toBeNull())
      expect(panel.querySelector('textarea').style.display).toBe('none')
    })

    it('expands a collapsed panel and switches from another panel tab back to the properties', async () => {
      const chatOnTabChange = vi.fn()
      const wrapper = mountBpmnModeler({ activePropertiesTab: 'chat', chatOnTabChange })
      await flushPromises()

      wrapper.vm.showProblem({ elementId: 'Task_1' })
      navigationMocks.showElementProblem.mock.calls[0][2].openPanel()

      expect(layoutStubs.PropertiesPanel.methods._expand).toHaveBeenCalled()
      expect(chatOnTabChange).toHaveBeenCalledWith('properties')
    })

    it('leaves the panel tab alone when the properties are shown', async () => {
      const chatOnTabChange = vi.fn()
      const wrapper = mountBpmnModeler({ activePropertiesTab: 'properties', chatOnTabChange })
      await flushPromises()

      wrapper.vm.showProblem({ elementId: 'Task_1' })
      navigationMocks.showElementProblem.mock.calls[0][2].openPanel()

      expect(chatOnTabChange).not.toHaveBeenCalled()
    })

    it('cannot show a problem while the XML editor is shown instead', async () => {
      const wrapper = mountBpmnModeler()
      await flushPromises()
      expect(wrapper.vm.canShowProblem()).toBe(true)
      wrapper.vm.togglePropertiesPanel(false)

      wrapper.vm.showProblem({ elementId: 'Task_1' })

      expect(wrapper.vm.canShowProblem()).toBe(false)
      expect(navigationMocks.showElementProblem.mock.calls[0][2].openPanel()).toBe(false)
      expect(layoutStubs.PropertiesPanel.methods._expand).not.toHaveBeenCalled()
    })
  })

  describeLoadVersionHook({
    mount: (tabElement, provide) => mountBpmnModeler({ tabElement }, provide),
    xml: id => `<bpmn:definitions id="${id}"/>`,
    modelerMocks,
    autosaveMocks,
    saveCall: 'saveProcess',
  })
})
