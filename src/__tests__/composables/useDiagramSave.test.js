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
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, ref } from 'vue'

vi.mock('../../services/processService.js', () => ({ keyExistsRemote: vi.fn().mockResolvedValue(false) }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (k, p) => (p ? `${k} ${JSON.stringify(p)}` : k) }) }))
import { keyExistsRemote } from '../../services/processService.js'
import useDiagramSave from '../../composables/useDiagramSave.js'

/**
 * Mount a minimal wrapper to exercise useDiagramSave.
 * Returns { save, emitted } via expose.
 */
function withSetup({ tabElement, tabElementIndex = 0, createSessionHook = null, autosaveHook = null, readOnly = false } = {}) {
    let composableResult
    const wrapper = mount(defineComponent({
        name: 'TestWrapper',
        setup() {
            const props = { tabElement: ref(tabElement).value, tabElementIndex, readOnly }
            const emitted = []
            const emit = (event, ...args) => emitted.push({ event, args })
            const sessionHooks = createSessionHook ? { createSessionHook } : {}
            composableResult = { ...useDiagramSave(props, emit, sessionHooks), emitted }
        },
        template: '<div />',
    }), autosaveHook ? { global: { provide: { autosaveHook } } } : undefined)
    return { ...composableResult, wrapper }
}

function makeTabElement(overrides = {}) {
    return { isSaved: false, replaceXml: false, ...overrides }
}

function makeSaveOpts(overrides = {}) {
    return {
        newName: 'My Diagram',
        newKey: 'my-key',
        storedKey: '',
        xml: '<xml/>',
        blob: {},
        storeStateSlice: [],
        itemKeyField: 'processkey',
        createFn: vi.fn().mockResolvedValue({ id: 'new-id', name: 'My Diagram', processkey: 'my-key' }),
        updateFn: vi.fn().mockResolvedValue({ id: 'upd-id', name: 'My Diagram', processkey: 'my-key' }),
        toTabPayload: r => ({ processId: r.id, processName: r.name, processKey: r.processkey, type: 'bpmn-c7' }),
        sessionResponse: null,
        ...overrides,
    }
}

describe('useDiagramSave', () => {
    beforeEach(() => vi.clearAllMocks())

    /** Autosave and every other way to save end here, and the backend would refuse it anyway. */
    it('sends nothing for a model the user may only look at', async () => {
        const opts = makeSaveOpts()
        const { save, emitted } = withSetup({ tabElement: makeTabElement({ isSaved: true }), readOnly: true })

        expect(await save(opts)).toBe(false)
        expect(opts.createFn).not.toHaveBeenCalled()
        expect(opts.updateFn).not.toHaveBeenCalled()
        expect(keyExistsRemote).not.toHaveBeenCalled()
        expect(emitted).toEqual([])
    })

    // The key a first save sends is fixed while it runs, so an id following the name cannot move (CIB7-3115)
    describe('a first save running', () => {
        const runningFlags = emitted => emitted.filter(e => e.event === 'set-first-save-running').map(e => e.args)

        it('is reported before anything is checked or sent, and its end after the tab is saved', async () => {
            const { save, emitted } = withSetup({ tabElement: makeTabElement(), tabElementIndex: 3 })
            const opts = makeSaveOpts({ createFn: vi.fn(async () => {
                expect(runningFlags(emitted)).toEqual([[true, 3]])
                return { id: 'new-id', name: 'My Diagram', processkey: 'my-key' }
            }) })

            expect(await save(opts)).toBe(true)
            const events = emitted.map(e => e.event)
            expect(events[0]).toBe('set-first-save-running')
            expect(events.lastIndexOf('set-first-save-running')).toBeGreaterThan(events.indexOf('toggleIsSaved'))
            expect(runningFlags(emitted)).toEqual([[true, 3], [false, 3]])
        })

        it.each([
            ['a duplicate key', { storeStateSlice: [{ processkey: 'my-key', folderId: null }] }],
            ['an empty response', { createFn: vi.fn().mockResolvedValue(null) }],
            ['a refusal', { createFn: vi.fn().mockRejectedValue(new Error('boom')) }],
        ])('ends when it fails on %s, so the key is free again', async (_, overrides) => {
            const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
            const { save, emitted } = withSetup({ tabElement: makeTabElement() })

            expect(await save(makeSaveOpts(overrides))).toBe(false)
            expect(runningFlags(emitted)).toEqual([[true, 0], [false, 0]])
            errorSpy.mockRestore()
        })

        it('is not reported for a diagram that is already saved', async () => {
            const { save, emitted } = withSetup({ tabElement: makeTabElement({ isSaved: true }) })
            await save(makeSaveOpts())
            expect(runningFlags(emitted)).toEqual([])
        })
    })

    describe('create path (isSaved = false)', () => {
        it('calls createFn and emits success events', async () => {
            const { save, emitted } = withSetup({ tabElement: makeTabElement() })
            const result = await save(makeSaveOpts())

            expect(result).toBe(true)
            const events = emitted.map(e => e.event)
            expect(events).toContain('updateStoredLocalStorageTabNavList')
            expect(events).toContain('showToastMessage')
            expect(events).toContain('toggleEnableSave')
            expect(events).toContain('toggleIsSaved')
            expect(events).toContain('toggleVersionNotSaved')
        })

        it('emits toastSaveSuccessful on create', async () => {
            const { save, emitted } = withSetup({ tabElement: makeTabElement() })
            await save(makeSaveOpts())

            const toast = emitted.find(e => e.event === 'showToastMessage')
            expect(toast.args[0].isSuccess).toBe(true)
            expect(toast.args[0].toastText).toBe('toastSaveSuccessful')
        })

        it('passes toTabPayload result to updateStoredLocalStorageTabNavList', async () => {
            const { save, emitted } = withSetup({ tabElement: makeTabElement() })
            const opts = makeSaveOpts()
            await save(opts)

            const update = emitted.find(e => e.event === 'updateStoredLocalStorageTabNavList')
            expect(update.args[0]).toEqual({ processId: 'new-id', processName: 'My Diagram', processKey: 'my-key', type: 'bpmn-c7' })
        })

        it('calls createFn not updateFn', async () => {
            const { save } = withSetup({ tabElement: makeTabElement() })
            const opts = makeSaveOpts()
            await save(opts)

            expect(opts.createFn).toHaveBeenCalledOnce()
            expect(opts.updateFn).not.toHaveBeenCalled()
        })

        it('calls optional afterSave callback', async () => {
            const afterSave = vi.fn()
            const { save } = withSetup({ tabElement: makeTabElement() })
            await save(makeSaveOpts({ afterSave }))

            expect(afterSave).toHaveBeenCalledOnce()
            expect(afterSave).toHaveBeenCalledWith(expect.objectContaining({ id: 'new-id' }))
        })

        it('calls createSessionHook when sessionResponse is NO_SESSION', async () => {
            const createSessionHook = vi.fn()
            const { save } = withSetup({ tabElement: makeTabElement(), createSessionHook })
            await save(makeSaveOpts({ sessionResponse: { message: 'NO_SESSION' } }))

            expect(createSessionHook).toHaveBeenCalledOnce()
        })

        it('does not call createSessionHook when sessionResponse is null', async () => {
            const createSessionHook = vi.fn()
            const { save } = withSetup({ tabElement: makeTabElement(), createSessionHook })
            await save(makeSaveOpts({ sessionResponse: null }))

            expect(createSessionHook).not.toHaveBeenCalled()
        })

        it('returns false and emits error toast when createFn throws', async () => {
            const { save, emitted } = withSetup({ tabElement: makeTabElement() })
            const opts = makeSaveOpts({ createFn: vi.fn().mockRejectedValue(new Error('network')) })
            const result = await save(opts)

            expect(result).toBe(false)
            const toast = emitted.find(e => e.event === 'showToastMessage')
            expect(toast.args[0].isSuccess).toBe(false)
            expect(toast.args[0].toastText).toBe('toastSomethingWentWrong')
        })
    })

    describe('update path (isSaved = true)', () => {
        it('calls updateFn and emits update success events', async () => {
            const { save, emitted } = withSetup({ tabElement: makeTabElement({ isSaved: true }) })
            const result = await save(makeSaveOpts({ storedKey: 'my-key' }))

            expect(result).toBe(true)
            const events = emitted.map(e => e.event)
            expect(events).toContain('updateStoredLocalStorageTabNavList')
            expect(events).toContain('showToastMessage')
            expect(events).toContain('toggleEnableSave')
            expect(events).toContain('toggleVersionNotSaved')
            // toggleIsSaved should NOT be emitted on update
            expect(events).not.toContain('toggleIsSaved')
        })

        it('emits toastUpdateSuccessful on update', async () => {
            const { save, emitted } = withSetup({ tabElement: makeTabElement({ isSaved: true }) })
            await save(makeSaveOpts({ storedKey: 'my-key' }))

            const toast = emitted.find(e => e.event === 'showToastMessage')
            expect(toast.args[0].toastText).toBe('toastUpdateSuccessful')
        })

        it('calls updateFn not createFn', async () => {
            const { save } = withSetup({ tabElement: makeTabElement({ isSaved: true }) })
            const opts = makeSaveOpts({ storedKey: 'my-key' })
            await save(opts)

            expect(opts.updateFn).toHaveBeenCalledOnce()
            expect(opts.createFn).not.toHaveBeenCalled()
        })

        it('returns false and emits error toast when updateFn throws', async () => {
            const { save, emitted } = withSetup({ tabElement: makeTabElement({ isSaved: true }) })
            const opts = makeSaveOpts({ storedKey: 'my-key', updateFn: vi.fn().mockRejectedValue(new Error('fail')) })
            const result = await save(opts)

            expect(result).toBe(false)
            const toast = emitted.find(e => e.event === 'showToastMessage')
            expect(toast.args[0].isSuccess).toBe(false)
        })
    })

    describe('replaceXml path', () => {
        it('takes update path when replaceXml is true even if isSaved is false', async () => {
            const { save } = withSetup({ tabElement: makeTabElement({ isSaved: false, replaceXml: true }) })
            const opts = makeSaveOpts()
            await save(opts)

            expect(opts.updateFn).toHaveBeenCalledOnce()
            expect(opts.createFn).not.toHaveBeenCalled()
        })
    })

    describe('duplicate key validation', () => {
        it('returns false and emits duplicate key toast when the folder has the key already', async () => {
            const storeStateSlice = [{ processkey: 'existing-key', folderId: 'sales' }]
            const { save, emitted } = withSetup({ tabElement: makeTabElement({ folderId: 'sales' }) })
            const result = await save(makeSaveOpts({ newKey: 'existing-key', storedKey: '', storeStateSlice, itemKeyField: 'processkey' }))

            expect(result).toBe(false)
            const toast = emitted.find(e => e.event === 'showToastMessage')
            expect(toast.args[0].toastText).toBe('toastSaveErrorDuplicateKey')
        })

        // A key is unique within a folder only (CIB7-2277)
        it('saves a key that only another folder has', async () => {
            const storeStateSlice = [{ processkey: 'existing-key', folderId: 'archive' }]
            const { save } = withSetup({ tabElement: makeTabElement({ folderId: 'sales' }) })
            const result = await save(makeSaveOpts({ newKey: 'existing-key', storedKey: '', storeStateSlice, itemKeyField: 'processkey' }))

            expect(result).toBe(true)
            expect(keyExistsRemote).toHaveBeenCalledWith('existing-key', 'process', 'sales')
        })

        it('allows save when key matches the currently stored key (update same key)', async () => {
            const storeStateSlice = [{ processkey: 'same-key' }]
            const { save } = withSetup({ tabElement: makeTabElement({ isSaved: true }) })
            const result = await save(makeSaveOpts({ newKey: 'same-key', storedKey: 'same-key', storeStateSlice, itemKeyField: 'processkey' }))

            expect(result).toBe(true)
        })

        /** A tab from before folders were tracked knows no folder, so only the backend sees the clash. */
        it('says the key is taken when the backend refuses it', async () => {
            const refusal = Object.assign(new Error('refused'), { response: { data: { type: 'ExistingProcessKeyException', params: ['taken'] } } })
            const newTab = withSetup({ tabElement: makeTabElement() })
            const created = await newTab.save(makeSaveOpts({ newKey: 'taken', createFn: vi.fn().mockRejectedValue(refusal) }))

            const formRefusal = Object.assign(new Error('refused'), { response: { data: { type: 'ExistingFormIdException' } } })
            const savedTab = withSetup({ tabElement: makeTabElement({ isSaved: true }) })
            const updated = await savedTab.save(makeSaveOpts({ newKey: 'taken', storedKey: 'old', updateFn: vi.fn().mockRejectedValue(formRefusal) }))

            expect(created).toBe(false)
            expect(updated).toBe(false)
            const toastOf = setup => setup.emitted.find(e => e.event === 'showToastMessage').args[0].toastText
            expect(toastOf(newTab)).toBe('toastSaveErrorDuplicateKey')
            expect(toastOf(savedTab)).toBe('toastSaveErrorDuplicateKey')
        })

        it('emits duplicate toast when the key exists on the backend but not in the loaded list', async () => {
            keyExistsRemote.mockResolvedValueOnce(true)
            const { save, emitted } = withSetup({ tabElement: makeTabElement({ folderId: 'sales' }) })
            const result = await save(makeSaveOpts({ newKey: 'remote-dup', storedKey: '', storeStateSlice: [], itemKeyField: 'processkey' }))

            expect(keyExistsRemote).toHaveBeenCalledWith('remote-dup', 'process', 'sales')
            expect(result).toBe(false)
            expect(emitted.find(e => e.event === 'showToastMessage').args[0].toastText).toBe('toastSaveErrorDuplicateKey')
        })
    })

    describe('functionToExecute', () => {
        it('is called with xml after successful create', async () => {
            const functionToExecute = vi.fn()
            const { save } = withSetup({ tabElement: makeTabElement() })
            await save(makeSaveOpts({ functionToExecute }))

            expect(functionToExecute).toHaveBeenCalledWith('<xml/>')
        })

        it('is not called when save fails', async () => {
            const functionToExecute = vi.fn()
            const { save } = withSetup({ tabElement: makeTabElement() })
            await save(makeSaveOpts({
                functionToExecute,
                createFn: vi.fn().mockRejectedValue(new Error('fail')),
            }))

            expect(functionToExecute).not.toHaveBeenCalled()
        })
    })

    describe('a save the backend refuses', () => {
        const refusal = data => Object.assign(new Error('Request failed with status code 400'), { response: { status: 400, data } })

        it('says why when the backend names the refusal, as a value that is too long', async () => {
            const { save, emitted } = withSetup({ tabElement: makeTabElement() })
            const createFn = vi.fn().mockRejectedValue(refusal({ type: 'ValueTooLongException', params: ['name', 255] }))
            vi.spyOn(console, 'error').mockImplementation(() => {})

            expect(await save(makeSaveOpts({ createFn }))).toBe(false)

            expect(emitted.find(e => e.event === 'showToastMessage').args[0]).toEqual({
                isSuccess: false,
                toastText: 'toastSaveError',
                bodyTextAlt: 'toastSaveError.body: folders.valueTooLong {"limit":255}',
            })
        })

        it('stays a generic error for a refusal it cannot name', async () => {
            const { save, emitted } = withSetup({ tabElement: makeTabElement() })
            const createFn = vi.fn().mockRejectedValue(refusal({ type: 'SystemException', params: ['boom'] }))
            vi.spyOn(console, 'error').mockImplementation(() => {})

            await save(makeSaveOpts({ createFn }))

            expect(emitted.find(e => e.event === 'showToastMessage').args[0]).toEqual({ isSuccess: false, toastText: 'toastSomethingWentWrong' })
        })
    })

    describe('falsy response and session-hook failure (regression)', () => {
        it('returns false and warns when createFn resolves falsy', async () => {
            const { save, emitted } = withSetup({ tabElement: makeTabElement() })
            const result = await save(makeSaveOpts({ createFn: vi.fn().mockResolvedValue(null) }))

            expect(result).toBe(false)
            const toast = emitted.find(e => e.event === 'showToastMessage')
            expect(toast.args[0].isSuccess).toBe(false)
            expect(toast.args[0].toastText).toBe('toastSomethingWentWrong')
        })

        it('returns false when updateFn resolves falsy', async () => {
            const { save, emitted } = withSetup({ tabElement: makeTabElement({ isSaved: true }) })
            const result = await save(makeSaveOpts({ updateFn: vi.fn().mockResolvedValue(undefined) }))

            expect(result).toBe(false)
            expect(emitted.find(e => e.event === 'showToastMessage').args[0].toastText).toBe('toastSomethingWentWrong')
        })

        it('still succeeds but warns when the session hook fails', async () => {
            const createSessionHook = vi.fn().mockRejectedValue(new Error('session POST failed'))
            const { save, emitted } = withSetup({ tabElement: makeTabElement(), createSessionHook })
            const result = await save(makeSaveOpts({ sessionResponse: { message: 'NO_SESSION' } }))

            expect(result).toBe(true) // the diagram save itself succeeded
            expect(createSessionHook).toHaveBeenCalledOnce()
            const toasts = emitted.filter(e => e.event === 'showToastMessage').map(t => t.args[0].toastText)
            expect(toasts).toContain('toastSaveSuccessful')
            expect(toasts).toContain('toastSessionLockFailed')
        })

        it('does not warn when the session hook succeeds', async () => {
            const createSessionHook = vi.fn().mockResolvedValue({ sessionId: 's1' })
            const { save, emitted } = withSetup({ tabElement: makeTabElement(), createSessionHook })
            const result = await save(makeSaveOpts({ sessionResponse: { message: 'NO_SESSION' } }))

            expect(result).toBe(true)
            const toasts = emitted.filter(e => e.event === 'showToastMessage').map(t => t.args[0].toastText)
            expect(toasts).not.toContain('toastSessionLockFailed')
        })
    })

    /**
     * An autosave the user did not ask for reports through the status the indicator reads,
     * not through toasts. A silent failure is not acceptable either: the indicator would
     * keep showing the last successful time and the work would look saved.
     */
    describe('autosave', () => {
        const savedTab = () => makeTabElement({ isSaved: true })

        it('reports a failed autosave through the hook and raises no toast', async () => {
            const autosaveHook = vi.fn()
            const { save, emitted } = withSetup({ tabElement: savedTab(), autosaveHook })
            const result = await save(makeSaveOpts({
                updateFn: vi.fn().mockRejectedValue(new Error('boom')),
                isAutosave: true,
            }))

            expect(result).toBe(false)
            expect(autosaveHook).toHaveBeenCalledWith(expect.anything(), { state: 'failed' })
            expect(emitted.filter(e => e.event === 'showToastMessage')).toHaveLength(0)
        })

        it('reports a failure when the update yields no response', async () => {
            const autosaveHook = vi.fn()
            const { save, emitted } = withSetup({ tabElement: savedTab(), autosaveHook })
            const result = await save(makeSaveOpts({
                updateFn: vi.fn().mockResolvedValue(null),
                isAutosave: true,
            }))

            expect(result).toBe(false)
            expect(autosaveHook).toHaveBeenCalledWith(expect.anything(), { state: 'failed' })
            expect(emitted.filter(e => e.event === 'showToastMessage')).toHaveLength(0)
        })

        it('still toasts a failed manual save', async () => {
            const autosaveHook = vi.fn()
            const { save, emitted } = withSetup({ tabElement: savedTab(), autosaveHook })
            const result = await save(makeSaveOpts({ updateFn: vi.fn().mockRejectedValue(new Error('boom')) }))

            expect(result).toBe(false)
            const toasts = emitted.filter(e => e.event === 'showToastMessage').map(t => t.args[0].toastText)
            expect(toasts).toContain('toastSomethingWentWrong')
            expect(autosaveHook).not.toHaveBeenCalledWith(expect.anything(), { state: 'failed' })
        })

        it('keeps a failing session lock quiet during autosave', async () => {
            const createSessionHook = vi.fn().mockRejectedValue(new Error('nope'))
            const autosaveHook = vi.fn()
            const { save, emitted } = withSetup({ tabElement: savedTab(), createSessionHook, autosaveHook })
            const result = await save(makeSaveOpts({
                sessionResponse: { message: 'NO_SESSION' },
                isAutosave: true,
            }))

            expect(result).toBe(true)
            expect(createSessionHook).toHaveBeenCalledOnce()
            const toasts = emitted.filter(e => e.event === 'showToastMessage').map(t => t.args[0].toastText)
            expect(toasts).not.toContain('toastSessionLockFailed')
            expect(autosaveHook).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ state: 'saved' }))
        })

        it('reports the saved state and no success toast on a successful autosave', async () => {
            const autosaveHook = vi.fn()
            const { save, emitted } = withSetup({ tabElement: savedTab(), autosaveHook })
            const result = await save(makeSaveOpts({ isAutosave: true }))

            expect(result).toBe(true)
            const toasts = emitted.filter(e => e.event === 'showToastMessage').map(t => t.args[0].toastText)
            expect(toasts).not.toContain('toastUpdateSuccessful')
            expect(autosaveHook).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ state: 'saved' }))
        })
    })

    // An edit made while the request ran is not in what was stored
    describe('an edit made during the save', () => {
        const cleared = emitted => emitted.some(e => e.event === 'toggleEnableSave' && e.args[0] === false)
        const versionCleared = emitted => emitted.some(e => e.event === 'toggleVersionNotSaved' && e.args[0] === false)
        const storedXml = emitted => emitted.find(e => e.event === 'updateStoredLocalStorageTabNavList').args[2]

        it.each([
            ['an update', { isSaved: true }, { storedKey: 'my-key' }],
            ['a first save', {}, {}],
        ])('keeps the tab unsaved after %s and leaves the editor content alone', async (_, tab, opts) => {
            const functionToExecute = vi.fn()
            const { save, emitted } = withSetup({ tabElement: makeTabElement(tab) })
            const result = await save(makeSaveOpts({ ...opts, functionToExecute, currentContent: async () => '<xml edited/>' }))

            expect(result).toBe(true)
            expect(cleared(emitted)).toBe(false)
            // A version opened meanwhile is not the stored one either
            expect(versionCleared(emitted)).toBe(false)
            expect(storedXml(emitted)).toBeNull()
            // It would judge the outdated templates of content the editor no longer holds
            expect(functionToExecute).not.toHaveBeenCalled()
        })

        it.each([
            ['an update', { isSaved: true }, { storedKey: 'my-key' }],
            ['a first save', {}, {}],
        ])('clears the mark after %s when nothing changed meanwhile', async (_, tab, opts) => {
            const functionToExecute = vi.fn()
            const { save, emitted } = withSetup({ tabElement: makeTabElement(tab) })
            await save(makeSaveOpts({ ...opts, functionToExecute, currentContent: () => '<xml/>' }))

            expect(cleared(emitted)).toBe(true)
            expect(versionCleared(emitted)).toBe(true)
            expect(storedXml(emitted)).toBe('<xml/>')
            expect(functionToExecute).toHaveBeenCalledWith('<xml/>')
        })

        // Nothing is marked as saved that may not be
        it('keeps the tab unsaved when the content cannot be read', async () => {
            const { save, emitted } = withSetup({ tabElement: makeTabElement({ isSaved: true }) })
            await save(makeSaveOpts({ storedKey: 'my-key', currentContent: vi.fn().mockRejectedValue(new Error('broken')) }))

            expect(cleared(emitted)).toBe(false)
            expect(storedXml(emitted)).toBeNull()
        })

        it('reads the content only once the request has answered', async () => {
            let answer
            const currentContent = vi.fn(() => '<xml/>')
            const { save } = withSetup({ tabElement: makeTabElement({ isSaved: true }) })
            const saving = save(makeSaveOpts({ storedKey: 'my-key', currentContent, updateFn: () => new Promise(resolve => { answer = resolve }) }))
            await Promise.resolve()
            expect(currentContent).not.toHaveBeenCalled()

            answer({ id: 'upd-id', name: 'My Diagram', processkey: 'my-key' })
            await saving
            expect(currentContent).toHaveBeenCalledOnce()
        })
    })
})
