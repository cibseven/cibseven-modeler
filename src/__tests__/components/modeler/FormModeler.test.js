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

const formMocks = vi.hoisted(() => {
  const formEditor = {
    value: {
      getSchema: vi.fn(() => ({ id: 'form1' })),
      get: vi.fn(() => ({ undo: vi.fn(), redo: vi.fn() })),
    },
  }
  return {
    initializeFormEditor: vi.fn(),
    importJson: vi.fn(),
    saveXmlAfterUpdate: vi.fn(),
    save: vi.fn(),
    restartFormJs: vi.fn().mockResolvedValue(undefined),
    destroyFormJs: vi.fn(),
    getFormId: vi.fn().mockResolvedValue('form1'),
    scheduleAutosave: vi.fn(),
    settleAutosave: vi.fn().mockResolvedValue(false),
    getFormHistoryList: vi.fn().mockResolvedValue(null),
    changeActiveVersion: vi.fn(),
    isStoredVersion: vi.fn().mockResolvedValue(false),
    formHistoryListComp: { value: null },
    activeVersion: { value: -1 },
    formEditor,
    propertiesPanelComponent: { value: null },
  }
})

const panelMocks = vi.hoisted(() => ({
  updateParentHeight: vi.fn(),
  updateParentWidth: vi.fn(),
  changeWidth: vi.fn(),
  canvasWidth: { value: 400 },
  parentWidth: { value: 700 },
  isVisiblePropertyPanel: { value: true },
  togglePropertiesPanel: vi.fn(),
}))

vi.mock('../../../composables/useForm.js', () => ({
  default: () => formMocks,
}))

vi.mock('../../../composables/usePropertiesPanel.js', () => ({
  default: () => panelMocks,
}))

vi.mock('../../../plugins/pluginsConfig', () => ({
  getPlugin: vi.fn(() => null),
}))

import FormModeler from '../../../components/modeler/FormModeler.vue'
import { getPlugin } from '../../../plugins/pluginsConfig'
import { defaultTabElement } from '../../helpers/modelerTestUtils.js'

function mountFormModeler(props = {}, slots = {}) {
  return mount(FormModeler, {
    props: {
      json: '{"id":"form1"}',
      isModelerVisible: false,
      isActiveTab: true,
      tabElementIndex: 0,
      tabElement: defaultTabElement,
      activePropertiesTab: 'properties',
      ...props,
    },
    slots: { default: '<div class="editor-slot">Editor</div>', ...slots },
    global: {
      stubs: {
        PropertiesPanel: { template: '<div class="properties-panel-stub" />' },
        MenuActionButtons: {
          template: '<div class="menu-stub"><slot name="leftButtons" /></div>',
        },
      },
    },
  })
}

describe('FormModeler', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    panelMocks.canvasWidth.value = 400
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('history', () => {
    const menuWithRightButtons = {
      template: '<div class="menu-stub"><slot name="leftButtons" /><slot name="rightButtons" /></div>',
    }

    function mountWithHistory(historyList, extraProvides = {}) {
      formMocks.formHistoryListComp = ref(historyList)
      formMocks.activeVersion = ref(historyList?.[0]?.version ?? -1)
      return mount(FormModeler, {
        props: {
          json: '{"id":"form1"}',
          isModelerVisible: false,
          isActiveTab: true,
          tabElementIndex: 0,
          tabElement: defaultTabElement,
          activePropertiesTab: 'properties',
        },
        global: {
          provide: {
            ...extraProvides,
            versionButtonComponent: {
              name: 'VersionButtonStub',
              props: ['historyList', 'activeVersion', 'contentField'],
              template: '<button class="version-stub">{{ contentField }}-{{ activeVersion }}</button>',
            },
          },
          stubs: {
            PropertiesPanel: { template: '<div class="properties-panel-stub" />' },
            MenuActionButtons: menuWithRightButtons,
          },
        },
      })
    }

    /**
     * The version button lives in the enterprise package and restores through this hook,
     * so it is the contract between the two.
     */
    it('loads a selected snapshot without turning it into an unsaved edit', async () => {
      let loadVersion = null
      const wrapper = mount(FormModeler, {
        props: {
          json: '{"id":"form1"}',
          isModelerVisible: true,
          isActiveTab: true,
          tabElementIndex: 0,
          tabElement: defaultTabElement,
          activePropertiesTab: 'properties',
        },
        slots: {
          default: {
            name: 'HistoryConsumer',
            setup() {
              loadVersion = inject('loadVersionHook', null)
              return () => null
            },
          },
        },
        global: {
          stubs: {
            PropertiesPanel: { template: '<div class="properties-panel-stub" />' },
            MenuActionButtons: menuWithRightButtons,
          },
        },
      })
      await flushPromises()

      await loadVersion({ id: 'form1', components: [] }, 2)

      expect(formMocks.importJson).toHaveBeenCalledWith({ id: 'form1', components: [] })
      expect(formMocks.changeActiveVersion).toHaveBeenCalledWith(2)
      expect(formMocks.isStoredVersion).toHaveBeenCalledWith(2)
      expect(wrapper.emitted('toggleVersionNotSaved')?.at(-1)).toEqual([true, 0])
      // Saving waits for a real edit, as it does after loading a diagram version
      expect(wrapper.emitted('toggleEnableSave')?.at(-1)).toEqual([false, 0])

      // The newest snapshot is the stored form, so opening it leaves nothing to save
      formMocks.isStoredVersion.mockResolvedValueOnce(true)
      await loadVersion({ id: 'form1', components: [] }, 3)
      expect(wrapper.emitted('toggleVersionNotSaved')?.at(-1)).toEqual([false, 0])
      expect(formMocks.changeActiveVersion).toHaveBeenLastCalledWith(3)

      // The import waits for the history, so an edit made meanwhile is not wiped by resetting canSave
      formMocks.importJson.mockClear()
      let answer
      formMocks.isStoredVersion.mockReturnValueOnce(new Promise(resolve => { answer = resolve }))
      const loading = loadVersion({ id: 'form1', components: [] }, 1)
      await flushPromises()
      expect(formMocks.importJson).not.toHaveBeenCalled()
      answer(false)
      await loading
      expect(formMocks.importJson).toHaveBeenCalledWith({ id: 'form1', components: [] })
    })

    describe('opening a snapshot over unsaved work', () => {
      const mountWithHook = async (tabElement, confirmDiscardChanges) => {
        let loadVersion = null
        const wrapper = mount(FormModeler, {
          props: { json: '{"id":"form1"}', isModelerVisible: true, isActiveTab: true, tabElementIndex: 0, tabElement, activePropertiesTab: 'properties' },
          slots: {
            default: {
              name: 'HistoryConsumer',
              setup() {
                loadVersion = inject('loadVersionHook', null)
                return () => null
              },
            },
          },
          global: {
            provide: { confirmDiscardChanges },
            stubs: { PropertiesPanel: { template: '<div class="properties-panel-stub" />' }, MenuActionButtons: menuWithRightButtons },
          },
        })
        await flushPromises()
        return { wrapper, loadVersion: (...args) => loadVersion(...args) }
      }

      it('asks first and leaves the tab as it is when the user cancels', async () => {
        const confirmDiscardChanges = vi.fn().mockResolvedValue(false)
        const { wrapper, loadVersion } = await mountWithHook({ ...defaultTabElement, canSave: true }, confirmDiscardChanges)

        await loadVersion({ id: 'form1', components: [] }, 2)

        expect(confirmDiscardChanges).toHaveBeenCalledOnce()
        expect(formMocks.scheduleAutosave).not.toHaveBeenCalled()
        expect(formMocks.isStoredVersion).not.toHaveBeenCalled()
        expect(formMocks.importJson).not.toHaveBeenCalledWith({ id: 'form1', components: [] })
        expect(wrapper.emitted('toggleVersionNotSaved')).toBeUndefined()
      })

      // Held back while the user decides, it stores neither the discarded edits nor the snapshot
      it('holds a pending autosave back while asking, and schedules it again when the user keeps the edits', async () => {
        const confirmDiscardChanges = vi.fn().mockResolvedValue(false)
        formMocks.settleAutosave.mockResolvedValueOnce(true)
        const { loadVersion } = await mountWithHook({ ...defaultTabElement, canSave: true }, confirmDiscardChanges)

        await loadVersion({ id: 'form1', components: [] }, 2)

        expect(formMocks.settleAutosave.mock.invocationCallOrder[0]).toBeLessThan(confirmDiscardChanges.mock.invocationCallOrder[0])
        expect(formMocks.scheduleAutosave).toHaveBeenCalledOnce()
      })

      it('opens the snapshot once the user agrees, after the autosave has settled', async () => {
        const confirmDiscardChanges = vi.fn().mockResolvedValue(true)
        const { wrapper, loadVersion } = await mountWithHook({ ...defaultTabElement, canSave: true }, confirmDiscardChanges)

        await loadVersion({ id: 'form1', components: [] }, 2)

        expect(formMocks.settleAutosave).toHaveBeenCalledOnce()
        expect(formMocks.settleAutosave.mock.invocationCallOrder[0])
          .toBeLessThan(formMocks.isStoredVersion.mock.invocationCallOrder[0])
        expect(formMocks.importJson).toHaveBeenCalledWith({ id: 'form1', components: [] })
        expect(wrapper.emitted('toggleVersionNotSaved')?.at(-1)).toEqual([true, 0])
      })

      // The snapshot it replaces stays in the history
      it('does not ask over an opened snapshot without edits', async () => {
        const confirmDiscardChanges = vi.fn()
        const { loadVersion } = await mountWithHook({ ...defaultTabElement, changedVersion: true }, confirmDiscardChanges)

        await loadVersion({ id: 'form1', components: [] }, 2)

        expect(confirmDiscardChanges).not.toHaveBeenCalled()
        expect(formMocks.importJson).toHaveBeenCalledWith({ id: 'form1', components: [] })
      })
    })

    /** Comparing needs two states to compare, as it does for diagrams. */
    it('offers the comparison once a form has more than one snapshot', async () => {
      const compare = {
        name: 'CompareButtonStub',
        props: ['historyList', 'type'],
        template: '<button class="compare-stub">{{ type }}-{{ historyList.length }}</button>'
      }

      const withTwo = mountWithHistory([{ version: 2 }, { version: 1 }], { compareButtonComponent: compare })
      await flushPromises()
      expect(withTwo.find('.compare-stub').text()).toBe('form-2')

      const withOne = mountWithHistory([{ version: 1 }], { compareButtonComponent: compare })
      await flushPromises()
      expect(withOne.find('.compare-stub').exists()).toBe(false)
    })

    /** The community edition provides no version button, so the toolbar stays as it was. */
    it('shows no version button without one provided', async () => {
      formMocks.formHistoryListComp = ref([{ version: 1 }])
      const wrapper = mountFormModeler({}, {})
      await flushPromises()

      expect(wrapper.find('.version-stub').exists()).toBe(false)
    })

    it('shows the provided version button once the form has a history', async () => {
      const wrapper = mountWithHistory([{ version: 2 }, { version: 1 }])
      await flushPromises()

      const button = wrapper.find('.version-stub')
      expect(button.exists()).toBe(true)
      // A form snapshot carries its schema where a diagram carries XML
      expect(button.text()).toBe('formSchema-2')
    })

    it('shows no version button for a form without a history', async () => {
      const wrapper = mountWithHistory([])
      await flushPromises()

      expect(wrapper.find('.version-stub').exists()).toBe(false)
    })
  })

  describe('rendering', () => {
    it('renders canvas when modeler is not visible', async () => {
      const wrapper = mountFormModeler({ isModelerVisible: false })
      await flushPromises()
      expect(wrapper.find('.canvas').isVisible()).toBe(true)
    })

    it('renders slot when modeler is visible', async () => {
      const wrapper = mountFormModeler({ isModelerVisible: true })
      await flushPromises()
      expect(wrapper.find('.editor-slot').exists()).toBe(true)
    })

    it('renders properties panel stub', async () => {
      const wrapper = mountFormModeler()
      await flushPromises()
      expect(wrapper.find('.properties-panel-stub').exists()).toBe(true)
    })
  })

  describe('lifecycle', () => {
    it('calls initializeFormEditor on mount', async () => {
      mountFormModeler()
      await flushPromises()
      expect(formMocks.initializeFormEditor).toHaveBeenCalledWith(defaultTabElement.id)
    })

    it('emits resizeTabNav on mount', async () => {
      const wrapper = mountFormModeler()
      await flushPromises()
      expect(wrapper.emitted('resizeTabNav')).toBeTruthy()
    })

    it('registers resize listeners on mount', async () => {
      const addSpy = vi.spyOn(window, 'addEventListener')
      mountFormModeler()
      await flushPromises()
      expect(addSpy).toHaveBeenCalledWith('resize', panelMocks.updateParentWidth, true)
      expect(addSpy).toHaveBeenCalledWith('resize', panelMocks.updateParentHeight, true)
      addSpy.mockRestore()
    })

    it('calls restartFormJs when isActiveTab changes', async () => {
      const wrapper = mountFormModeler({ isActiveTab: true })
      await flushPromises()
      await wrapper.setProps({ isActiveTab: false })
      await flushPromises()
      expect(formMocks.restartFormJs).toHaveBeenCalled()
    })
  })

  describe('exposed methods', () => {
    it('applySchema imports json and enables save', async () => {
      const wrapper = mountFormModeler()
      await flushPromises()
      await wrapper.vm.applySchema({ id: 'new' })
      expect(formMocks.importJson).toHaveBeenCalled()
      expect(wrapper.emitted('toggleEnableSave')).toBeTruthy()
    })

    it('applySchema schedules the autosave the import suppressed', async () => {
      const wrapper = mountFormModeler()
      await flushPromises()
      await wrapper.vm.applySchema({ id: 'new' })
      expect(formMocks.scheduleAutosave).toHaveBeenCalled()
    })

    it('getCurrentSchemaJson returns stringified schema', async () => {
      const wrapper = mountFormModeler()
      await flushPromises()
      const json = wrapper.vm.getCurrentSchemaJson()
      expect(json).toContain('form1')
    })

    it('getCurrentSchemaJson returns null when no editor', async () => {
      formMocks.formEditor.value = null
      const wrapper = mountFormModeler()
      await flushPromises()
      expect(wrapper.vm.getCurrentSchemaJson()).toBeNull()
      formMocks.formEditor.value = {
        getSchema: vi.fn(() => ({ id: 'form1' })),
        get: vi.fn(() => ({ undo: vi.fn(), redo: vi.fn() })),
      }
    })

    it('_undo calls command stack undo', async () => {
      const undo = vi.fn()
      formMocks.formEditor.value = {
        getSchema: vi.fn(() => ({ id: 'form1' })),
        get: vi.fn(() => ({ undo, redo: vi.fn() })),
      }
      const wrapper = mountFormModeler()
      await flushPromises()
      wrapper.vm._undo()
      expect(undo).toHaveBeenCalled()
    })

    it('_redo calls command stack redo', async () => {
      const redo = vi.fn()
      formMocks.formEditor.value = {
        getSchema: vi.fn(() => ({ id: 'form1' })),
        get: vi.fn(() => ({ undo: vi.fn(), redo })),
      }
      const wrapper = mountFormModeler()
      await flushPromises()
      wrapper.vm._redo()
      expect(redo).toHaveBeenCalled()
    })

    it('togglePropertiesPanel is exposed', async () => {
      const wrapper = mountFormModeler()
      await flushPromises()
      wrapper.vm.togglePropertiesPanel(false)
      expect(panelMocks.togglePropertiesPanel).toHaveBeenCalledWith(false)
    })

    it('_saveDiagram calls save', async () => {
      const wrapper = mountFormModeler()
      await flushPromises()
      wrapper.vm._saveDiagram()
      expect(formMocks.save).toHaveBeenCalled()
    })
  })

  describe('form-tools slot', () => {
    const FormToolStub = {
      name: 'FormToolStub',
      props: ['applySchema', 'getCurrentSchema', 'tabElement'],
      template: '<div class="form-tool-stub" />',
    }

    afterEach(() => {
      getPlugin.mockReturnValue(null)
    })

    it('hands the plugin the editor callbacks and the tab', async () => {
      getPlugin.mockReturnValue(FormToolStub)
      const wrapper = mountFormModeler()
      await flushPromises()

      const tool = wrapper.findComponent(FormToolStub)
      expect(tool.exists()).toBe(true)
      expect(tool.props('tabElement')).toStrictEqual(defaultTabElement)
      // The callbacks must be the component's own, so a plugin editing the form
      // goes through the same import + enable-save path as the user.
      expect(tool.props('applySchema')).toBe(wrapper.vm.applySchema)
      expect(tool.props('getCurrentSchema')).toBe(wrapper.vm.getCurrentSchemaJson)
    })

    it('is not rendered while the tab is inactive', async () => {
      getPlugin.mockReturnValue(FormToolStub)
      const wrapper = mountFormModeler({ isActiveTab: false })
      await flushPromises()

      expect(wrapper.findComponent(FormToolStub).exists()).toBe(false)
    })

    it('is not rendered on a read-only tab, as the tools change the form', async () => {
      getPlugin.mockReturnValue(FormToolStub)
      const wrapper = mountFormModeler({ readOnly: true })
      await flushPromises()

      expect(wrapper.findComponent(FormToolStub).exists()).toBe(false)
    })
  })
})
