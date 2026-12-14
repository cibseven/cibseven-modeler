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

import { ref, onBeforeUnmount } from 'vue'

/**
 * Asks before something replaces the unsaved changes of a tab. `confirmDiscardChanges` opens
 * the dialog and resolves to whether the user agreed; the dialog settles it with `acceptDiscard`
 * or `cancelDiscard`.
 *
 * @returns {{ showDiscardModal: import('vue').Ref<boolean>, confirmDiscardChanges: () => Promise<boolean>,
 *   acceptDiscard: () => void, cancelDiscard: () => void }}
 */
export function useDiscardConfirm() {
  const showDiscardModal = ref(false)
  let resolveDiscard = null

  const settleDiscard = discard => {
    resolveDiscard?.(discard)
    resolveDiscard = null
  }

  const confirmDiscardChanges = () => {
    // A second request while the dialog is open replaces the first one
    settleDiscard(false)
    showDiscardModal.value = true
    return new Promise(resolve => { resolveDiscard = resolve })
  }

  const acceptDiscard = () => settleDiscard(true)
  const cancelDiscard = () => settleDiscard(false)

  onBeforeUnmount(() => settleDiscard(false))

  return { showDiscardModal, confirmDiscardChanges, acceptDiscard, cancelDiscard }
}
