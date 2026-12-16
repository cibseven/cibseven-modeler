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
	<div class="h-100">
		<DropZone @handleDropFile="importFile">
			<div class="custom-content position-relative w-100 h-100 justify-content-center align-items-center"
				style="display: flex;  background-color: lightgray; font-size: 2em; opacity: 0.3; color: var(--bs-rimary);">
				{{ targetFolderPath ? $t("dropFileToFolder", { folder: targetFolderPath }) : $t("dropFileToLoad") }}
				<div class="position-absolute"
					style="border: 5px dashed var(--bs-primary); content: ''; bottom: 30px; left: 30px; right: 30px; top: 30px;">
				</div>
			</div>
		</DropZone>
		<div class="d-flex flex-column h-100">
	<TabNav ref="modelerTabNav" :activeTab="activeTab" @switchTabFromTabNav="switchTabFromTabNav"
		:editorXML="editorXML" :tabNavWidth="tabNavWidth"
		@selectedTab="selectedTab" :tabNavList="tabNavList" @openDiagramFromNavTab="openDiagramFromNavTabFromChild"
		@saveWithKeyboardFromTab="saveWithKeyboardFromTab" @removeSelectedTab="removeSelectedTab"
		@removeSelectedTabFromModal="removeSelectedTab" @showToastMessage="showToastMessage"
		@resizeTabNav="resizeTabNav" @orderTabNavListHiddenTab="orderTabNavListHiddenTab"
		@closeAllTabs="closeAllTabs">
	</TabNav>

	<div ref="modelerTabPanes" class="tab-content flex-grow-1" style="min-height: 0;" :key="`modelerid1-i`">
		<div class="tab-pane  bg-light fade h-100" role="tabpanel"
			:class="{ 'active show': activeTab === -1 && !hasDirectDiagram }" :aria-labelledby="`dashboard-tab`" tabindex="0">
	<StartPage ref="startPage" v-if="diagrams !== null && !hasDirectDiagram" :diagrams="diagrams" :initialFolderId="folderFromUrl"
		:hasMore="hasMore"
		@openDiagram="openDiagramFromChild" @openSelectedFile="importFile" @showToastMessage="showToastMessage"
		@modelMoved="handleModelMoved"
		@createNewBpmnc7Diagram="createNewBpmnDiagram"
		@createNewDmnDiagram="createNewDmnDiagram" @getStoredDiagrams="getStoredDiagrams"
		@loadMore="loadMore" @search="handleSearch" @navigateFolder="handleNavigateFolder"
		@createNewFormDiagram="createNewFormDiagram"
		@closeRemovedProcessesOpenInTab="closeRemovedProcessesOpenInTab">
	</StartPage>
		</div>
		<div v-for="(tabElement, index) in tabNavList" :key="`process${tabElement.keyOfTabNav}-tp`"
			class="tab-pane fade h-100" :class="{ 'active show': activeTab === index }" :navId="tabElement.keyOfTabNav"
			role="tabpanel" :aria-labelledby="`process${tabElement.keyOfTabNav}-tab`" tabindex="0">
			<BpmnModeler
				v-if="tabNavListXml[index] && waitToLoad && tabNavList[index].type === 'bpmn-c7'"
				:tabElementIndex="index" :ref="el => modeler[index] = el" :tabElement="tabElement" :readOnly="isReadOnlyTab(tabElement)"
				v-show="tabElement.isPropertyPanelVisible" :diagramType="tabNavList[index].type"
				:isActiveTab="index === activeTab" :clipboard="clipboard" :xml="tabNavListXml[index]"
				:isModelerVisible="tabNavList[index].isModelerVisible" :elementTemplateJson="elementTemplateJson"
				:consoleErrors="consoleErrorsList[index]" :activePropertiesTab="props.activePropertiesTab"
				:chat-token="props.chatToken" :chat-user="props.chatUser" :chat-context="props.chatContext" :chat-transport="props.chatTransport"
				:chat-unread="props.chatUnread" :chat-on-tab-change="props.chatOnTabChange" :chat-on-message="props.chatOnMessage"
				@showToastMessage="showToastMessage"
				@updateStoredProcesses="getStoredDiagrams" @showPropertyPanel="showPropertyPanel"
				@toggleEnableSave="toggleEnableSave" @showDiagram="showDiagram" @updateEditorXML="updateEditorXML"
				@updateIsButtonDisabled="updateIsButtonDisabled" @updateDownloadLink="_updateDownloadLink"
				@resizeTabNav="resizeTabNav"
				@updateStoredLocalStorageTabNavList="updateStoredLocalStorageTabNavList" @isValidated="isValidated"
				@updateTabName="updateTabName" @set-id-follows-name="setIdFollowsName" @set-first-save-running="setFirstSaveRunning"
				@setTypeOfDiagramForModeler="setTypeOfDiagramForModeler" @toggleIsSaved="toggleIsSaved"
				@toggleVersionNotSaved="toggleVersionNotSaved" @toggleOutdatedTemplateBtn="toggleOutdatedTemplateBtn"
				@show-console-notification="showConsoleNotification">
				<div v-if="tabElement.isModelerVisible" class="h-100">
					<monaco-editor :isBpmn="tabNavList[index].isBpmn" :xml="editorXML[index]" v-if="editorXML[index] != null"
						@updateFromEditor="updateDiagramFromEditor" :tabElementIndex="index" :readOnly="isReadOnlyTab(tabElement)"></monaco-editor>
				</div>
				<template #menu>
					<ActionButtonsList :tabNavListXml="tabNavListXml[index]" :tabElementIndex="index"
						:tabElement="tabElement" :ref="el => actionButton[index] = el" :readOnly="isReadOnlyTab(tabElement)"
						:isButtonDisabled="isButtonDisabled[index]" :isEditorVisible="tabElement.isEditorVisible"
						:canSave="tabNavList[index].canSave" :modeler="modeler[index]"
						:console-open="modeler[index]?.isConsoleOpen ?? false"
						@showToastMessage="showToastMessage" :isXmlValidated="isXmlValidated[tabElement.key]"
						@toggleEnableSave="toggleEnableSave" :tabNavList="tabNavList[index]" @openDiagram="openDiagram"
						@toggleEditor="toggleEditor" @toggleModal="toggleModal"
						@show-console-notification="showConsoleNotification"
						@toggleOutdatedTemplateModal="toggleOutdatedTemplateModal" @toggleConsole="toggleConsole">
					</ActionButtonsList>
				</template>
			</BpmnModeler>
			<DmnModeler v-if="tabNavListXml[index] && waitToLoad && tabNavList[index].type === 'dmn'"
				:isActiveTab="index === activeTab" :tabElement="tabElement" :ref="el => modeler[index] = el" :readOnly="isReadOnlyTab(tabElement)"
				:tabElementIndex="index" @isValidated="isValidated" @updateEditorXML="updateEditorXML"
				:xml="tabNavListXml[index]" @updateIsButtonDisabled="updateIsButtonDisabled"
				@updateDownloadLink="_updateDownloadLink"
				@toggleEnableSave="toggleEnableSave" @toggleVersionNotSaved="toggleVersionNotSaved"
				@updateStoredLocalStorageTabNavList="updateStoredLocalStorageTabNavList"
				@showToastMessage="showToastMessage" @setTypeOfDiagramForModeler="setTypeOfDiagramForModeler"
				@toggleIsSaved="toggleIsSaved" @resizeTabNav="resizeTabNav" @toggleConsole="toggleConsole"
				@show-console-notification="showConsoleNotification" @set-id-follows-name="setIdFollowsName" @set-first-save-running="setFirstSaveRunning"
				:isModelerVisible="tabNavList[index].isModelerVisible"
				:consoleErrors="consoleErrorsList[index]"
				:activePropertiesTab="props.activePropertiesTab"
				:chat-token="props.chatToken" :chat-user="props.chatUser" :chat-context="props.chatContext" :chat-transport="props.chatTransport"
				:chat-unread="props.chatUnread" :chat-on-tab-change="props.chatOnTabChange" :chat-on-message="props.chatOnMessage"
				>
				<div v-if="tabElement.isModelerVisible" class="h-100">
					<monaco-editor :isBpmn="tabNavList[index].isBpmn" :xml="editorXML[index]" v-if="editorXML[index] != null"
						@updateFromEditor="updateDiagramFromEditor" :tabElementIndex="index" :readOnly="isReadOnlyTab(tabElement)"></monaco-editor>
				</div>
				<template #menu>
					<ActionButtonsList :tabNavListXml="tabNavListXml[index]" :tabElementIndex="index"
						:tabElement="tabElement" :ref="el => actionButton[index] = el" :readOnly="isReadOnlyTab(tabElement)"
						:isButtonDisabled="isButtonDisabled[index]" :isEditorVisible="tabElement.isEditorVisible"
						:canSave="tabNavList[index].canSave" :modeler="modeler[index]"
						:console-open="modeler[index]?.isConsoleOpen ?? false"
						@showToastMessage="showToastMessage" :isXmlValidated="isXmlValidated[tabElement.key]"
						@toggleEnableSave="toggleEnableSave" :tabNavList="tabNavList[index]" @openDiagram="openDiagram"
						@toggleEditor="toggleEditor" @toggleModal="toggleModal"
						@show-console-notification="showConsoleNotification"
						@toggleOutdatedTemplateModal="toggleOutdatedTemplateModal" @toggleConsole="toggleConsole">
					</ActionButtonsList>
				</template>
			</DmnModeler>
			<FormModeler v-if="tabNavListXml[index] && tabNavList[index].type === 'form'" :json="tabNavListXml[index]" :isActiveTab="index === activeTab" :tabElement="tabElement" :ref="el => modeler[index] = el" :readOnly="isReadOnlyTab(tabElement)"
				:tabElementIndex="index" @isValidated="isValidated" @updateEditorXML="updateEditorXML"
				:xml="tabNavListXml[index]" @updateIsButtonDisabled="updateIsButtonDisabled"
				@updateDownloadLink="_updateDownloadLinkForm"
				@toggleEnableSave="toggleEnableSave" @toggleVersionNotSaved="toggleVersionNotSaved"
				@updateStoredLocalStorageTabNavList="updateStoredLocalStorageTabNavList"
				@showToastMessage="showToastMessage" @setTypeOfDiagramForModeler="setTypeOfDiagramForModeler"
				@toggleIsSaved="toggleIsSaved" @resizeTabNav="resizeTabNav" @toggleConsole="toggleConsole"
				@show-console-notification="showConsoleNotification"
				:isModelerVisible="tabNavList[index].isModelerVisible"
				:activePropertiesTab="props.activePropertiesTab"
				:chat-token="props.chatToken" :chat-user="props.chatUser" :chat-context="props.chatContext" :chat-transport="props.chatTransport"
				:chat-unread="props.chatUnread" :chat-on-tab-change="props.chatOnTabChange" :chat-on-message="props.chatOnMessage">
				<div v-if="tabElement.isModelerVisible" class="h-100">
					<monaco-editor :isBpmn="tabNavList[index].isBpmn" :xml="editorXML[index]" v-if="editorXML[index] != null"
						@updateFromEditor="updateDiagramFromEditor" :tabElementIndex="index" :readOnly="isReadOnlyTab(tabElement)" language='json'></monaco-editor>
				</div>
				<template #menu>
					<ActionButtonsList :tabNavListXml="tabNavListXml[index]" :tabElementIndex="index"
						:tabElement="tabElement" :ref="el => actionButton[index] = el" :readOnly="isReadOnlyTab(tabElement)"
						:isButtonDisabled="isButtonDisabled[index]" :isEditorVisible="tabElement.isEditorVisible"
						:canSave="tabNavList[index].canSave" :modeler="modeler[index]"
						@showToastMessage="showToastMessage" :isXmlValidated="isXmlValidated[tabElement.key]"
						@toggleEnableSave="toggleEnableSave" :tabNavList="tabNavList[index]" @openDiagram="openDiagram"
						@toggleEditor="toggleEditor" @toggleModal="toggleModal"
						@show-console-notification="showConsoleNotification" @toggleConsole="toggleConsole">
					</ActionButtonsList>
				</template>
			</FormModeler>
		</div>
	</div>
</div>

	<ModalNewDiagram ref="modalNewDiagram" :showModal="isShowModalNewDiagram" :check-duplicate-id="checkDuplicateId">
	</ModalNewDiagram>
	<!-- A file can be dropped on any tab, and the start page is hidden behind the one open -->
	<FolderPickerModal ref="importPicker" />
	<modal-deploy :diagram="editorXML[activeTab]" v-if="activeTab > -1" :showModal="isShowModal"
		:tabNavList="tabNavList[activeTab]" @toggleModal="toggleModal" @showToastMessage="showToastMessage"
		@add-error-message-to-console="addErrorMessageToConsole" @show-console-notification="showConsoleNotification"
		@deployed="markDeployed" @deploy-running="setDeployRunning">
	</modal-deploy>
	<toast-message ref="toastComponent" :timestamp="getTimeStamp()" :success="isSuccess" :bodyTextAlt="toastBodyTextAlt"
		:headerText="$t(toastText + '.title')"
		:bodyText="toastActionTo ? $t(toastText + '.bodyCheck') : $t(toastText + '.body')"
		:actionTo="toastActionTo" :actionLabel="toastActionLabel">
	</toast-message>
	<ImportConflictModal :showModal="showModalAcceptCancelMessage.show"
		@hideModal="hideModalAcceptCancelMessage"
		:modalData="modalData" :isBatch="showModalAcceptCancelMessage.isBatch"
		:functionAfterAccepting="openDiagramFromModalAndResolve"
		:functionAfterCanceling="openDiagramFromChildAndResolve"
		:functionApplyAll="handleApplyAll"
		:functionAfterRenaming="handleRename"
		:validateRenameKey="validateRenameKey"
		@modalClosed="openDiagramFromChildAndResolve"
		@modalHidden="onConflictModalHidden">
	</ImportConflictModal>
	<ConfirmModal :showModal="showLeaveModal" type="leave"
		:title="$t('tabs.leaveTitle')" :body="$t('tabs.leaveBody')" :acceptLabel="$t('tabs.leaveAccept')"
		acceptClass="btn-primary text-white"
		:functionAfterAccepting="confirmLeave" :functionAfterCanceling="cancelLeave"
		@hideModal="showLeaveModal = false" @modalClosed="cancelLeave">
	</ConfirmModal>
	<ConfirmModal ref="discardModal" :showModal="showDiscardModal" type="discard"
		:title="$t('tabs.discardTitle')" :body="$t('tabs.discardBody')" :acceptLabel="$t('tabs.discardAccept')"
		:functionAfterAccepting="acceptDiscard" :functionAfterCanceling="cancelDiscard"
		@hide-modal="showDiscardModal = false" @modal-closed="cancelDiscard">
	</ConfirmModal>
	<!-- Polite live region: announces transient async states (loading, deploying, saving)
	     to assistive tech. Success/error completion is announced by the toast (role="alert"). -->
	<div class="visually-hidden" role="status" aria-live="polite" aria-atomic="true">{{ statusMessage }}</div>
	</div>
</template>

<script setup>
// Material Design Icons are provided by the host application (@mdi/font)

import * as monaco from '../../monaco-setup.js'
import { useStore } from 'vuex'
import { useRoute, useRouter } from 'vue-router'

import { compareXML, getTimeStamp, getTagValueFromXml, getProcessKeyFromBpmn, generateUniqueId, setTagValueOfXml, filterTemplates, resolveTabIndexById, isValidXmlId, xmlIdFromName } from '../../utils.js'
import Clipboard from 'diagram-js/lib/features/clipboard/Clipboard'
import { ref, onMounted, onUnmounted, nextTick, watch, computed, inject, provide } from 'vue'
import { useI18n } from 'vue-i18n'
//import components
import ModalDeploy from '../modals/ModalDeploy.vue'
import MonacoEditor from '../monaco/MonacoEditor.vue'
import BpmnModeler from './BpmnModeler.vue'
import DmnModeler from './DmnModeler.vue'
import FormModeler from './FormModeler.vue'
import StartPage from './StartPage.vue'
import ToastMessage from '../messages/ToastMessage.vue'
import TabNav from '../layout/TabNav.vue'
import ModalNewDiagram from '../modals/ModalNewDiagram.vue'
import ActionButtonsList from '../ActionButtonsList.vue'
import ImportConflictModal from '../modals/ImportConflictModal.vue'
import FolderPickerModal from '../modals/FolderPickerModal.vue'
import ConfirmModal from '../modals/ConfirmModal.vue'
//for full screen drop files
import DropZone from '../DropZone.vue'
//composables
import useTabManager from '../../composables/useTabManager.js'
import useFileImport from '../../composables/useFileImport.js'
import { useUnsavedChangesGuard } from '../../composables/useUnsavedChangesGuard.js'
import { useDiscardConfirm } from '../../composables/useDiscardConfirm.js'
import { DIAGRAM_TYPE, SKIP_CREATION_MODAL_KEY } from '../../constants/diagramTypes.js'
import { keyExistsRemote, fetchProcessByKey } from '../../services/processService.js'
import { fetchUserFolder } from '../../services/folderService.js'
import { canEditFolder } from '../../utils/projectRights.js'
import { hasUnsavedChanges } from '../../utils/unsavedChanges.js'

// Provide monaco for child components (MonacoEditor, MonacoConsole)
// This is necessary when used as a library since the host app doesn't provide monaco
monaco.editor.setTheme('vs')
provide('monaco', monaco)

// Polite live-region announcer for transient async states. Children call the
// injected `announce(message)`; clearing first guarantees re-announcement when
// the same message is sent twice in a row.
const statusMessage = ref('')
let _announceTimer = null
const announce = message => {
	statusMessage.value = ''
	if (_announceTimer) clearTimeout(_announceTimer)
	_announceTimer = setTimeout(() => { statusMessage.value = message }, 50)
}
provide('announce', announce)

const store = useStore()
const route = useRoute()
const router = useRouter()

const { t } = useI18n()
const props = defineProps({
	activePropertiesTab: { type: String, default: 'properties' },
	chatToken: { type: String, default: '' },
	chatUser: { type: Object, default: null },
	chatContext: { type: String, default: 'modeler' },
	chatTransport: { type: String, default: 'longpolling' },
	chatUnread: { type: Number, default: 0 },
	chatOnTabChange: { type: Function, default: null },
	chatOnMessage: { type: Function, default: null },
})
const modeler = ref({}) // to get the diferent modelers  and call functions inside components
const diagrams = ref(store.state.modeler?.processes?.unifiedDiagrams)
const processes = computed(() => store.state.modeler.processes.processes)
const forms = computed(() => store.state.modeler.forms.forms)
const diagramOffset = ref(0)
const hasMore = ref(true)
const PAGE_SIZE = 20
const currentKeyword = ref('')
const currentFolderId = ref(null)
// The open folder is kept in the URL, so a refresh comes back to it while a new visit, which has
// none, starts in the user's own folder. An empty value is the top level.
const folderFromUrl = typeof route.query.folder === 'string' ? route.query.folder : null
const currentDiagramType = ref('')
// Tab state is owned by useTabManager — initialized after modeler ref
const { tabNavList, tabNavListXml, editorXML, _copyArray, _saveTabNavSavedLocalStorage, _loadTabNavList, _closeSelectedTab, orderTabNavListHiddenTab: _orderTabNavListHiddenTab } = useTabManager(modeler)
const orderTabNavListHiddenTab = idx => _orderTabNavListHiddenTab(idx, () => selectedTab(0))
const { showLeaveModal, confirmLeave, cancelLeave } = useUnsavedChangesGuard(() => tabNavList.value.some(hasUnsavedChanges))
// Opening a version replaces what the tab shows, so the modelers ask first when it has edits
const { showDiscardModal, confirmDiscardChanges, acceptDiscard, cancelDiscard } = useDiscardConfirm()
provide('confirmDiscardChanges', confirmDiscardChanges)
const discardModal = ref(null)
// For a tab closed while it asks
provide('cancelDiscardChanges', () => {
	cancelDiscard()
	discardModal.value?.hide()
})
const consoleErrorsList = ref([])
const modelerTabPanes = ref(null) // gets the reference of the navigation tab
const modelerTabNav = ref(null) //to call the switch tab method
const actionButton = ref({})
const waitToLoad = ref(false)
const showModalAcceptCancelMessage = ref({ show: false, type: 'bpmn'})
//variable for the modal for importing and external return
const modalData = ref({})
const tabNavWidth = ref(0)
const startPage = ref(null)
// A tab shows a name; the folder its model lives in is only reachable through the tree
provide('folderPathFor', folderId => startPage.value?.folderPathFor?.(folderId) ?? null)
const modalNewDiagram = ref(null)
const importPicker = ref(null)
const elementTemplateJson = ref(null)
//one clipboard instance that we can pass around to every bpmn-js instance that we create.
const clipboard = new Clipboard()
const hasDirectDiagram = ref(!!(route.params.diagramId || new URL(window.location.href).href.includes('processId=')))
const withDiagram = ref(false)
const isButtonDisabled = ref({})
//for the toast messages
const isSuccess = ref(false)
const toastText = ref('toastLoadErrorFile')
const toastBodyTextAlt = ref(null)
const toastActionTo = ref(null)
const toastActionLabel = ref(null)
//check if xml from modeler is validates
const isXmlValidated = ref({ validation: false, text: '' })
const isShowModal = ref(false)
const isShowModalNewDiagram = ref(false)
const toastComponent = ref(null)
const activeTab = ref(-1) // to switch active tab pane
const config = inject('config', {})

onMounted(async () => {
	// Templates are now loaded by the parent AppContainer component
	await _loadElementTemplatesByConfig()
	_initializeTabSize()
	await getStoredDiagrams()
	await nextTick()
	if (startPage.value) startPage.value._toggleIsLoading(false)
	_loadTabNavList()
	await _checkExternalReturn()
	hasDirectDiagram.value = false
	window.addEventListener('resize', resizeTabWindow)
	window.addEventListener('keydown', _handleGlobalKeydown)
	waitToLoad.value = true
})

onUnmounted(() => {
	window.removeEventListener('resize', resizeTabWindow)
	window.removeEventListener('keydown', _handleGlobalKeydown)
	if (_announceTimer) clearTimeout(_announceTimer)
})

watch(() => activeTab.value, async newValue => { // when the tab is selected it will resize the tabnav
	if (newValue) {
		await nextTick()
		resizeTabNav(modelerTabNav.value.clientWidth)
	}
})

const handleRename = newKey => {
	_takeExternalKeep()
	resolveConflict('rename', false, { newKey })
}

// A key is unique within a folder, so only the loaded models of that folder can hold it
const _loadedWithKey = (key, type, folderId) => type === 'form'
	? forms.value?.some(f => f.formId === key && f.folderId === folderId)
	: processes.value?.some(p => p.processkey === key && p.folderId === folderId)

// The id that follows a new diagram's name in the properties panel skips keys of loaded diagrams,
// and those the server has once typing pauses (CIB7-3115)
provide('isDiagramKeyTaken', _loadedWithKey)
provide('isDiagramKeyTakenRemote', keyExistsRemote)

const validateRenameKey = newKey => {
	if (newKey === modalData.value.processkey) return t('modalImportedFile.renameSameKey')
	// The renamed model carries the key as the id of its process or definitions; a form id is no element id
	if (modalData.value.diagramType !== DIAGRAM_TYPE.FORM && !isValidXmlId(newKey)) return t('modalNewDiagram.qnameError')
	if (_loadedWithKey(newKey, modalData.value.diagramType, importFolderId.value ?? null)) return t('toastSaveErrorDuplicateKey.body')
	return null
}

// Used by the new-diagram modal for a live, type-aware duplicate-id check in the folder the
// diagram goes into: instant against the loaded list, then a backend lookup for ids on
// not-yet-loaded pages.
const checkDuplicateId = async (id, type) => {
	if (_loadedWithKey(id, type, currentFolderId.value)) return true
	return keyExistsRemote(id, type, currentFolderId.value)
}

const _loadElementTemplatesByConfig = async () => {
	// Get only template contents from store (optimized for bpmn.js)
	const templateContents = store.getters['modeler/elementTemplates/allElementTemplateContents'] || []
	
	elementTemplateJson.value = filterTemplates(templateContents, config)

	// Only show error when there was an actual fetch failure, not when templates are just empty
	const storeError = store.state.modeler?.elementTemplates?.error
	if (storeError) {
		showToastMessage({ isSuccess: false, toastText: 'toastLoadTemplateJson' })
	}
}

// Watch for changes in element templates store and update immediately
watch(() => store.getters['modeler/elementTemplates/allElementTemplateContents'], (newTemplates) => {
	const templateContents = newTemplates || []
	elementTemplateJson.value = filterTemplates(templateContents, config)
}, { deep: true })

// The id of a new diagram keeps following its name in the properties panel when it was generated or
// came from the name in the dialog, not when it was typed by hand there (CIB7-3115)
const _idFollowsName = (nameUpdated, idUpdated) => !idUpdated || idUpdated.trim() === xmlIdFromName(nameUpdated)

// Off when the id is typed by hand in the panel, on again when its emptied field is filled from the name
const setIdFollowsName = (follows, tabElementIndex) => {
	if (tabNavList.value[tabElementIndex]) tabNavList.value[tabElementIndex].idFollowsName = follows
}

// A deployed diagram keeps its key, saved or not: the next deployment must reach the same definition,
// and while a deployment runs the key it was sent with may not move. The deploy dialog hands over the
// tab it opened for, not its id, which two unsaved tabs can share.
const _openTab = tab => (tabNavList.value.includes(tab) ? tab : null)
const markDeployed = tab => {
	const openTab = _openTab(tab)
	if (openTab) openTab.isDeployed = true
}
const setDeployRunning = (tab, running) => {
	const openTab = _openTab(tab)
	if (openTab) openTab.isDeploying = running
}

// A first save fixes the key it sends from the moment it starts; a failed one frees it again
const setFirstSaveRunning = (running, tabElementIndex) => {
	if (tabNavList.value[tabElementIndex]) tabNavList.value[tabElementIndex].isSavingFirstTime = running
}

// Asks for name and id first unless the user opted out; done() releases the start page button
const _startCreation = async (callback, type, done) => {
	try {
		if (localStorage.getItem(SKIP_CREATION_MODAL_KEY) === 'true') await callback(null, null)
		else await modalNewDiagram.value._toggleModalNewDiagram(true, callback, type)
	} finally {
		done?.()
	}
}

//emit calls an exposed function from StartPage
const createNewBpmnDiagram = async (diagramXML, type, done) => {
	const callback = async (nameUpdated, idUpdated) => {
		const uniqueId = idUpdated ? idUpdated.trim() : _assignUniqueId('Process')
		const name = nameUpdated ? nameUpdated.trim() : uniqueId
		let finalXml = setTagValueOfXml(await _fetchDefaultDiagramXML(diagramXML), 'bpmn:process', 'id', uniqueId)

		if (nameUpdated) finalXml = setTagValueOfXml(finalXml, 'bpmn:process', 'name', name)

		tabNavList.value.push({ version: 0, type: type, name: name, navId: uniqueId, id: uniqueId, key: name, keyOfTabNav: name, canSave: true, isSaved: false, isModelerVisible: false, isPropertyPanelVisible: false, isEditorVisible: false, folderId: currentFolderId.value, idFollowsName: _idFollowsName(nameUpdated, idUpdated) })
		tabNavListXml.value[tabNavList.value.length - 1] = finalXml
		editorXML.value[tabNavList.value.length - 1] = finalXml
		switchTabFromTabNav(tabNavList.value.length - 1)
	}
	await _startCreation(callback, type, done)
}

const createNewDmnDiagram = async (dmnXML, type, done) => {
	const callback = async (nameUpdated, idUpdated) => {
		const uniqueId = idUpdated ? idUpdated.trim() : _assignUniqueId('Dmn')
		const name = nameUpdated ? nameUpdated.trim() : uniqueId
		let finalXml = setTagValueOfXml(await _fetchDefaultDiagramXML(dmnXML), 'definitions', 'id', uniqueId)

		if (nameUpdated) finalXml = setTagValueOfXml(finalXml, 'definitions', 'name', name)

		tabNavList.value.push({ version: 0, type: type, name: name, navId: uniqueId, id: uniqueId, key: name, keyOfTabNav: name, canSave: true, isSaved: false, isModelerVisible: false, isPropertyPanelVisible: false, isEditorVisible: false, folderId: currentFolderId.value, idFollowsName: _idFollowsName(nameUpdated, idUpdated) })
		tabNavListXml.value[tabNavList.value.length - 1] = finalXml
		editorXML.value[tabNavList.value.length - 1] = finalXml
		switchTabFromTabNav(tabNavList.value.length - 1)
	}
	await _startCreation(callback, type, done)
}

const createNewFormDiagram = async (formJson, type, done) => {
	const callback = async (nameUpdated, idUpdated) => {
		const uniqueId = idUpdated ? idUpdated.trim() : _assignUniqueId('Form')
		formJson.id = uniqueId
		tabNavList.value.push({ version: 0, type: type, name: uniqueId, navId: uniqueId, id: uniqueId, key: uniqueId, keyOfTabNav: uniqueId, canSave: true, isSaved: false, isModelerVisible: false, isPropertyPanelVisible: false, isEditorVisible: false, folderId: currentFolderId.value, isBpmn: false })
		tabNavListXml.value[tabNavList.value.length - 1] = JSON.stringify(formJson, null, 2)
		editorXML.value[tabNavList.value.length - 1] = JSON.stringify(formJson, null, 2)
		switchTabFromTabNav(tabNavList.value.length - 1)
	}
	await _startCreation(callback, type, done)
}

const saveWithKeyboardFromTab = (e, tabElementName, tabElementIndex) => {
	e.preventDefault()
	saveWithKeyboard(e, tabElementName, tabElementIndex)
}

const saveWithKeyboard = (e, tabElementName, tabElementIndex) => {
	e.preventDefault()
	actionButton.value[tabElementIndex]._saveDiagram() // calls savediagram from component ActionButtonsList
}

const _handleGlobalKeydown = e => {
	if (e.ctrlKey && e.key === 's' && activeTab.value > -1) {
		e.preventDefault()
		actionButton.value[activeTab.value]?._saveDiagram()
	}
}

const closeRemovedProcessesOpenInTab = deletedId => {
	const deletedTabElement = tabNavList.value.findIndex(tabElement => tabElement.id === deletedId)
	if (deletedTabElement === -1) return
	_closeSelectedTab(deletedTabElement)
}

// Called after a save to update the store. The save clears canSave itself, only when nothing was
// edited meanwhile, and then passes the stored content; null leaves the editor content and its
// validation as they are. Both are set before the request below, so an edit made meanwhile is
// not replaced
const updateStoredLocalStorageTabNavList = async ({ processId, processName, processKey, type }, tabElementIndex, xml) => {
	if (xml !== null) {
		editorXML.value[tabElementIndex] = xml
		isValidated({ validation: true, text: '' }, tabElementIndex)
	}
	await getStoredDiagrams()
	const tab = tabNavList.value[tabElementIndex]
	// Validation is kept per key, so the stored key takes over what the tab's former key holds
	if (tab.key !== processKey) isXmlValidated.value[processKey] = isXmlValidated.value[tab.key]
	tab.id = processId
	tab.name = processName
	tab.key = processKey
	tab.type = type
	tab.navId = processName
	_saveTabNavSavedLocalStorage() //saves only the diagrams saved
	switchTabFromTabNav(tabElementIndex)
}

// Searching looks through the whole tree; browsing stays in the folder that is open
const _folderToFetch = () => currentKeyword.value ? null : currentFolderId.value

const getStoredDiagrams = async functionAfterExecution => {
	diagramOffset.value = 0
	// The top level holds folders only, so there is nothing to ask the server for
	if (!currentKeyword.value && !currentFolderId.value) {
		diagrams.value = []
		hasMore.value = false
		functionAfterExecution && functionAfterExecution()
		return
	}
	await store.dispatch('modeler/processes/fetchUnifiedDiagrams', { firstResult: 0, maxResults: PAGE_SIZE, keyword: currentKeyword.value, type: currentDiagramType.value, folderId: _folderToFetch() })
	const fetched = store.state.modeler.processes.unifiedDiagrams ?? []
	diagrams.value = fetched
	hasMore.value = fetched.length === PAGE_SIZE
	functionAfterExecution && functionAfterExecution()
}

const handleNavigateFolder = async folderId => {
	currentFolderId.value = folderId ?? null
	router.replace({ query: { ...route.query, folder: folderId ?? '' } }).catch(() => {})
	if (startPage.value) startPage.value._toggleIsLoading(true)
	await getStoredDiagrams()
	if (startPage.value) startPage.value._toggleIsLoading(false)
}

const handleSearch = async ({ keyword, diagramType }) => {
	currentKeyword.value = keyword ?? ''
	currentDiagramType.value = diagramType ?? ''
	if (startPage.value) startPage.value._toggleIsLoading(true)
	await getStoredDiagrams()
	if (startPage.value) startPage.value._toggleIsLoading(false)
}

const loadMore = async () => {
	if (!hasMore.value) return
	diagramOffset.value += PAGE_SIZE
	await store.dispatch('modeler/processes/fetchUnifiedDiagrams', { firstResult: diagramOffset.value, maxResults: PAGE_SIZE, keyword: currentKeyword.value, type: currentDiagramType.value, folderId: _folderToFetch() })
	const fetched = store.state.modeler.processes.unifiedDiagrams ?? []
	diagrams.value = [...(diagrams.value ?? []), ...fetched]
	hasMore.value = fetched.length === PAGE_SIZE
}

//checks type of diagram to then save it or load if from the database 
const setTypeOfDiagramForModeler = (type, tabElementIndex) => {
	tabNavList.value[tabElementIndex].type = type
}

const showDiagram = isShowing => {
	withDiagram.value = isShowing
}

const showPropertyPanel = (isShowing, tabElementIndex) => {
	tabNavList.value[tabElementIndex].isPropertyPanelVisible = isShowing
}

const updateEditorXML = (xmlContent, tabElementIndex) => {
	editorXML.value[tabElementIndex] = xmlContent
}

const updateTabName = (name, tabElementIndex) => {
	tabNavList.value[tabElementIndex].name = name
}

// shows or hide warning button of outdated templates
const toggleOutdatedTemplateBtn = (comp, tabElementIndex) => actionButton.value[tabElementIndex]?._toggleOutDatedTemplateBtn(comp)

// shows or hide warning button of outdated templates
const toggleOutdatedTemplateModal = comp => modeler.value[activeTab.value]._toggleModalListSelectorFromActionButton(comp, 'templates')

const toggleConsole = (tabElementIndex, isVisible) => modeler.value[tabElementIndex]?.toggleConsole?.(isVisible)

const toggleModal = isShowing => isShowModal.value = isShowing

const toggleIsSaved = (isSaved, tabElementIndex) => tabNavList.value[tabElementIndex].isSaved = isSaved

const toggleEditor = tabElementIndex => {
	tabNavList.value[tabElementIndex].isModelerVisible = !tabNavList.value[tabElementIndex].isModelerVisible
	tabNavList.value[tabElementIndex].isEditorVisible = !tabNavList.value[tabElementIndex].isEditorVisible
	modeler.value[tabElementIndex].togglePropertiesPanel(!tabNavList.value[tabElementIndex].isEditorVisible)
}

//enables or disables the save button
const toggleEnableSave = (isEnable, tabElementIndex) => tabNavList.value[tabElementIndex].canSave = isEnable

const toggleVersionNotSaved = (isEnable, tabElementIndex) => tabNavList.value[tabElementIndex].changedVersion = isEnable

const showToastMessage = toastInformation => {
	isSuccess.value = toastInformation.isSuccess
	toastText.value = toastInformation.toastText
	toastBodyTextAlt.value = toastInformation.bodyTextAlt
	toastActionTo.value = toastInformation.actionTo ?? null
	toastActionLabel.value = toastInformation.actionLabel ?? null
	toastComponent.value._showToastTimeOut()
}

//called from ModelerCanvas
const updateIsButtonDisabled = (isDisabled, tabElementIndex) => {
	isButtonDisabled.value[tabElementIndex] = isDisabled
}

const switchTabFromTabNav = async selectedTabIndex => {
	activeTab.value = selectedTabIndex
	const tab = tabNavList.value[selectedTabIndex]
	if (tab?.isSaved && tab?.id) {
		router.replace({ params: { diagramId: tab.id }, query: route.query }).catch(() => {})
	} else if (route.params.diagramId) {
		router.replace({ path: route.path.replace('/' + route.params.diagramId, ''), query: route.query }).catch(() => {})
	}
	// Fetch XML if not already loaded for saved tabs
	if (selectedTabIndex > -1 && tab?.isSaved && tab?.id && !editorXML.value[selectedTabIndex] && !tabNavListXml.value[selectedTabIndex]) {
		let selectedProcess
		if (tabNavList.value[selectedTabIndex].type !== 'form') {
			await store.dispatch('modeler/processes/fetchProcessById', tabNavList.value[selectedTabIndex].id)
			selectedProcess = store.state.modeler.processes.processSelected
		} else {
			await store.dispatch('modeler/forms/fetchFormById', tabNavList.value[selectedTabIndex].id)
			selectedProcess = store.state.modeler.forms.formSelected
		}
		if (selectedProcess) {
			openDiagramFromNavTabFromChild(selectedProcess, selectedTabIndex)
		} else {
			showToastMessage({ isSuccess: false, toastText: 'toastFileNoLongerExists', bodyTextAlt: '' })
			removeSelectedTab(selectedTabIndex)
			return
		}
	}
	await nextTick()
	if (modelerTabNav.value) resizeTabNav(modelerTabNav.value.clientWidth)
}

// nav tab behaviour when closing tab
const switchTabFromTabNavWhenClosing = selectedTabIndex => {
	if (selectedTabIndex > -1) {
		if (activeTab.value === selectedTabIndex && tabNavList.value.length === 0) {
			selectedTab(-1) //calling selecttab in case the xml has not being loaded yet
		} else if (activeTab.value === selectedTabIndex && tabNavList.value.length > 0) {
			selectedTab(activeTab.value - 1)
		} else if (selectedTabIndex < activeTab.value && tabNavList.value.length > 0) {
			selectedTab(activeTab.value - 1)
		}
	}
}

//emitted from bpmnmodeler to validate xml
const isValidated = (validated, tabElementIndex) => {
	isXmlValidated.value[tabNavList.value[tabElementIndex].key] = validated
}

//called from monaco editor
/** A model the user may only look at: its project gives them no more than viewing. */
const isReadOnlyTab = tab => !!tab?.folderId && !canEditFolder(tab.folderId)

const updateDiagramFromEditor = (xmlContent, tabElementIndex) => {
	//updates xml content
	if (!modeler.value[tabElementIndex]) return
	if (isReadOnlyTab(tabNavList.value[tabElementIndex])) return
	if (!xmlContent) return // ignore empty content — user is mid-edit; keep the editor alive
	modeler.value[tabElementIndex]._validate(xmlContent)
	const tab = tabNavList.value[tabElementIndex]

	if (isXmlValidated.value[tab.key]?.validation) {
		editorXML.value[tabElementIndex] = xmlContent // update xml from modeler
		tab.canSave = true //enables save button
		modeler.value[tabElementIndex]._saveXmlAfterUpdate(tab.type?.startsWith('bpmn') ?? false, xmlContent, tabElementIndex)
	}
}

const openDiagramFromNavTabFromChild = (valueFromChild, tabElementIndex) => {
	tabNavListXml.value[tabElementIndex] = valueFromChild
}

const updateDiagramXml = async (valueFromChild, tabElementIndex, cansave, _typeDiagram) => {
	tabNavListXml.value[tabElementIndex] = valueFromChild
	modeler.value[tabElementIndex] && modeler.value[tabElementIndex]._validate(valueFromChild)
	if (cansave !== null) {
		tabNavList.value[tabElementIndex].canSave = cansave
	}
}

//open from imported files
const openDiagramFromModal = (valueFromChild, processId, processName, processKey, typeOfDiagram, isSaved, canSave, canReplaceXml, folderId = null) => {
	const foundElIndex = openDiagram(valueFromChild, processId, processName, processKey, typeOfDiagram, isSaved, canSave, canReplaceXml, folderId)
	if (foundElIndex >= 0) {
		updateDiagramXml(valueFromChild, foundElIndex, canSave, typeOfDiagram)
		switchTabFromTabNav(foundElIndex)
	}
}

// Set while the conflict dialog is up for a model opened from outside, e.g. from Cockpit:
// keeping the stored version opens it, where an import would simply leave it alone
let externalKeep = null

// Every answer ends it, or a later import's dialog would open the model from outside
const _takeExternalKeep = () => {
	const keep = externalKeep
	externalKeep = null
	return keep
}

// Wrappers that resolve the pending conflict promise after the modal callback fires,
// allowing the multi-file import loop to continue to the next file.
// In batch mode, tab-opening is suppressed — useFileImport handles DB writes directly.

const openDiagramFromModalAndResolve = (...args) => {
	_takeExternalKeep()
	if (!showModalAcceptCancelMessage.value.isBatch) openDiagramFromModal(...args)
	resolveConflict('replace')
}
const openDiagramFromChildAndResolve = () => {
	_takeExternalKeep()?.()
	resolveConflict('skip')
}
const handleApplyAll = choice => resolveConflict(choice, true)

//emit passed from ProcessDiagramElement to FlowModeler
const openDiagramFromChild = async (valueFromChild, processId, processName, processKey, typeOfDiagram, isSaved, canSave, canReplaceXml, folderId = null) => {

	const foundElIndex = openDiagram(valueFromChild, processId, processName, processKey, typeOfDiagram, isSaved, canSave, canReplaceXml, folderId)
	if (foundElIndex >= 0) {
		const xmlToLoad = editorXML.value[foundElIndex] ?? valueFromChild
		openDiagramFromNavTabFromChild(xmlToLoad, foundElIndex, canSave)
		await nextTick()
		switchTabFromTabNav(foundElIndex)
	}
}

const openDiagram = (valueFromChild, processId, processName, processKey, typeOfDiagram, isSaved, canSave, canReplaceXml, folderId = null) => {
	const foundElIndex = tabNavList.value.findIndex((element) => {
		return element.id === processId
	})
	// A tab kept from before knows no folder, and the model may have been moved since
	if (foundElIndex > -1 && folderId) _rememberTabFolder(tabNavList.value[foundElIndex], folderId)
	//if the tab is not already opened
	if (foundElIndex < 0) {
		const keyOfTabNav = generateUniqueId()
		tabNavList.value.push({ type: typeOfDiagram, name: processName, navId: processName, id: processId, key: processKey, keyOfTabNav: keyOfTabNav, isSaved: isSaved, canSave: canSave, isModelerVisible: false, isPropertyPanelVisible: false, isEditorVisible: false, replaceXml: canReplaceXml, folderId: folderId })
		tabNavListXml.value.push(valueFromChild) //adds xml
		_saveTabNavSavedLocalStorage()
		const newIndex = tabNavListXml.value.length - 1
		switchTabFromTabNav(newIndex)
		return newIndex // return the new tab's index, not the -1 from the initial lookup
	}
	return foundElIndex
}

const selectedTab = async tabElementIndex => {
	await switchTabFromTabNav(tabElementIndex)
}

const removeSelectedTab = tabElementIndex => {
	_closeSelectedTab(tabElementIndex)
	switchTabFromTabNavWhenClosing(tabElementIndex)
}

const closeAllTabs = () => {
	tabNavList.value.forEach((tab, i) => {
		if (tab.type === 'form' && modeler.value?.[i]) {
			try { modeler.value[i].destroyFormJs() } catch { /* ignore */ }
		}
	})
	tabNavList.value = []
	tabNavListXml.value = []
	editorXML.value = []
	selectedTab(-1)
	_saveTabNavSavedLocalStorage()
}

//hides modal from AcceptCancelMessage
const hideModalAcceptCancelMessage = () => {
	showModalAcceptCancelMessage.value.show = false
}

let _resolveModalHidden = null
const onConflictModalHidden = () => { _resolveModalHidden?.(); _resolveModalHidden = null }
// Returns a promise that resolves when the NEXT hidden.bs.modal event fires.
// Called just before showing a modal — the returned promise is awaited before showing the SUBSEQUENT modal.
const nextModalHiddenPromise = () => new Promise(resolve => { _resolveModalHidden = resolve })

const resizeTabNav = width => {
	tabNavWidth.value = width
	if (modelerTabNav.value) {
		modelerTabNav.value._calculateTabsVisible()
	}
}

const resizeTabWindow = () => { //to be called from the listener and not be passed an event by default
	tabNavWidth.value = window.innerWidth
	if (modelerTabNav.value) {
		modelerTabNav.value._calculateTabsVisible()
	}
}

const addErrorMessageToConsole = (id, error) => {
	const correctTabIndex = checkCorrectTab(id)
	if (correctTabIndex < 0) return // the tab is gone (closed / on dashboard) — no console to write to
	modeler.value[correctTabIndex]?.addLineWithErrorToConsole?.(error)
	showConsoleNotification(id)
}

const _updateDownloadLink = ({ href, download, tabElementIndex }) => {
	actionButton?.value[tabElementIndex]._updateDownloadFile(href, download)
}
const _updateDownloadLinkForm = ({ href, download, tabElementIndex }) => {
	actionButton?.value[tabElementIndex]._updateDownloadFile(href, download)
}

const _initializeTabSize = () => {
	tabNavWidth.value = modelerTabPanes.value.clientWidth
}

// Always returns a unique `${name}_<random>` id. It must never return
// undefined/empty: a form/diagram created with an empty id then fails to save
// (formId is unique & not-null in the backend). The previous version returned
// undefined when the processes list hadn't loaded yet and didn't return on the
// collision branch — both produced empty ids. This no longer depends on the
// list being loaded and checks against saved processes and open tabs.
const _assignUniqueId = name => {
	const taken = new Set([
		...(processes.value ?? []).map(el => el.id),
		...tabNavList.value.map(tab => tab.id),
	])
	let candidate
	do {
		candidate = `${name}_${generateUniqueId()}`
	} while (taken.has(candidate))
	return candidate
}

const onBatchComplete = async () => {
	_saveTabNavSavedLocalStorage()
	await getStoredDiagrams()
}

const _pinnedFolderId = ref(null)
const _lastImportFolderId = ref(null)

/**
 * An import lands where the user is looking: the folder of the model on screen, or the one
 * the list is browsing. Neither is set at the top level, and a new model has no folder yet.
 */
const targetFolderId = computed(() => activeTab.value === -1
	? currentFolderId.value
	: tabNavList.value[activeTab.value]?.folderId ?? null)

// An import that is running keeps its folder from start to finish, whatever the user does meanwhile
const importFolderId = computed(() => _pinnedFolderId.value ?? targetFolderId.value)

const _runImport = async (event, folderId) => {
	_pinnedFolderId.value = folderId
	_lastImportFolderId.value = folderId
	try {
		return await handleFile(event)
	} catch (e) {
		// Each file reports itself; what is left is the import as a whole, and by now the
		// dialog that started it is gone
		console.error(e)
		showToastMessage({ isSuccess: false, toastText: 'toastLoadErrorFile', bodyTextAlt: e?.message ?? '' })
	} finally {
		_pinnedFolderId.value = null
	}
}

const targetFolderPath = computed(() => targetFolderId.value
	? startPage.value?.folderPathFor?.(targetFolderId.value)
	: null)

/**
 * A tab kept from before the folder was carried does not know it, but the stored model does.
 * Asking heals the tab, so it is asked once rather than on every drop.
 */
const _storedFolderOfOpenModel = async () => {
	const tab = activeTab.value === -1 ? null : tabNavList.value[activeTab.value]
	if (!tab?.id || !tab.isSaved) return null
	const diagram = await store.dispatch('modeler/processes/fetchUnifiedDiagramById', tab.id)
	if (diagram?.folderId) _rememberTabFolder(tab, diagram.folderId)
	return diagram?.folderId ?? null
}

/** The tab outlives the page, so what it learns has to go with it. */
const _rememberTabFolder = (tab, folderId) => {
	tab.folderId = folderId
	_saveTabNavSavedLocalStorage()
}

/** A folder deleted meanwhile is no target, and the save would fail with nothing said. */
const _isKnownFolder = folderId => {
	// Nothing to check against without the start page, and then the tab is all there is to go on
	if (!startPage.value?.folderOptions) return true
	// The options are the folders the user may add to, so an empty list means there is none
	return startPage.value.folderOptions().some(folder => folder.id === folderId)
}

// On the top level of the list a drop goes into the default folder, if the user chose one there
const _defaultDropFolderId = () => activeTab.value === -1
	? startPage.value?.defaultDropFolderId?.() ?? null
	: null

const importFile = async e => {
	// The files have to be taken now: the browser empties a drop as soon as this handler returns,
	// and the folder may only be chosen afterwards
	const files = Array.from(e?.dataTransfer?.files ?? e?.target?.files ?? [])
	if (files.length === 0) return
	const dropped = { dataTransfer: { files } }

	const onScreen = _isKnownFolder(targetFolderId.value) ? targetFolderId.value : null
	const stored = onScreen ? null : await _storedFolderOfOpenModel()
	const known = onScreen ?? (stored && _isKnownFolder(stored) ? stored : null) ?? _defaultDropFolderId()
	if (known) return _runImport(dropped, known)

	// The dialog on screen is already asking about a drop, and answering it would carry the
	// files of this one into the folder chosen for that one
	if (importPicker.value?.isShown?.()) return

	const folders = startPage.value?.folderOptions?.() ?? []
	if (folders.length === 0) {
		// Without the start page there is no tree at all; with it, the tree simply has no folder
		const toastText = startPage.value ? 'toastImportNoFolders' : 'toastImportNeedsFolder'
		showToastMessage({ isSuccess: false, toastText, bodyTextAlt: '' })
		return
	}
	return importPicker.value?.show({
		folders,
		title: t('folders.importTitle'),
		selected: _lastImportFolderId.value,
		// The import opens a tab and reports itself, and may have to ask about a conflict
		runAfterClose: true,
		accept: folderId => _runImport(dropped, folderId)
	})
}

// A model moved out of the list keeps its tab, so the tab has to learn where it went
const handleModelMoved = (modelId, folderId) => {
	const tab = tabNavList.value.find(element => element.id === modelId)
	if (tab) _rememberTabFolder(tab, folderId)
}

// File import is handled by useFileImport (initialized here, after all its dependencies are declared)
const { handleFile, _addNewBpmnFromLoadedXml, resolveConflict } = useFileImport({
	store,
	tabNavList,
	tabNavListXml,
	editorXML,
	processes,
	forms,
	showToastMessage,
	openDiagramFromChild,
	showModalAcceptCancelMessage,
	modalData,
	modelerTabNav,
	switchTabFromTabNav,
	onBatchComplete,
	nextModalHiddenPromise,
	updateDiagramXml,
	importFolderId,
	folderNameFor: folderId => startPage.value?.folderNameFor?.(folderId) ?? null,
})

// The stored model of a deployed definition, whichever folder it lives in. The key the modeler stores
// the XML under (the collaboration id of a diagram with pools) comes first: another model may well
// carry the bare process key.
const _findStoredModel = async (storedKey, definitionKey) => {
	for (const key of new Set([storedKey, definitionKey].filter(Boolean))) {
		try {
			return await fetchProcessByKey(key)
		} catch (error) {
			if (error?.response?.status !== 404) throw error
		}
	}
	return null
}

// A model opened from a deployment needs a folder to be saved into, and no list is on screen to pick one from
const _landingFolderId = async () => {
	try {
		return (await fetchUserFolder())?.folder?.id ?? null
	} catch (error) {
		console.error(error)
		return null
	}
}

const _openProcessFromExternalXml = async (xml, definitionKey) => {
	const diagramType = getTagValueFromXml(xml, 'process', 'id') ? DIAGRAM_TYPE.BPMN_C7 : DIAGRAM_TYPE.DMN
	const storedKey = diagramType === DIAGRAM_TYPE.DMN ? getTagValueFromXml(xml, 'definitions', 'id') : getProcessKeyFromBpmn(xml)
	const stored = await _findStoredModel(storedKey, definitionKey)
	if (!stored) {
		// Not in the modeler yet: opens as a new model, named as an import of the same XML would be.
		// The definition id is no fallback name, as the engine makes it a bare UUID for long keys.
		_addNewBpmnFromLoadedXml(diagramType, xml, storedKey ?? definitionKey, true, await _landingFolderId())
		return
	}

	await store.dispatch('modeler/processes/fetchProcessById', stored.id)
	const xmlFromModeler = store.state.modeler.processes.processSelected
	if (!xmlFromModeler) throw store.state.modeler.processes.error ?? new Error(`Model ${stored.id} could not be loaded`)

	const type = stored.type ?? diagramType
	const openStored = () => openDiagramFromModal(xmlFromModeler, stored.id, stored.name, stored.processkey, type, true, false, false, stored.folderId)
	if (compareXML(xmlFromModeler, xml)) {
		openStored()
		return
	}
	// The deployed version differs from the stored one: the user picks which one opens
	externalKeep = openStored
	modalData.value = { id: stored.id, name: stored.name, processkey: stored.processkey, xmlFromModeler, xmlExternalUrl: xml, diagramType: type, folderId: stored.folderId, source: 'deployment' }
	showModalAcceptCancelMessage.value.type = type
	showModalAcceptCancelMessage.value.show = true
}

const _checkExistingProcessFromExternalReturn = async (decodedProcessId, definitionKey, type) => {
	try {
		await store.dispatch(type === 'dmn' ? 'modeler/xml/fetchDecisionDiagram' : 'modeler/xml/fetchDiagram', decodedProcessId)
		if (store.state.modeler.xml.error) throw store.state.modeler.xml.error
		const fromEngine = store.state.modeler.xml.xmlFromExternalReturn
		const xml = fromEngine?.bpmn20Xml || fromEngine?.dmnXml || fromEngine
		if (!xml || typeof xml !== 'string') throw new Error(`No diagram found for ${decodedProcessId}`)
		await _openProcessFromExternalXml(xml, definitionKey)
	} catch (error) {
		console.error(error)
		showToastMessage({ isSuccess: false, toastText: 'toastLoadErrorFile', bodyTextAlt: error?.message ?? '' })
	}
}

// Resolves the tab for a console message; -1 when none (dashboard / closed tab).
const checkCorrectTab = id => resolveTabIndexById(activeTab.value, tabNavList.value, id)

//checks if the console is closed to show the notification
const showConsoleNotification = id => {
	const correctTabIndex = checkCorrectTab(id)
	if (correctTabIndex < 0) return // dashboard or the tab was closed — nothing to notify
	if (!modeler.value[correctTabIndex]?.toggleConsole) return // form tabs have no console
	//check that the panel is not open to show the notification
	if (!modeler.value[correctTabIndex]?.isConsolePanelShowing?.()) actionButton.value[correctTabIndex]?.showConsoleNotification?.(true)
}

// method to handle file selection when a file is dropped onto the component
const _checkExternalReturn = async () => {
	const url = new URL(window.location.href)
	if (url.href.includes('processId=')) {
		// Parse query parameters from hash fragment
		const hashParams = new URLSearchParams(window.location.hash.split('?')[1])
		const processId = hashParams.get('processId')
		const type = hashParams.get('type')
				
		if (processId) {
			const decodedProcessId = decodeURIComponent(decodeURIComponent(processId))
			const checkLength = decodedProcessId.split(':')
			const processName = checkLength[0] ?? 'process'
			await _checkExistingProcessFromExternalReturn(decodedProcessId, processName, type)
		}
	} else if (route.params.diagramId || url.href.includes('diagramId=')) {
		const diagramId = route.params.diagramId || route.query.diagramId
		const diagram = await store.dispatch('modeler/processes/fetchUnifiedDiagramById', diagramId)
		if (diagram) {
			if (diagram.type === 'form') {
				await store.dispatch('modeler/forms/fetchFormById', diagramId)
				const selectedForm = store.state.modeler.forms.formSelected
				const formKey = diagram.formId ?? diagram.processkey ?? diagram.name
				openDiagramFromChild(selectedForm, diagram.id, formKey, formKey, 'form', true, false, false, diagram.folderId)
			} else {
				await store.dispatch('modeler/processes/fetchProcessById', diagramId)
				const selectedDiagram = store.state.modeler.processes.processSelected
				openDiagramFromChild(selectedDiagram, diagram.id, diagram.name, diagram.processkey, diagram.type, true, false, false, diagram.folderId)
			}
		}
	}
}

const _fetchDefaultDiagramXML = async xmlPath => {
	try {
		const response = await fetch(xmlPath)

		if (!response.ok) {
			throw new Error(`Failed to fetch diagram XML. Status: ${response.status}`)
		}

		const xmlContent = await response.text()
		return xmlContent
	} catch (error) {
		console.error('Error fetching diagram XML:', error)
		throw error // Re-throw the error for the calling code to handle
	}
}

// Resources and EasyForms features removed for cibseven-modeler
</script>

<style scoped>
#js-drop-zone {
	width: 100%;
	height: 100%;
}

.btn-menu {
	z-index: var(--btn-menu-zindex);
}

.tab-pane:focus {
	outline: none;
}
</style>
