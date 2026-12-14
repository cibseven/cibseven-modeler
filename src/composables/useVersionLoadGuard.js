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

import { inject, onBeforeUnmount } from 'vue'

/**
 * Decides whether a version from the history may replace what a modeler tab shows, asking
 * first when the tab has edits.
 *
 * A pending autosave is held back while the user decides, so it stores neither the edits they
 * discard nor the opened version, and is scheduled again when they keep them. A held-back
 * autosave counts as an edit, since a finished save clears canSave even when the user edited
 * while it ran. A running save is waited for. When another version is picked meanwhile, the
 * newer pick wins and the older one does nothing. Opening a version over another opened
 * version does not ask, as that one stays in the history.
 *
 * @param {{ settle: () => Promise<boolean>, schedule: () => void }} autosave
 * @param {() => boolean} hasEdits - whether the tab has edits (its canSave)
 * @returns {() => Promise<(() => boolean) | null>} resolves to null when the version may not be
 *   opened, otherwise to a check the caller repeats before it replaces the content: whether this
 *   is still the newest pick of a mounted tab
 */
export function useVersionLoadGuard(autosave, hasEdits) {
  const confirmDiscardChanges = inject('confirmDiscardChanges', null)
  const cancelDiscardChanges = inject('cancelDiscardChanges', null)
  let latest = 0
  let heldBack = false
  let asking = null
  let unmounted = false

  // A closed tab takes its open question with it
  onBeforeUnmount(() => {
    unmounted = true
    if (asking !== null) cancelDiscardChanges?.()
  })

  const isCurrent = request => request === latest && !unmounted

  const ask = async request => {
    asking = request
    try {
      return await confirmDiscardChanges()
    } finally {
      if (asking === request) asking = null
    }
  }

  return async () => {
    const request = ++latest
    if (await autosave.settle()) heldBack = true
    if (!isCurrent(request)) return null
    if ((heldBack || hasEdits()) && confirmDiscardChanges) {
      const discard = await ask(request)
      if (!isCurrent(request)) return null
      if (!discard) {
        if (heldBack) {
          heldBack = false
          autosave.schedule()
        }
        return null
      }
    }
    heldBack = false
    return () => isCurrent(request)
  }
}
