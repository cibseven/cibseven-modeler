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
<template>
	<div class="container modeler d-flex position-relative" :class="{ 'read-only': props.readOnly }" ref="formContainer">
		<div class="d-flex flex-column align-items-between h-100">
			<div class="d-flex flex-grow-1 overflow-hidden" style="min-height: 0;">
				<div v-show="!props.isModelerVisible" class="canvas" ref="canvas" :style="styleCanvas" tabindex="0">
				</div>
				<div v-show="props.isModelerVisible" class="flex-grow-1 h-100">
					<slot />
				</div>
			</div>
			<PropertiesPanel :parent="formContainer" :parentWidth="parentWidth" v-show="isVisiblePropertyPanel"
				@changeWidth="changeWidth" minWidth="300" ref="resizableDiv"
				:tabElement="props.tabElement" :isActiveTab="props.isActiveTab" :activePropertiesTab="props.activePropertiesTab"
				:chat-token="props.chatToken" :chat-user="props.chatUser" :chat-context="props.chatContext" :chat-transport="props.chatTransport"
				:chat-unread="props.chatUnread" :chat-on-tab-change="props.chatOnTabChange" :chat-on-message="props.chatOnMessage" />
			<MenuActionButtons :width="canvasWidth + 24">
				<template #leftButtons>
					<slot name="menu" />
				</template>
				<template #rightButtons>
					<div class="d-flex align-items-center">
						<!-- The autosave time sits with the snapshot it relates to -->
						<component v-if="AutosaveIndicatorComponent" :is="AutosaveIndicatorComponent" :tab-element="props.tabElement" />
						<component v-if="VersionButtonComponent && formHistoryListComp?.length > 0"
							:is="VersionButtonComponent" :history-list="formHistoryListComp"
							:active-version="activeVersion" content-field="formSchema" />
						<component v-if="CompareButtonComponent && formHistoryListComp?.length > 1"
							:is="CompareButtonComponent" :history-list="formHistoryListComp" type="form" />
					</div>
				</template>
			</MenuActionButtons>
		</div>
		<!-- Extension point for plugins. Not on a read-only tab: the tools change the form.
		     Available props for plugin components:
		       apply-schema       — (schema) => void        Imports a schema object into the editor and enables Save.
		       get-current-schema — () => String|null       The editor's current schema as JSON; its `id` is the form id.
		       tab-element        — Object                  Current tab descriptor: { id, key, name, type, version, isSaved, ... } -->
		<component
			v-if="formTool && props.isActiveTab && !props.readOnly"
			:is="formTool"
			:apply-schema="applySchema"
			:get-current-schema="getCurrentSchemaJson"
			:tab-element="props.tabElement"
		/>
	</div>
</template>
<script setup>
import '@bpmn-io/form-js/dist/assets/form-js-base.css'
import '@bpmn-io/form-js/dist/assets/form-js-editor-base.css'
import '@bpmn-io/form-js/dist/assets/form-js-editor.css'
import '@bpmn-io/form-js/dist/assets/properties-panel.css'
import '@bpmn-io/form-js/dist/assets/form-js.css'

import MenuActionButtons from '../layout/MenuActionButtons.vue'
import PropertiesPanel from '../layout/PropertiesPanel.vue'
import usePropertiesPanel from '../../composables/usePropertiesPanel'
import useForm from '../../composables/useForm'
import { useVersionLoadGuard } from '../../composables/useVersionLoadGuard.js'

import { ref, onMounted, onBeforeUnmount, computed, onUpdated, watch, nextTick, inject, provide } from 'vue'
import { getPlugin } from '../../plugins/pluginsConfig'
import { guardFieldEditing } from '../../utils/readOnly.js'

const formTool = getPlugin('form-tools')
const AutosaveIndicatorComponent = inject('autosaveIndicatorComponent', null)
const VersionButtonComponent = inject('versionButtonComponent', null)
const CompareButtonComponent = inject('compareButtonComponent', null)

const resizableDiv = ref(null)
const formContainer = ref(null)
const canvas = ref(null)
const propertyPanel = computed(() => resizableDiv.value?.propertiesPanelEl ?? null)

const props = defineProps({
    json: String,
    isModelerVisible: {
        type: Boolean,
        default: false
    },  
    isActiveTab: Boolean,
    tabElementIndex : Number,
	tabElement: {
		type: Object,
		required: true
	},
	activePropertiesTab: {
		type: String, default: 'properties'
	},
	chatToken: { type: String, default: '' },
	chatUser: { type: Object, default: null },
	chatContext: { type: String, default: 'modeler' },
	chatTransport: { type: String, default: 'longpolling' },
	chatUnread: { type: Number, default: 0 },
	chatOnTabChange: { type: Function, default: null },
	chatOnMessage: { type: Function, default: null },
	// A viewer of the project sees the form and changes nothing
	readOnly: { type: Boolean, default: false },
})


const emit = defineEmits([
	'resizeTabNav',
    'updateEditorXML',
	'updateDownloadLink',
    'isValidated',
	'showToastMessage',
	'toggleEnableSave',
	'toggleIsSaved',
	// Emitted by the shared save; forms have no id that follows a name, so nothing listens
	'set-first-save-running',
	'toggleVersionNotSaved',
	'updateIsButtonDisabled',
	'updateStoredLocalStorageTabNavList',
])
const { initializeFormEditor, save, importJson, propertiesPanelComponent, saveXmlAfterUpdate, restartFormJs, destroyFormJs, getFormId, formEditor,
	formHistoryListComp, activeVersion, changeActiveVersion, isStoredVersion, scheduleAutosave, settleAutosave } = useForm(props, emit, canvas, propertyPanel)

// Restoring loads the snapshot into the editor and becomes the newest version once it is
// saved, so saving waits for an edit, as it does after loading a diagram version.
// The newest snapshot is what is already stored, so opening it changes nothing. The history is
// asked before the import, so no edit can land between the import and resetting canSave.
const mayOpenVersion = useVersionLoadGuard({ settle: settleAutosave, schedule: scheduleAutosave }, () => props.tabElement.canSave)
provide('loadVersionHook', async (schema, version) => {
	const stillCurrent = await mayOpenVersion()
	if (!stillCurrent) return
	const stored = await isStoredVersion(version)
	if (!stillCurrent()) return
	await importJson(schema)
	emit('toggleVersionNotSaved', !stored, props.tabElementIndex)
	emit('toggleEnableSave', false, props.tabElementIndex)
	changeActiveVersion(version)
})
const { updateParentHeight, updateParentWidth,  parentWidth, changeWidth, canvasWidth, isVisiblePropertyPanel, togglePropertiesPanel } = usePropertiesPanel(props, emit, formContainer, resizableDiv, propertiesPanelComponent, propertyPanel)

let stopFieldGuard = null

onMounted(async() => {
	stopFieldGuard = guardFieldEditing(formContainer.value, () => props.readOnly)
    initializeFormEditor(props.tabElement.id)
	window.addEventListener('resize', updateParentWidth, true)
	window.addEventListener('resize', updateParentHeight, true)
	await nextTick()
	emit('resizeTabNav', canvasWidth.value)
})

onBeforeUnmount(() => {
	stopFieldGuard?.()
	window.removeEventListener('resize', updateParentWidth, true)
	window.removeEventListener('resize', updateParentHeight, true)
})

onUpdated(() => {
	updateParentWidth()
	updateParentHeight()
})

watch(() => props.isActiveTab, async newValue => { // when the editor gets hidden to update the xml
	await restartFormJs(newValue)
})

const styleCanvas = computed(() => {
	return { width: `${canvasWidth.value}px !important` }
})

const _saveDiagram = async () => {
    save()
}

const _saveXmlAfterUpdate = (isBpmn, updatedJson, _tabElementIndex) => {
	saveXmlAfterUpdate(updatedJson)
}

const _validate = async json => {
	importJson(json)
}

/**
 * Applies a schema object to the form editor.
 * Can be used by plugins via the tools slot.
 */
const applySchema = async (schema) => {
	await importJson(JSON.stringify(schema, null, 2))
	emit('toggleEnableSave', true, props.tabElementIndex)
	scheduleAutosave()
}

/**
 * Returns the current form schema as a JSON string.
 */
const getCurrentSchemaJson = () => {
	try {
		if (!formEditor.value) return null
		const schema = formEditor.value.getSchema()
		return schema ? JSON.stringify(schema, null, 2) : null
	} catch {
		return null
	}
}

const _getCommandStack = () => formEditor.value?.get('commandStack')

const _undo = () => _getCommandStack()?.undo()

const _redo = () => _getCommandStack()?.redo()

defineExpose({
    _validate,
	_saveXmlAfterUpdate,
	_saveDiagram,
    togglePropertiesPanel,
	destroyFormJs,
	getFormId,
	importJson,
	_undo,
	_redo,
})

</script>
<style scoped>
.canvas {
	flex: 1;
	height: 100%;
}

/* form-js sizes its properties panel to a fixed 300px (plus its own 1px border),
   which is wider than the host area — the panel width minus the 24px collapse
   strip and the border — and left the panel with a horizontal scrollbar. Let it
   fill whatever width it is given instead. */
:deep(.fjs-properties-container) {
	box-sizing: border-box;
	width: 100%;
}

:deep(.fjs-powered-by) {
	padding-right: 12px;
}
</style>
