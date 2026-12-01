<!--
  Copyright CIB software GmbH and/or licensed to CIB software GmbH
  under one or more contributor license agreements. See the NOTICE file
  distributed with this work for additional information regarding copyright
  ownership. CIB software licenses this file to you under the Apache License,
  Version 2.0; you may not use this file except in compliance with the License.
  You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
-->
<!-- The data types (item definitions) of a DMN file. Each change is one command on the DRD, so it is
     saved like any other change and can be undone there. -->
<template>
  <BModal ref="bModal" :title="$t('dataTypes.title')" size="xl">
    <p class="small text-muted">{{ $t('dataTypes.intro') }}</p>
    <p v-if="!items.length" class="data-types-empty">{{ $t('dataTypes.empty') }}</p>
    <table v-else class="table table-sm align-middle data-types">
      <thead>
        <tr>
          <th scope="col">{{ $t('dataTypes.name') }}</th>
          <th scope="col">{{ $t('dataTypes.baseType') }}</th>
          <th scope="col">{{ $t('dataTypes.collection') }}</th>
          <th scope="col">{{ $t('dataTypes.allowedValues') }}</th>
          <th scope="col">{{ $t('dataTypes.typeConstraint') }}</th>
          <th scope="col">{{ $t('dataTypes.usages') }}</th>
          <th v-if="!readOnly" scope="col"><span class="visually-hidden">{{ $t('dataTypes.actions') }}</span></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="item in items" :key="item.key">
          <td>
            <input v-model="item.form.name" class="form-control form-control-sm" :class="{ 'is-invalid': item.problem }"
              :aria-label="$t('dataTypes.name')" :disabled="readOnly" @change="apply(item)">
            <div v-if="item.problem" class="invalid-feedback">{{ $t(item.problem) }}</div>
          </td>
          <td>
            <!-- the value set here, not by v-model: it listens to the same change event, which may come later -->
            <select :value="item.form.typeRef" class="form-select form-select-sm" :aria-label="$t('dataTypes.baseType')"
              :disabled="readOnly" @change="item.form.typeRef = $event.target.value; apply(item)">
              <option v-for="type in baseTypesFor(item)" :key="type" :value="type">{{ type || $t('dataTypes.noBaseType') }}</option>
            </select>
          </td>
          <td class="text-center">
            <input :checked="item.form.isCollection" type="checkbox" class="form-check-input" :aria-label="$t('dataTypes.collection')"
              :disabled="readOnly" @change="item.form.isCollection = $event.target.checked; apply(item)">
          </td>
          <td>
            <input v-model="item.form.allowedValues" class="form-control form-control-sm font-monospace" placeholder='"a","b"'
              :aria-label="$t('dataTypes.allowedValues')" :disabled="readOnly" @change="apply(item)">
          </td>
          <td>
            <input v-model="item.form.typeConstraint" class="form-control form-control-sm font-monospace" placeholder="[0..120]"
              :aria-label="$t('dataTypes.typeConstraint')" :title="$t('dataTypes.typeConstraintHint')" :disabled="readOnly" @change="apply(item)">
          </td>
          <td class="data-types-usages">{{ item.usages }}</td>
          <td v-if="!readOnly">
            <button type="button" class="btn btn-sm" :title="$t('dataTypes.delete')" :aria-label="$t('dataTypes.delete')" @click="remove(item)">
              <span class="mdi mdi-18px mdi-delete-outline" aria-hidden="true"></span>
            </button>
          </td>
        </tr>
      </tbody>
    </table>
    <template #modal-footer>
      <button v-if="!readOnly" type="button" class="btn btn-secondary data-types-add" @click="add">
        <span class="mdi mdi-plus" aria-hidden="true"></span> {{ $t('dataTypes.add') }}
      </button>
      <button type="button" class="btn btn-primary" @click="close">{{ $t('dataTypes.close') }}</button>
    </template>
  </BModal>
</template>

<script setup>
import { ref } from 'vue'
import { BModal } from '@cib/common-frontend'
import DataTypes from 'dmn-js-shared/lib/features/data-types/DataTypes'
import {
  itemDefinitionsOf, formOf, usagesOf, nameProblem, newItemDefinition, CREATE, UPDATE, DELETE
} from '../modeler/data-types/DataTypes.js'

const bModal = ref(null)
// What the table shows: plain values, reactive
const items = ref([])
const readOnly = ref(false)
// What the modal works on: { definitions, commandStack, moddle }. The item definitions stay out of Vue's
// reactivity, kept by the key of their row: a reactive proxy is not the element in the file
let target = null
let elements = new Map()

// The types dmn-js offers, as in its type lists
const BUILT_IN = new DataTypes().getAll()

const refresh = () => {
  const definitions = target.definitions
  elements = new Map()
  items.value = itemDefinitionsOf(definitions).map((element, index) => {
    const key = element.id ?? `${index}:${element.name}`
    elements.set(key, element)
    return { key, form: formOf(element), usages: usagesOf(definitions, element.name).length, problem: null }
  })
}

// The built-in types and the other types of the file; an unknown base type of the file stays choosable
const baseTypesFor = item => {
  const own = itemDefinitionsOf(target?.definitions).map(other => other.name).filter(name => name && name !== elements.get(item.key)?.name)
  const types = ['', ...BUILT_IN, ...own]
  return types.includes(item.form.typeRef) ? types : [...types, item.form.typeRef]
}

const apply = item => {
  const itemDefinition = elements.get(item.key)
  item.problem = nameProblem(item.form.name, target.definitions, itemDefinition)
  if (item.problem) return
  const before = formOf(itemDefinition)
  if (Object.keys(before).every(key => before[key] === item.form[key])) return
  target.commandStack.execute(UPDATE, { definitions: target.definitions, itemDefinition, form: { ...item.form } })
  refresh()
}

const add = () => {
  target.commandStack.execute(CREATE, { definitions: target.definitions, itemDefinition: newItemDefinition(target.moddle, target.definitions) })
  refresh()
}

const remove = item => {
  target.commandStack.execute(DELETE, { definitions: target.definitions, itemDefinition: elements.get(item.key) })
  refresh()
}

/**
 * Shows the data types of a file.
 * @param {{ definitions: object, commandStack: object, moddle: object, readOnly?: boolean }} options
 *   the definitions of the file, and the command stack and moddle of its DRD
 */
const open = options => {
  target = options
  readOnly.value = !!options.readOnly
  refresh()
  bModal.value.show()
}

const close = () => bModal.value.hide()

defineExpose({ open, close })
</script>
