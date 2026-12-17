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

// What an update command changes, and how the current value of each attribute is read
const UPDATES = new Map([
  // bpmn-js properties panel
  ['element.updateModdleProperties', ({ moddleElement, properties }) =>
    typeof moddleElement?.get === 'function' && { properties, current: key => moddleElement.get(key) }],
  // form-js properties panel
  ['formField.edit', ({ formField, properties }) =>
    !!formField && { properties, current: key => formField[key] }]
])

// Clears only attributes that are not set
const clearsNothing = (command, context) => {
  const update = UPDATES.get(command)?.(context ?? {})
  if (!update?.properties) return false
  const keys = Object.keys(update.properties)
  return keys.length > 0 && keys.every(key => update.properties[key] === undefined && update.current(key) === undefined)
}

/**
 * The properties panels commit a text field each time it loses focus. Some fields, such as "Time to
 * live" of a process or "Default value" of a form field, show an unset attribute as '' and then
 * clear it when left empty, which changes nothing but still marks the diagram as unsaved. The
 * command stack skips such a command.
 */
export const skipUnchangedUpdates = commandStack => {
  if (typeof commandStack?.execute !== 'function' || commandStack.__skipUnchangedUpdates) return
  const execute = commandStack.execute.bind(commandStack)
  commandStack.execute = (command, context, ...rest) =>
    clearsNothing(command, context) ? undefined : execute(command, context, ...rest)
  commandStack.__skipUnchangedUpdates = true
}
