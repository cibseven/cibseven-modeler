/*
 * Copyright CIB software GmbH and/or licensed to CIB software GmbH
 * under one or more contributor license agreements. See the NOTICE file
 * distributed with this work for additional information regarding copyright
 * ownership. CIB software licenses this file to you under the Apache License,
 * Version 2.0; you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// A tab has unsaved changes after an edit (canSave) or after a snapshot was opened and not yet saved (changedVersion)
export const hasUnsavedChanges = tab => !!(tab?.canSave || tab?.changedVersion)

// The history lists the newest snapshot first, which is the content already stored. Snapshots
// from before versions were stored all carry version 0, so a number that more than one snapshot
// carries cannot tell them apart and does not count
export const isLatestVersion = (historyList, version) => version !== undefined && historyList?.[0]?.version === version
  && historyList.filter(item => item.version === version).length === 1

// Whether a snapshot is what is stored. The history is fetched again first, as an import or
// a save elsewhere can have stored a newer one since the tab loaded it
export const isStoredVersion = async (fetchHistory, version) => {
  try {
    return isLatestVersion(await fetchHistory(), version)
  } catch {
    return false
  }
}
