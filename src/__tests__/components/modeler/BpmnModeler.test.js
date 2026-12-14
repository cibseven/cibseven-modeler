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
import { ref, inject } from 'vue'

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
  const real = await importOriginal()
  return {
    default: (saveFn, options) => {
      const autosave = real.default(saveFn, options)
      autosaveMocks.settle = vi.spyOn(autosave, 'settle')
      autosaveMocks.schedule = vi.spyOn(autosave, 'schedule')
      autosaveMocks.cancel = vi.spyOn(autosave, 'cancel')
      return autosave
    },
  }
})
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
    createMonacoEditorForScripts: vi.fn(),
  }),
}))

import BpmnModeler from '../../../components/modeler/BpmnModeler.vue'
import bpmnModelerSource from '../../../components/modeler/BpmnModeler.vue?raw'
import { getPlugin } from '../../../plugins/pluginsConfig'
import { defaultTabElement } from '../../helpers/modelerTestUtils.js'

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
    methods: { _changeWidth: vi.fn(() => 400) },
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

  // The enterprise version button opens a snapshot through this hook
  describe('loadVersionHook', () => {
    const originalHistory = modelerMocks.processHistoryListComp
    let loadVersion = null
    const versionButton = {
      name: 'VersionButtonStub',
      setup() {
        loadVersion = inject('loadVersionHook', null)
        return () => null
      },
    }

    beforeEach(() => {
      loadVersion = null
      modelerMocks.processHistoryListComp = ref([{ version: 3 }, { version: 2 }])
    })
    afterEach(() => { modelerMocks.processHistoryListComp = originalHistory })

    it('marks an older snapshot as not saved and keeps save waiting for an edit', async () => {
      mountBpmnModeler({}, { versionButtonComponent: versionButton })
      await flushPromises()

      await loadVersion('<bpmn:definitions id="v2"/>', 2)

      expect(modelerMocks.validate).toHaveBeenCalledWith(expect.anything(), '<bpmn:definitions id="v2"/>')
      expect(modelerMocks.isStoredVersion).toHaveBeenCalledWith(2)
      expect(modelerMocks.toggleVersionNotSaved).toHaveBeenCalledWith(true, 0)
      expect(modelerMocks.toggleEnableSave).toHaveBeenLastCalledWith(false, 0)
      expect(modelerMocks.changeActiveVersion).toHaveBeenCalledWith(2)
    })

    it('leaves the tab clean when the newest snapshot, the stored one, is opened', async () => {
      modelerMocks.isStoredVersion.mockResolvedValueOnce(true)
      mountBpmnModeler({}, { versionButtonComponent: versionButton })
      await flushPromises()

      await loadVersion('<bpmn:definitions id="v3"/>', 3)

      expect(modelerMocks.toggleVersionNotSaved).toHaveBeenCalledWith(false, 0)
      expect(modelerMocks.toggleVersionNotSaved).not.toHaveBeenCalledWith(true, 0)
      expect(modelerMocks.changeActiveVersion).toHaveBeenCalledWith(3)
    })

    // An edit made while the history request runs must not be wiped by resetting canSave
    it('imports the snapshot only once the history has answered', async () => {
      let answer
      modelerMocks.isStoredVersion.mockReturnValueOnce(new Promise(resolve => { answer = resolve }))
      mountBpmnModeler({}, { versionButtonComponent: versionButton })
      await flushPromises()

      const loading = loadVersion('<bpmn:definitions id="v2"/>', 2)
      await flushPromises()
      expect(modelerMocks.validate).not.toHaveBeenCalledWith(expect.anything(), '<bpmn:definitions id="v2"/>')

      answer(false)
      await loading
      expect(modelerMocks.validate).toHaveBeenCalledWith(expect.anything(), '<bpmn:definitions id="v2"/>')
      expect(modelerMocks.toggleVersionNotSaved).toHaveBeenCalledWith(true, 0)
    })

    it('opens only the newest pick when an older one is still waiting for the history', async () => {
      let olderAnswer
      modelerMocks.isStoredVersion.mockReturnValueOnce(new Promise(resolve => { olderAnswer = resolve }))
      mountBpmnModeler({}, { versionButtonComponent: versionButton })
      await flushPromises()

      const older = loadVersion('<bpmn:definitions id="v1"/>', 1)
      await flushPromises()
      await loadVersion('<bpmn:definitions id="v2"/>', 2)
      olderAnswer(false)
      await older

      expect(modelerMocks.validate).not.toHaveBeenCalledWith(expect.anything(), '<bpmn:definitions id="v1"/>')
      expect(modelerMocks.validate).toHaveBeenCalledWith(expect.anything(), '<bpmn:definitions id="v2"/>')
      expect(modelerMocks.changeActiveVersion).not.toHaveBeenCalledWith(1)
      expect(modelerMocks.changeActiveVersion).toHaveBeenLastCalledWith(2)
    })

    // Else the guard takes the leftover timer for edits and asks over a saved tab
    it('drops the pending autosave on a manual save, not on an autosave', async () => {
      const wrapper = mountBpmnModeler({}, { versionButtonComponent: versionButton })
      await flushPromises()

      await wrapper.vm._saveDiagram(true)
      expect(autosaveMocks.cancel).not.toHaveBeenCalled()
      await wrapper.vm._saveDiagram()
      expect(autosaveMocks.cancel).toHaveBeenCalledOnce()
      expect(modelerMocks.saveProcess).toHaveBeenCalledTimes(2)
    })

    describe('over unsaved work', () => {
      it('asks first and leaves the tab as it is when the user cancels', async () => {
        const confirmDiscardChanges = vi.fn().mockResolvedValue(false)
        mountBpmnModeler({ tabElement: { ...defaultTabElement, canSave: true } }, { versionButtonComponent: versionButton, confirmDiscardChanges })
        await flushPromises()

        await loadVersion('<bpmn:definitions id="v2"/>', 2)

        expect(confirmDiscardChanges).toHaveBeenCalledOnce()
        expect(modelerMocks.isStoredVersion).not.toHaveBeenCalled()
        expect(modelerMocks.validate).not.toHaveBeenCalledWith(expect.anything(), '<bpmn:definitions id="v2"/>')
        expect(modelerMocks.toggleVersionNotSaved).not.toHaveBeenCalled()
        expect(modelerMocks.changeActiveVersion).not.toHaveBeenCalledWith(2)
      })

      // Held back while the user decides, it stores neither the discarded edits nor the version
      it('holds a pending autosave back while asking, and schedules it again when the user keeps the edits', async () => {
        const confirmDiscardChanges = vi.fn().mockResolvedValue(false)
        mountBpmnModeler({ tabElement: { ...defaultTabElement, canSave: true } }, { versionButtonComponent: versionButton, confirmDiscardChanges })
        await flushPromises()
        autosaveMocks.settle.mockResolvedValueOnce(true)

        await loadVersion('<bpmn:definitions id="v2"/>', 2)

        expect(autosaveMocks.settle.mock.invocationCallOrder[0]).toBeLessThan(confirmDiscardChanges.mock.invocationCallOrder[0])
        expect(autosaveMocks.schedule).toHaveBeenCalledOnce()
      })

      it('opens the version once the user agrees, after the autosave has settled', async () => {
        const confirmDiscardChanges = vi.fn().mockResolvedValue(true)
        mountBpmnModeler({ tabElement: { ...defaultTabElement, canSave: true } }, { versionButtonComponent: versionButton, confirmDiscardChanges })
        await flushPromises()

        await loadVersion('<bpmn:definitions id="v2"/>', 2)

        expect(autosaveMocks.settle).toHaveBeenCalledOnce()
        expect(autosaveMocks.settle.mock.invocationCallOrder[0])
          .toBeLessThan(modelerMocks.isStoredVersion.mock.invocationCallOrder[0])
        expect(modelerMocks.validate).toHaveBeenCalledWith(expect.anything(), '<bpmn:definitions id="v2"/>')
        expect(modelerMocks.toggleVersionNotSaved).toHaveBeenCalledWith(true, 0)
        expect(modelerMocks.changeActiveVersion).toHaveBeenCalledWith(2)
      })

      // The version it replaces stays in the history
      it('does not ask over an opened version without edits', async () => {
        const confirmDiscardChanges = vi.fn()
        mountBpmnModeler({ tabElement: { ...defaultTabElement, changedVersion: true } }, { versionButtonComponent: versionButton, confirmDiscardChanges })
        await flushPromises()

        await loadVersion('<bpmn:definitions id="v2"/>', 2)

        expect(confirmDiscardChanges).not.toHaveBeenCalled()
        expect(modelerMocks.validate).toHaveBeenCalledWith(expect.anything(), '<bpmn:definitions id="v2"/>')
      })
    })
  })
})
