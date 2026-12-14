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
import { flushPromises } from '@vue/test-utils'
import { ref, inject } from 'vue'
import { defaultTabElement } from './modelerTestUtils.js'

// For a vi.mock of useAutosave: the real autosave, with its calls watched through the spies put in `spies`
export const spyOnAutosave = (real, spies) => ({
  default: (saveFn, options) => {
    const autosave = real.default(saveFn, options)
    spies.settle = vi.spyOn(autosave, 'settle')
    spies.schedule = vi.spyOn(autosave, 'schedule')
    spies.cancel = vi.spyOn(autosave, 'cancel')
    return autosave
  },
})

/**
 * The loadVersionHook tests of BpmnModeler and DmnModeler, which provide the same hook.
 *
 * @param {object} setup
 * @param {(tabElement: object, provide: object) => object} setup.mount - mounts the modeler with these extra provides
 * @param {(id: string) => string} setup.xml - a diagram of the modeler's type
 * @param {object} setup.modelerMocks - the mocked useModeler
 * @param {object} setup.autosaveMocks - the spies filled by spyOnAutosave
 * @param {string} setup.saveCall - the useModeler call a save makes
 */
export function describeLoadVersionHook({ mount, xml, modelerMocks, autosaveMocks, saveCall }) {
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
    const mountWithVersionButton = (tabElement = defaultTabElement, provide = {}) =>
      mount(tabElement, { versionButtonComponent: versionButton, ...provide })
    const expectImported = id => expect(modelerMocks.validate).toHaveBeenCalledWith(expect.anything(), xml(id))
    const expectNotImported = id => expect(modelerMocks.validate).not.toHaveBeenCalledWith(expect.anything(), xml(id))

    beforeEach(() => {
      loadVersion = null
      modelerMocks.processHistoryListComp = ref([{ version: 3 }, { version: 2 }])
    })
    afterEach(() => { modelerMocks.processHistoryListComp = originalHistory })

    it('marks an older snapshot as not saved and keeps save waiting for an edit', async () => {
      mountWithVersionButton()
      await flushPromises()

      await loadVersion(xml('v2'), 2)

      expectImported('v2')
      expect(modelerMocks.isStoredVersion).toHaveBeenCalledWith(2)
      expect(modelerMocks.toggleVersionNotSaved).toHaveBeenCalledWith(true, 0)
      expect(modelerMocks.toggleEnableSave).toHaveBeenLastCalledWith(false, 0)
      expect(modelerMocks.changeActiveVersion).toHaveBeenCalledWith(2)
    })

    it('leaves the tab clean when the newest snapshot, the stored one, is opened', async () => {
      modelerMocks.isStoredVersion.mockResolvedValueOnce(true)
      mountWithVersionButton()
      await flushPromises()

      await loadVersion(xml('v3'), 3)

      expect(modelerMocks.toggleVersionNotSaved).toHaveBeenCalledWith(false, 0)
      expect(modelerMocks.toggleVersionNotSaved).not.toHaveBeenCalledWith(true, 0)
      expect(modelerMocks.changeActiveVersion).toHaveBeenCalledWith(3)
    })

    // An edit made while the history request runs must not be wiped by resetting canSave
    it('imports the snapshot only once the history has answered', async () => {
      let answer
      modelerMocks.isStoredVersion.mockReturnValueOnce(new Promise(resolve => { answer = resolve }))
      mountWithVersionButton()
      await flushPromises()

      const loading = loadVersion(xml('v2'), 2)
      await flushPromises()
      expectNotImported('v2')

      answer(false)
      await loading
      expectImported('v2')
      expect(modelerMocks.toggleVersionNotSaved).toHaveBeenCalledWith(true, 0)
    })

    it('opens only the newest pick when an older one is still waiting for the history', async () => {
      let olderAnswer
      modelerMocks.isStoredVersion.mockReturnValueOnce(new Promise(resolve => { olderAnswer = resolve }))
      mountWithVersionButton()
      await flushPromises()

      const older = loadVersion(xml('v1'), 1)
      await flushPromises()
      await loadVersion(xml('v2'), 2)
      olderAnswer(false)
      await older

      expectNotImported('v1')
      expectImported('v2')
      expect(modelerMocks.changeActiveVersion).not.toHaveBeenCalledWith(1)
      expect(modelerMocks.changeActiveVersion).toHaveBeenLastCalledWith(2)
    })

    // Else the guard takes the leftover timer for edits and asks over a saved tab
    it('drops the pending autosave on a manual save, not on an autosave', async () => {
      const wrapper = mountWithVersionButton()
      await flushPromises()

      await wrapper.vm._saveDiagram(true)
      expect(autosaveMocks.cancel).not.toHaveBeenCalled()
      await wrapper.vm._saveDiagram()
      expect(autosaveMocks.cancel).toHaveBeenCalledOnce()
      expect(modelerMocks[saveCall]).toHaveBeenCalledTimes(2)
    })

    describe('over unsaved work', () => {
      const edited = { ...defaultTabElement, canSave: true }

      it('asks first and leaves the tab as it is when the user cancels', async () => {
        const confirmDiscardChanges = vi.fn().mockResolvedValue(false)
        mountWithVersionButton(edited, { confirmDiscardChanges })
        await flushPromises()

        await loadVersion(xml('v2'), 2)

        expect(confirmDiscardChanges).toHaveBeenCalledOnce()
        expect(modelerMocks.isStoredVersion).not.toHaveBeenCalled()
        expectNotImported('v2')
        expect(modelerMocks.toggleVersionNotSaved).not.toHaveBeenCalled()
        expect(modelerMocks.changeActiveVersion).not.toHaveBeenCalledWith(2)
      })

      // Held back while the user decides, it stores neither the discarded edits nor the version
      it('holds a pending autosave back while asking, and schedules it again when the user keeps the edits', async () => {
        const confirmDiscardChanges = vi.fn().mockResolvedValue(false)
        mountWithVersionButton(edited, { confirmDiscardChanges })
        await flushPromises()
        autosaveMocks.settle.mockResolvedValueOnce(true)

        await loadVersion(xml('v2'), 2)

        expect(autosaveMocks.settle.mock.invocationCallOrder[0]).toBeLessThan(confirmDiscardChanges.mock.invocationCallOrder[0])
        expect(autosaveMocks.schedule).toHaveBeenCalledOnce()
      })

      it('opens the version once the user agrees, after the autosave has settled', async () => {
        const confirmDiscardChanges = vi.fn().mockResolvedValue(true)
        mountWithVersionButton(edited, { confirmDiscardChanges })
        await flushPromises()

        await loadVersion(xml('v2'), 2)

        expect(autosaveMocks.settle).toHaveBeenCalledOnce()
        expect(autosaveMocks.settle.mock.invocationCallOrder[0])
          .toBeLessThan(modelerMocks.isStoredVersion.mock.invocationCallOrder[0])
        expectImported('v2')
        expect(modelerMocks.toggleVersionNotSaved).toHaveBeenCalledWith(true, 0)
        expect(modelerMocks.changeActiveVersion).toHaveBeenCalledWith(2)
      })

      // The version it replaces stays in the history
      it('does not ask over an opened version without edits', async () => {
        const confirmDiscardChanges = vi.fn()
        mountWithVersionButton({ ...defaultTabElement, changedVersion: true }, { confirmDiscardChanges })
        await flushPromises()

        await loadVersion(xml('v2'), 2)

        expect(confirmDiscardChanges).not.toHaveBeenCalled()
        expectImported('v2')
      })
    })
  })
}
