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

// Clears only attributes that are not set
const clearsNothing = (command, context) => {
  if (command !== 'element.updateModdleProperties') return false
  const { moddleElement, properties } = context ?? {}
  if (typeof moddleElement?.get !== 'function' || !properties) return false
  const keys = Object.keys(properties)
  return keys.length > 0 && keys.every(key => properties[key] === undefined && moddleElement.get(key) === undefined)
}

/**
 * The properties panel commits a text field each time it loses focus. Some fields, such as "Time to
 * live", show an unset attribute as '' and then clear it when left empty, which changes nothing but
 * still marks the diagram as unsaved. The command stack skips such a command.
 */
export const skipUnchangedUpdates = commandStack => {
  if (typeof commandStack?.execute !== 'function' || commandStack.__skipUnchangedUpdates) return
  const execute = commandStack.execute.bind(commandStack)
  commandStack.execute = (command, context, ...rest) =>
    clearsNothing(command, context) ? undefined : execute(command, context, ...rest)
  commandStack.__skipUnchangedUpdates = true
}
