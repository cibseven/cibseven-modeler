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
import { describe, it, expect, vi } from 'vitest'
import { BpmnModdle } from 'bpmn-moddle'
import CamundaModdleDescriptors from 'camunda-bpmn-moddle/resources/camunda.json'
import { skipUnchangedUpdates } from '../../utils/unchangedUpdates.js'

const moddle = new BpmnModdle({ camunda: CamundaModdleDescriptors })
const process = attrs => moddle.create('bpmn:Process', { id: 'P', ...attrs })
const stack = () => ({ execute: vi.fn(() => 'done') })
const update = (moddleElement, properties) => ['element.updateModdleProperties', { element: {}, moddleElement, properties }]

describe('skipUnchangedUpdates', () => {
  it('skips clearing a time to live that is not set, as leaving its empty field does', () => {
    const commandStack = stack()
    const { execute } = commandStack
    skipUnchangedUpdates(commandStack)

    expect(commandStack.execute(...update(process(), { 'camunda:historyTimeToLive': undefined }))).toBeUndefined()
    expect(execute).not.toHaveBeenCalled()
  })

  it('clears a time to live that is set', () => {
    const commandStack = stack()
    const { execute } = commandStack
    skipUnchangedUpdates(commandStack)

    const args = update(process({ 'camunda:historyTimeToLive': '180' }), { 'camunda:historyTimeToLive': undefined })
    expect(commandStack.execute(...args)).toBe('done')
    expect(execute).toHaveBeenCalledWith(...args)
  })

  it('sets a value, also when nothing was set before', () => {
    const commandStack = stack()
    const { execute } = commandStack
    skipUnchangedUpdates(commandStack)

    commandStack.execute(...update(process(), { 'camunda:historyTimeToLive': '30' }))
    expect(execute).toHaveBeenCalledTimes(1)
  })

  it('runs the update when only some of its attributes change', () => {
    const commandStack = stack()
    const { execute } = commandStack
    skipUnchangedUpdates(commandStack)

    commandStack.execute(...update(process({ 'camunda:versionTag': '1' }), {
      'camunda:historyTimeToLive': undefined,
      'camunda:versionTag': undefined
    }))
    expect(execute).toHaveBeenCalledTimes(1)
  })

  it('leaves an attribute with a default alone, since clearing it drops the value written out', () => {
    const commandStack = stack()
    const { execute } = commandStack
    skipUnchangedUpdates(commandStack)

    commandStack.execute(...update(process(), { 'camunda:isStartableInTasklist': undefined }))
    expect(execute).toHaveBeenCalledTimes(1)
  })

  it('skips clearing an unset property of a form field, as leaving an empty default value does', () => {
    const commandStack = stack()
    const { execute } = commandStack
    skipUnchangedUpdates(commandStack)

    commandStack.execute('formField.edit', { formField: { id: 'F1', label: 'Name' }, properties: { defaultValue: undefined } })
    expect(execute).not.toHaveBeenCalled()

    commandStack.execute('formField.edit', { formField: { id: 'F1', defaultValue: 'a' }, properties: { defaultValue: undefined } })
    commandStack.execute('formField.edit', { formField: { id: 'F1' }, properties: { defaultValue: '' } })
    commandStack.execute('formField.edit', { formField: { id: 'F1' }, properties: { defaultValue: undefined, label: 'New' } })
    expect(execute).toHaveBeenCalledTimes(3)
  })

  it('passes on other commands and updates it cannot read', () => {
    const commandStack = stack()
    const { execute } = commandStack
    skipUnchangedUpdates(commandStack)

    commandStack.execute('element.updateProperties', { element: {}, properties: { name: undefined } })
    commandStack.execute('element.updateModdleProperties', { properties: { name: undefined } })
    commandStack.execute('element.updateModdleProperties', { moddleElement: process() })
    commandStack.execute(...update(process(), {}))
    commandStack.execute('formField.edit', { properties: { label: undefined } })
    commandStack.execute('constructor', { properties: { label: undefined } })
    commandStack.execute('shape.create')
    expect(execute).toHaveBeenCalledTimes(7)
  })

  it('wraps a stack once and ignores what is not one', () => {
    const commandStack = stack()
    const { execute } = commandStack
    skipUnchangedUpdates(commandStack)
    const wrapped = commandStack.execute
    skipUnchangedUpdates(commandStack)

    expect(commandStack.execute).toBe(wrapped)
    commandStack.execute('shape.create')
    expect(execute).toHaveBeenCalledTimes(1)
    expect(() => skipUnchangedUpdates(undefined)).not.toThrow()
    expect(() => skipUnchangedUpdates({})).not.toThrow()
  })
})
