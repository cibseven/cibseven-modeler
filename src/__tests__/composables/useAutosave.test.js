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
import useAutosave from '../../composables/useAutosave.js'

describe('useAutosave', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    it('does not schedule when options is null', () => {
        const saveFn = vi.fn()
        const { schedule } = useAutosave(saveFn, null)
        schedule()
        vi.runAllTimers()
        expect(saveFn).not.toHaveBeenCalled()
    })

    it('does not schedule when disabled', () => {
        const saveFn = vi.fn()
        const { schedule } = useAutosave(saveFn, { enabled: false, delayMs: 100 })
        schedule()
        vi.runAllTimers()
        expect(saveFn).not.toHaveBeenCalled()
    })

    it('debounces and calls saveFn after the delay when enabled', () => {
        const saveFn = vi.fn()
        const { schedule } = useAutosave(saveFn, { enabled: true, delayMs: 1000 })
        schedule()
        expect(saveFn).not.toHaveBeenCalled()
        vi.advanceTimersByTime(999)
        expect(saveFn).not.toHaveBeenCalled()
        vi.advanceTimersByTime(1)
        expect(saveFn).toHaveBeenCalledTimes(1)
    })

    it('restarts the debounce on repeated schedule (saves once)', () => {
        const saveFn = vi.fn()
        const { schedule } = useAutosave(saveFn, { enabled: true, delayMs: 1000 })
        schedule()
        vi.advanceTimersByTime(500)
        schedule() // restart
        vi.advanceTimersByTime(500)
        expect(saveFn).not.toHaveBeenCalled()
        vi.advanceTimersByTime(500)
        expect(saveFn).toHaveBeenCalledTimes(1)
    })

    it('cancel prevents a pending save', () => {
        const saveFn = vi.fn()
        const { schedule, cancel } = useAutosave(saveFn, { enabled: true, delayMs: 1000 })
        schedule()
        cancel()
        vi.runAllTimers()
        expect(saveFn).not.toHaveBeenCalled()
    })

    it('falls back to the default delay when delayMs is not provided', () => {
        const saveFn = vi.fn()
        const { schedule } = useAutosave(saveFn, { enabled: true })
        schedule()
        vi.advanceTimersByTime(1999)
        expect(saveFn).not.toHaveBeenCalled()
        vi.advanceTimersByTime(1)
        expect(saveFn).toHaveBeenCalledTimes(1)
    })

    it('settle resolves at once, and drops nothing, when no save is pending or running', async () => {
        const { settle } = useAutosave(vi.fn(), { enabled: true, delayMs: 100 })
        await expect(settle()).resolves.toBe(false)
    })

    it('settle drops a pending save and says so, so it can be scheduled again', async () => {
        const saveFn = vi.fn()
        const { schedule, settle } = useAutosave(saveFn, { enabled: true, delayMs: 100 })
        schedule()
        await expect(settle()).resolves.toBe(true)
        vi.runAllTimers()
        expect(saveFn).not.toHaveBeenCalled()
    })

    it('settle waits for a save that already started', async () => {
        let finish
        const saveFn = vi.fn(() => new Promise(resolve => { finish = resolve }))
        const { schedule, settle } = useAutosave(saveFn, { enabled: true, delayMs: 100 })
        schedule()
        vi.advanceTimersByTime(100)
        let settled = false
        const waiting = settle().then(() => { settled = true })
        await Promise.resolve()
        expect(settled).toBe(false)
        finish()
        await waiting
        expect(settled).toBe(true)
        await expect(settle()).resolves.toBe(false)
    })

    it('settle resolves when the save fails, which is logged', async () => {
        const error = new Error('down')
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
        const { schedule, settle } = useAutosave(vi.fn().mockRejectedValue(error), { enabled: true, delayMs: 100 })
        schedule()
        vi.advanceTimersByTime(100)
        await expect(settle()).resolves.toBe(false)
        expect(consoleError).toHaveBeenCalledWith('Autosave failed', error)
        consoleError.mockRestore()
    })

    it('settle waits for the later of two overlapping saves', async () => {
        const finishers = []
        const saveFn = vi.fn(() => new Promise(resolve => { finishers.push(resolve) }))
        const { schedule, settle } = useAutosave(saveFn, { enabled: true, delayMs: 100 })
        schedule()
        vi.advanceTimersByTime(100)
        schedule()
        vi.advanceTimersByTime(100)
        finishers[0]()
        await Promise.resolve()
        await Promise.resolve()
        let settled = false
        const waiting = settle().then(() => { settled = true })
        await Promise.resolve()
        expect(settled).toBe(false)
        finishers[1]()
        await waiting
        expect(settled).toBe(true)
    })

    // An edit while it waits for one save can start another before the first ends
    it('settle also waits for a save that starts while it waits', async () => {
        const finishers = []
        const saveFn = vi.fn(() => new Promise(resolve => { finishers.push(resolve) }))
        const { schedule, settle } = useAutosave(saveFn, { enabled: true, delayMs: 100 })
        schedule()
        vi.advanceTimersByTime(100)
        let settled = false
        const waiting = settle().then(() => { settled = true })
        schedule()
        vi.advanceTimersByTime(100)
        finishers[0]()
        await vi.advanceTimersByTimeAsync(0)
        expect(saveFn).toHaveBeenCalledTimes(2)
        expect(settled).toBe(false)
        finishers[1]()
        await waiting
        expect(settled).toBe(true)
    })

    // An edit while the save runs schedules another one, which would run during the question
    it('settle drops a save scheduled while it waits, and says so', async () => {
        let finish
        const saveFn = vi.fn(() => new Promise(resolve => { finish = resolve }))
        const { schedule, settle } = useAutosave(saveFn, { enabled: true, delayMs: 100 })
        schedule()
        vi.advanceTimersByTime(100)
        const settled = settle()
        schedule()
        finish()
        await expect(settled).resolves.toBe(true)
        vi.runAllTimers()
        expect(saveFn).toHaveBeenCalledOnce()
    })
})
