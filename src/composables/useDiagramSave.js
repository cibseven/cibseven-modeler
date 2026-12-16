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
import { inject } from 'vue'
import { useI18n } from 'vue-i18n'
import { checkBeforeAction } from '../utils.js'
import { keyExistsRemote } from '../services/processService.js'
import { folderErrorMessage } from '../utils/folderErrors.js'

/**
 * Shared save/update logic for BPMN, DMN and Form diagram composables.
 *
 * @param {object} props       - Component props (tabElement, tabElementIndex)
 * @param {function} emit      - Component emit function
 * @param {object} sessionHooks - { checkSessionHook, createSessionHook } — injected by the calling composable
 */
export default function useDiagramSave(props, emit, sessionHooks = {}) {
  const { createSessionHook = null } = sessionHooks
  // EE-only: notified after a successful autosave so it can surface a "saved at" indicator. No-op in OSS.
  const autosaveHook = inject('autosaveHook', null)
  const { t } = useI18n()

  /**
   * Create the edit-lock session after a successful save. The diagram is already
   * persisted at this point, so a session-creation failure must NOT fail the save:
   * it is awaited (no unhandled rejection) and surfaced as its own warning toast.
   */
  /**
   * A failed save is reported through the toast the user expects for a manual save, and
   * through the autosave status otherwise: a silent failure would leave the indicator on
   * the last successful time and let the user believe the work is saved.
   */
  const _reportFailure = (isAutosave, error = null) => {
    if (isAutosave) {
      if (autosaveHook) autosaveHook(props.tabElement, { state: 'failed' })
    } else {
      emit('showToastMessage', { isSuccess: false, ..._failureToast(error) })
    }
  }

  // The backend refuses a key the folder has, also one the checks here could not see: a tab
  // that does not know its folder, a save meanwhile, or a database that keeps keys unique across folders.
  // Other refusals it names (a value too long) say why; anything else stays a generic error.
  const _failureToast = error => {
    if (['ExistingProcessKeyException', 'ExistingFormIdException'].includes(error?.response?.data?.type)) {
      return { toastText: 'toastSaveErrorDuplicateKey' }
    }
    const refusal = folderErrorMessage(error)
    if (refusal) return { toastText: 'toastSaveError', bodyTextAlt: `${t('toastSaveError.body')}: ${t(refusal.key, refusal.params)}` }
    return { toastText: 'toastSomethingWentWrong' }
  }

  // An edit made while the request ran is not in what was stored, so the tab stays marked as
  // unsaved. Content that cannot be read counts as edited: nothing is marked saved that may not be
  const _editedSince = async (xml, currentContent) => {
    if (!currentContent) return false
    try {
      return (await currentContent()) !== xml
    } catch {
      return true
    }
  }

  // The tab shows what is stored, unless it changed meanwhile: then its marks stay as the edit set them
  const _markStored = edited => {
    if (edited) return
    emit('toggleEnableSave', false, props.tabElementIndex)
    emit('toggleVersionNotSaved', false, props.tabElementIndex)
  }

  const _createSessionSafely = async (response, blob, sessionResponse, isAutosave = false) => {
    if (createSessionHook && sessionResponse?.message === 'NO_SESSION') {
      try {
        await createSessionHook(response, blob, props.tabElementIndex, props.tabElement)
      } catch (error) {
        console.error('Failed to create edit-lock session after save', error)
        // An autosave the user did not ask for must not raise a toast at them
        if (!isAutosave) emit('showToastMessage', { isSuccess: false, toastText: 'toastSessionLockFailed' })
      }
    }
  }

  /**
   * Persist a diagram (create or update) and emit the common success/error events.
   *
   * @param {object} opts
   * @param {string}   opts.newName            - Display name extracted from the canvas
   * @param {string}   opts.newKey             - Process/form key extracted from the canvas
   * @param {string}   opts.storedKey          - Key currently stored in the tab element
   * @param {string}   opts.xml                - Serialized XML/JSON string (used for editor sync)
   * @param {*}        opts.blob               - Blob or JSON passed to the session hook after save
   * @param {object}   opts.storeStateSlice    - The Vuex module state used for duplicate checking
   *                                             (e.g. store.state.modeler?.processes)
   * @param {string}   opts.itemKeyField       - Field name to check for duplicates (e.g. 'processkey')
   * @param {function} opts.createFn           - () => Promise<response> — creates a new diagram
   * @param {function} opts.updateFn           - () => Promise<response> — updates an existing diagram
   * @param {function} opts.toTabPayload       - (response) => { processId, processName, processKey, type }
   * @param {object}   opts.sessionResponse    - Response from checkSessionHook (may be null)
   * @param {function} [opts.afterSave]        - Optional async (response) => void, called after success
   * @param {function} [opts.functionToExecute]- Optional (xml) => void, called at the end on success
   * @param {function} [opts.currentContent]   - Optional () => string | Promise<string>, the content now in the
   *                                             editor, serialized as `xml`; tells an edit made during the save
   * @returns {Promise<boolean>} true on success, false on validation error or exception
   */
  // The key a first save sends is fixed from the moment the save starts, so an id that follows the
  // name in the properties panel (CIB7-3115) stops before the server stores it; a failed save frees it
  const save = async options => {
    if (props.readOnly || props.tabElement.isSaved) return _save(options)
    emit('set-first-save-running', true, props.tabElementIndex)
    try {
      return await _save(options)
    } finally {
      emit('set-first-save-running', false, props.tabElementIndex)
    }
  }

  const _save = async ({
    _newName,
    newKey,
    storedKey,
    xml,
    blob,
    storeStateSlice,
    itemKeyField,
    createFn,
    updateFn,
    toTabPayload,
    sessionResponse,
    afterSave = null,
    functionToExecute = null,
    isAutosave = false,
    currentContent = null,
  }) => {
    // The backend refuses it too; a model the user may only look at is not even sent
    if (props.readOnly) return false
    const keyToCompare = props.tabElement.isSaved ? storedKey : ''
    // A key is unique within a folder, so only the models in the one this is saved in count
    const folderId = props.tabElement.folderId ?? null
    const inFolder = (storeStateSlice ?? []).filter(item => item.folderId === folderId)
    // Instant check against the loaded list…
    let duplicate = !!checkBeforeAction(newKey, keyToCompare, inFolder, itemKeyField)
    // …then an authoritative backend check, but only when the key is new/changed
    // (covers ids that exist on a not-yet-loaded page; the backend refuses it as the final guard).
    if (!duplicate && newKey && newKey !== keyToCompare) {
      duplicate = await keyExistsRemote(newKey, itemKeyField === 'formId' ? 'form' : 'process', folderId)
    }

    if (duplicate) {
      emit('showToastMessage', { isSuccess: false, toastText: 'toastSaveErrorDuplicateKey', bodyTextAlt: '' })
      return false
    }

    if (props.tabElement.isSaved || props.tabElement.replaceXml) {
      try {
        const response = await updateFn()
        if (!response) {
          _reportFailure(isAutosave)
          return false
        }
        const edited = await _editedSince(xml, currentContent)
        emit('updateStoredLocalStorageTabNavList', toTabPayload(response), props.tabElementIndex, edited ? null : xml)
        if (!isAutosave) emit('showToastMessage', { isSuccess: true, toastText: 'toastUpdateSuccessful', bodyTextAlt: '' })
        _markStored(edited)
        if (afterSave) await afterSave(response)
        await _createSessionSafely(response, blob, sessionResponse, isAutosave)
        // Report autosave status (saved); a manual save clears any stale "skipped" state.
        if (autosaveHook) autosaveHook(props.tabElement, isAutosave ? { state: 'saved', at: Date.now() } : null)
        if (functionToExecute && !edited) functionToExecute(xml)
        return true
      } catch (error) {
        _reportFailure(isAutosave, error)
        console.error(error)
        return false
      }
    } else {
      try {
        const response = await createFn()
        if (!response) {
          emit('showToastMessage', { isSuccess: false, toastText: 'toastSomethingWentWrong' })
          return false
        }
        const edited = await _editedSince(xml, currentContent)
        emit('updateStoredLocalStorageTabNavList', toTabPayload(response), props.tabElementIndex, edited ? null : xml)
        emit('showToastMessage', { isSuccess: true, toastText: 'toastSaveSuccessful' })
        emit('toggleIsSaved', true, props.tabElementIndex)
        _markStored(edited)
        if (afterSave) await afterSave(response)
        await _createSessionSafely(response, blob, sessionResponse)
        if (functionToExecute && !edited) functionToExecute(xml)
        return true
      } catch (error) {
        emit('showToastMessage', { isSuccess: false, ..._failureToast(error) })
        console.error(error)
        return false
      }
    }
  }

  return { save }
}
