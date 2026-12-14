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
import { mount } from '@vue/test-utils'
import { useDiscardConfirm } from '../../composables/useDiscardConfirm.js'

function mountConfirm() {
    let api
    const wrapper = mount({ setup() { api = useDiscardConfirm(); return {} }, template: '<div />' })
    return { wrapper, api }
}

describe('useDiscardConfirm', () => {
    it('opens the dialog and resolves true when the user agrees', async () => {
        const { wrapper, api } = mountConfirm()
        const answer = api.confirmDiscardChanges()
        expect(api.showDiscardModal.value).toBe(true)
        api.acceptDiscard()
        await expect(answer).resolves.toBe(true)
        wrapper.unmount()
    })

    it('resolves false when the user cancels', async () => {
        const { wrapper, api } = mountConfirm()
        const answer = api.confirmDiscardChanges()
        api.cancelDiscard()
        await expect(answer).resolves.toBe(false)
        wrapper.unmount()
    })

    it('settles an earlier request as cancelled when a new one comes in', async () => {
        const { wrapper, api } = mountConfirm()
        const first = api.confirmDiscardChanges()
        const second = api.confirmDiscardChanges()
        await expect(first).resolves.toBe(false)
        api.acceptDiscard()
        await expect(second).resolves.toBe(true)
        wrapper.unmount()
    })

    it('settles an open request as cancelled on unmount', async () => {
        const { wrapper, api } = mountConfirm()
        const answer = api.confirmDiscardChanges()
        wrapper.unmount()
        await expect(answer).resolves.toBe(false)
    })

    it('ignores a settle without an open request', () => {
        const { wrapper, api } = mountConfirm()
        expect(() => { api.acceptDiscard(); api.cancelDiscard() }).not.toThrow()
        wrapper.unmount()
    })
})
