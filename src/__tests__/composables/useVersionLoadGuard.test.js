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
import { ref, provide } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { useVersionLoadGuard } from '../../composables/useVersionLoadGuard.js'
import { useDiscardConfirm } from '../../composables/useDiscardConfirm.js'

// A modeler (the child, which a tab close unmounts) under the dialog of CibsevenModeler
function mountGuard({ withDialog = true, hasEdits = false, settle = vi.fn().mockResolvedValue(false) } = {}) {
    const autosave = { settle, schedule: vi.fn() }
    const edits = ref(hasEdits)
    const show = ref(true)
    const cancelDiscardChanges = vi.fn()
    const confirm = vi.fn(() => dialog.confirmDiscardChanges())
    let guard
    let dialog
    const Modeler = {
        setup() { guard = useVersionLoadGuard(autosave, () => edits.value); return {} },
        template: '<div />',
    }
    const wrapper = mount({
        components: { Modeler },
        setup() {
            dialog = useDiscardConfirm()
            if (withDialog) {
                provide('confirmDiscardChanges', confirm)
                provide('cancelDiscardChanges', () => { cancelDiscardChanges(); dialog.cancelDiscard() })
            }
            return { show }
        },
        template: '<Modeler v-if="show" />',
    })
    return { wrapper, autosave, show, dialog, confirm, cancelDiscardChanges, open: () => guard() }
}

const deferred = () => {
    let resolve
    const promise = new Promise(r => { resolve = r })
    return { promise, resolve }
}

describe('useVersionLoadGuard', () => {
    it('lets the version open without asking when the tab has no edits', async () => {
        const { open, dialog, autosave } = mountGuard()
        await expect(open()).resolves.toBeTypeOf('function')
        expect(autosave.settle).toHaveBeenCalledOnce()
        expect(dialog.showDiscardModal.value).toBe(false)
    })

    it('asks over edits and lets the version open when the user agrees', async () => {
        const { open, dialog, autosave } = mountGuard({ hasEdits: true })
        const answer = open()
        await flushPromises()
        expect(dialog.showDiscardModal.value).toBe(true)
        dialog.acceptDiscard()
        await expect(answer).resolves.toBeTypeOf('function')
        expect(autosave.schedule).not.toHaveBeenCalled()
    })

    it('keeps the edits when the user cancels, with no autosave to schedule again', async () => {
        const { open, dialog, autosave } = mountGuard({ hasEdits: true })
        const answer = open()
        await flushPromises()
        dialog.cancelDiscard()
        await expect(answer).resolves.toBeNull()
        expect(autosave.schedule).not.toHaveBeenCalled()
    })

    // A finished save clears canSave even when the user edited while it ran
    it('asks over a held-back autosave though canSave is false, and schedules it again on cancel', async () => {
        const { open, dialog, autosave } = mountGuard({ settle: vi.fn().mockResolvedValue(true) })
        const answer = open()
        await flushPromises()
        expect(dialog.showDiscardModal.value).toBe(true)
        dialog.cancelDiscard()
        await expect(answer).resolves.toBeNull()
        expect(autosave.schedule).toHaveBeenCalledOnce()
    })

    it('drops a held-back autosave for good once the user agrees', async () => {
        const { open, dialog, autosave } = mountGuard({ settle: vi.fn().mockResolvedValue(true) })
        const answer = open()
        await flushPromises()
        dialog.acceptDiscard()
        await expect(answer).resolves.toBeTypeOf('function')
        expect(autosave.schedule).not.toHaveBeenCalled()
    })

    it('lets the version open over edits when there is no dialog to ask with', async () => {
        const { open } = mountGuard({ withDialog: false, hasEdits: true })
        await expect(open()).resolves.toBeTypeOf('function')
    })

    it('a replaced request does nothing, and the newer one schedules the held-back autosave on cancel', async () => {
        const settle = vi.fn().mockResolvedValueOnce(true).mockResolvedValue(false)
        const { open, dialog, autosave } = mountGuard({ hasEdits: true, settle })
        const first = open()
        await flushPromises()
        const second = open()
        await expect(first).resolves.toBeNull()
        expect(autosave.schedule).not.toHaveBeenCalled()
        expect(dialog.showDiscardModal.value).toBe(true)
        dialog.cancelDiscard()
        await expect(second).resolves.toBeNull()
        expect(autosave.schedule).toHaveBeenCalledOnce()
    })

    it('asks once for the newer of two versions picked while a save runs', async () => {
        const running = deferred()
        const { open, dialog, confirm } = mountGuard({ hasEdits: true, settle: vi.fn(() => running.promise) })
        const first = open()
        const second = open()
        running.resolve(false)
        await expect(first).resolves.toBeNull()
        await flushPromises()
        expect(dialog.showDiscardModal.value).toBe(true)
        dialog.acceptDiscard()
        await expect(second).resolves.toBeTypeOf('function')
        expect(confirm).toHaveBeenCalledOnce()
    })

    // The caller still waits for the history and the import after the check
    it('answers whether the pick is still the newest of a mounted tab', async () => {
        const { open, show } = mountGuard()
        const first = await open()
        expect(first()).toBe(true)
        const second = await open()
        expect(first()).toBe(false)
        expect(second()).toBe(true)
        show.value = false
        await flushPromises()
        expect(second()).toBe(false)
    })

    it('closes its question when the tab closes while asking, and opens nothing', async () => {
        const { open, show, autosave, cancelDiscardChanges } = mountGuard({ settle: vi.fn().mockResolvedValue(true) })
        const answer = open()
        await flushPromises()
        show.value = false
        await flushPromises()
        expect(cancelDiscardChanges).toHaveBeenCalledOnce()
        await expect(answer).resolves.toBeNull()
        expect(autosave.schedule).not.toHaveBeenCalled()
    })

    it('neither asks nor opens when the tab closes while a save runs', async () => {
        const running = deferred()
        const { open, show, confirm, cancelDiscardChanges } = mountGuard({ hasEdits: true, settle: vi.fn(() => running.promise) })
        const answer = open()
        show.value = false
        await flushPromises()
        running.resolve(false)
        await expect(answer).resolves.toBeNull()
        expect(confirm).not.toHaveBeenCalled()
        expect(cancelDiscardChanges).not.toHaveBeenCalled()
    })
})
