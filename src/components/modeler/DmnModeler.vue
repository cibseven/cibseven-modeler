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
	<div class="container modeler d-flex position-relative" :class="{ 'read-only': props.readOnly }" ref="containerModeler">
		<div class="d-flex flex-column align-items-between h-100">
			<div class="d-flex flex-grow-1 overflow-auto" style="min-height: 0;">
				<div v-show="!props.isModelerVisible" class="position-relative" :style="styleCanvas">
					<div class="canvas h-100 w-100" ref="canvas" tabindex="0"></div>
					<div class="canvas-controls position-absolute top-0 end-0 d-flex flex-column gap-1 m-2" style="z-index: 10;">
						<!-- These work on the diagram (DRD) canvas; decision tables and literal expressions have none -->
						<template v-if="isDrdShowing">
						<button @click="zoomIn" class="btn btn-sm" :title="$t('buttons.zoomIn')" :aria-label="$t('buttons.zoomIn')">
							<span class="mdi mdi-18px mdi-magnify-plus-outline" aria-hidden="true"></span>
						</button>
						<button @click="zoomOut" class="btn btn-sm" :title="$t('buttons.zoomOut')" :aria-label="$t('buttons.zoomOut')">
							<span class="mdi mdi-18px mdi-magnify-minus-outline" aria-hidden="true"></span>
						</button>
						<button @click="resetViewport" class="btn btn-sm" :title="$t('buttons.resetViewport')" :aria-label="$t('buttons.resetViewport')">
							<span class="mdi mdi-18px mdi-fit-to-screen-outline" aria-hidden="true"></span>
						</button>
						<button @click="toggleMinimap" :title="$t('buttons.minimap')" :aria-label="$t('buttons.minimap')" :aria-pressed="isMinimapOpen"
							:class="['btn btn-sm', { active: isMinimapOpen }]">
							<span class="mdi mdi-18px mdi-map-outline" aria-hidden="true"></span>
						</button>
						<!-- .stop: the search closes on any click that reaches the page, this one included -->
						<button @click.stop="toggleSearch" :title="$t('buttons.searchElements')" :aria-label="$t('buttons.searchElements')" :aria-pressed="isSearchOpen"
							:class="['btn btn-sm search-elements', { active: isSearchOpen }]">
							<span class="mdi mdi-18px mdi-magnify" aria-hidden="true"></span>
						</button>
						<button @click="openDataTypes" class="btn btn-sm data-types-button" :title="$t('dataTypes.title')" :aria-label="$t('dataTypes.title')">
							<span class="mdi mdi-18px mdi-shape-outline" aria-hidden="true"></span>
						</button>
						</template>
						<button @click="toggleFullscreen" :class="['btn btn-sm', { active: isFullscreen }]" :title="$t('buttons.fullscreen')" :aria-label="$t('buttons.fullscreen')" :aria-pressed="isFullscreen">
							<span :class="['mdi', 'mdi-18px', isFullscreen ? 'mdi-fullscreen-exit' : 'mdi-fullscreen']" aria-hidden="true"></span>
						</button>
					</div>
				</div>
				<div v-show="props.isModelerVisible" class="flex-grow-1 h-100">
					<slot />
				</div>
				<div v-show="isPropertyPanelVisible && !props.isModelerVisible">
					<PropertiesPanel ref="resDiv" :parentWidth="parentWidth" @changeWidth="changeWidth" minWidth="300"
						:tabElement="props.tabElement" :isActiveTab="props.isActiveTab" :activePropertiesTab="props.activePropertiesTab" :selectedElement="selectedElement"
						:chat-token="props.chatToken" :chat-user="props.chatUser" :chat-context="props.chatContext" :chat-transport="props.chatTransport"
						:chat-unread="props.chatUnread" :chat-on-tab-change="props.chatOnTabChange" :chat-on-message="props.chatOnMessage" />
				</div>
			</div>
			<div>
				<ConsolePanel ref="consolePanel" :isModelerVisible="props.isModelerVisible" :parentHeight="parentHeight"
					:rightPos="canvasWidth" :processID="props.tabElement.id" @changeHeight="changeHeight"
					@copy-line="copyLine" @clean-console="cleanConsole" @blur="focusLost"
					@show-console-notification="emit('show-console-notification', $event)"
					@visibility-changed="onConsolePanelVisibility">
					<MonacoThemeScope overrideTheme="consoleTheme" v-show="isConsoleOpen">
						<MonacoConsole ref="monacoEditorConsole" theme="vs" :width="canvasWidth" :height="canvasHeight"
							:consoleErrors="props.consoleErrors">
						</MonacoConsole>
					</MonacoThemeScope>
				</ConsolePanel>
				<MenuActionButtons :width="canvasWidth + 24">
					<template #leftButtons>
						<slot name="menu" />
					</template>
					<template #rightButtons>
						<div class="d-flex align-items-center">
							<!-- The autosave time sits with the snapshot it relates to -->
							<component v-if="AutosaveIndicatorComponent" :is="AutosaveIndicatorComponent" :tab-element="props.tabElement" />
							<component v-if="VersionButtonComponent && processHistoryListComp?.length > 0"
								:is="VersionButtonComponent" :history-list="processHistoryListComp" :active-version="activeVersion" />
							<component v-if="CompareButtonComponent && processHistoryListComp?.length > 1"
								:is="CompareButtonComponent" :history-list="processHistoryListComp" type="dmn" />
						</div>
					</template>
				</MenuActionButtons>
			</div>

		</div>
		<DataTypesModal ref="dataTypesModal" />
	</div>
</template>

<script setup>
import { ref, computed, onMounted, onUpdated, onBeforeUnmount, onUnmounted, watch, nextTick, inject, provide } from 'vue'
import DmnJS from 'dmn-js/lib/Modeler'
import { debounce } from 'min-dash'
import { guardCommandStack, guardFieldEditing } from '../../utils/readOnly.js'
import { migrateDiagram } from '@bpmn-io/dmn-migrate'
import camundaModdleDescriptor from 'camunda-dmn-moddle/resources/camunda.json'
import { DmnPropertiesPanelModule, DmnPropertiesProviderModule, CamundaPropertiesProviderModule } from 'dmn-js-properties-panel'
import 'dmn-js/dist/assets/diagram-js.css'
import 'dmn-js/dist/assets/dmn-font/css/dmn.css'
import 'dmn-js/dist/assets/dmn-js-shared.css'
import 'dmn-js/dist/assets/dmn-js-drd.css'
import 'dmn-js/dist/assets/dmn-js-decision-table.css'
import 'dmn-js/dist/assets/dmn-js-literal-expression.css'
import 'dmn-js/dist/assets/dmn-js-boxed-expression.css'
import './boxed-expressions/boxedExpressions.css'
import 'dmn-js-decision-table/assets/css/dmn-js-decision-table-controls.css'
import 'dmn-js-decision-table/assets/css/dmn-js-decision-table.css'
import 'dmn-js-properties-panel/dist/assets/properties-panel.css'
import minimapModule from 'diagram-js-minimap'
import 'diagram-js-minimap/assets/diagram-js-minimap.css'

import MenuActionButtons from '../layout/MenuActionButtons.vue'
import PropertiesPanel from '../layout/PropertiesPanel.vue'
import ConsolePanel from '../layout/ConsolePanel.vue'
import MonacoConsole from '../monaco/MonacoConsole.vue'
import MonacoThemeScope from '../layout/MonacoThemeScoped.vue'
import useModeler from '../../composables/useModeler.js'
import useAutosave from '../../composables/useAutosave.js'
import usePropertiesPanel from '../../composables/usePropertiesPanel.js'
import { getTagValueFromXml } from '../../utils.js'
import { mapDmnVersions, isNewerThanDmn13 } from '../../utils/dmnVersion.js'
import { dmnModdleExtensions } from '../../utils/dmnModdleExtension.js'
import {
	BoxedExpressionsModule, BoxedExpressionsDrillDownModule, BoxedExpressionsEditingModule, BoxedExpressionsReplaceModule, withBoxedExpressionViews
} from './boxed-expressions/BoxedExpressions.js'

import { DataTypesModule, ItemDefinitionCommandsModule } from './data-types/DataTypes.js'
import DataTypesModal from '../modals/DataTypesModal.vue'

const DmnModelerWithBoxedExpressions = withBoxedExpressionViews(DmnJS)

const containerModeler = ref(null)
const canvas = ref(null)
const monacoEditorConsole = ref(null)
const consolePanel = ref(null)
const canvasHeight = ref(44)
const dmnProperties = computed(() => resDiv.value?.propertiesPanelEl ?? null)
const resDiv = ref(null)
const isPropertyPanelVisible = ref(true)
const propertiesPanelComponent = ref(null)
const isDrdShowing = ref(true)
let observerDecisionTables = null
let dmnModeler = null
let canvasFocusHandler = null

const isMinimapOpen = ref(false)
const isSearchOpen = ref(false)
const isFullscreen = ref(false)
const selectedElement = ref(null)

const ZOOM_STEP = 0.2
const zoomIn = () => {
	const viewer = dmnModeler?.getActiveViewer()
	if (!viewer) return
	const c = viewer.get('canvas')
	c.zoom(c.zoom() + ZOOM_STEP)
}
const zoomOut = () => {
	const viewer = dmnModeler?.getActiveViewer()
	if (!viewer) return
	const c = viewer.get('canvas')
	c.zoom(c.zoom() - ZOOM_STEP)
}
const resetViewport = () => {
	const viewer = dmnModeler?.getActiveViewer()
	if (viewer) viewer.get('canvas').zoom('fit-viewport')
}
const toggleMinimap = () => {
	const viewer = dmnModeler?.getActiveViewer()
	if (!viewer) return
	viewer.get('minimap').toggle()
	isMinimapOpen.value = !isMinimapOpen.value
}
// The same search as Ctrl+F; its state follows the search pad, which also closes on Escape or a pick
const toggleSearch = () => {
	const viewer = dmnModeler?.getActiveViewer()
	try { viewer?.get('searchPad').toggle() } catch { /* not the diagram view */ }
}
const toggleFullscreen = async () => {
	if (!document.fullscreenElement) await document.documentElement.requestFullscreen()
	else await document.exitFullscreen()
}
const onFullscreenChange = () => { isFullscreen.value = !!document.fullscreenElement }
// The data types (item definitions) of the file; changed through the commands of the DRD, so like any other change
const dataTypesModal = ref(null)
const openDataTypes = () => {
	const viewer = dmnModeler?.getActiveViewer()
	if (!viewer) return
	dataTypesModal.value.open({
		definitions: dmnModeler.getDefinitions(),
		commandStack: viewer.get('commandStack'),
		moddle: viewer.get('moddle'),
		readOnly: props.readOnly
	})
}

const props = defineProps({
	xml: String,
	tabElementIndex: { type: Number, required: true },
	tabElement: { type: Object, required: true },
	isModelerVisible: { type: Boolean, default: false },
	isActiveTab: Boolean,
	consoleErrors: { type: String, default: '' },
	activePropertiesTab: { type: String, default: 'properties' },
	chatToken: { type: String, default: '' },
	chatUser: { type: Object, default: null },
	chatContext: { type: String, default: 'modeler' },
	chatTransport: { type: String, default: 'longpolling' },
	chatUnread: { type: Number, default: 0 },
	chatOnTabChange: { type: Function, default: null },
	chatOnMessage: { type: Function, default: null },
	// A viewer of the project sees the model and changes nothing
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
	'toggleVersionNotSaved',
	'updateIsButtonDisabled',
	'updateStoredLocalStorageTabNavList',
	'setTypeOfDiagramForModeler',
	'toggleConsole',
	'show-console-notification',
	'unsupportedContent',
])

// A DMN 1.4/1.5 file is opened through the DMN 1.3 namespaces. dmnModdleExtensions adds the model
// elements of DMN 1.4 and 1.5; anything still unknown is left out, and saving would drop it from the
// file, so such a file is opened view only.
let lastImportError = null
const onDmnImport = ({ version, error, warnings }) => {
	lastImportError = error ?? null
	const unsupported = !error && isNewerThanDmn13(version) && warnings.length > 0
	emit('unsupportedContent', unsupported, props.tabElementIndex)
	if (unsupported) {
		console.warn(`DMN ${version} elements that cannot be edited:`, warnings)
		emit('showToastMessage', { isSuccess: false, toastText: 'toastDmnUnsupportedContent', bodyTextAlt: '' })
	}
}

const {
	saveDecisionTable,
	validate,
	saveXmlAfterUpdate,
	toggleConsole,
	addLineWithErrorToConsole,
	copyLine,
	cleanConsole,
	isConsolePanelShowing,
	isConsoleOpen,
	processHistoryListComp,
	changeActiveVersion,
	activeVersion,
	toggleVersionNotSaved,
	toggleEnableSave,
} = useModeler(props, emit, monacoEditorConsole, consolePanel)

const onConsolePanelVisibility = open => { isConsoleOpen.value = open }

const VersionButtonComponent = inject('versionButtonComponent', null)
const CompareButtonComponent = inject('compareButtonComponent', null)
const autosaveOptions = inject('autosaveOptions', null)
const AutosaveIndicatorComponent = inject('autosaveIndicatorComponent', null)
// The app config: config.modeler.dmnBoxedExpressionEditing switches on creating and editing DMN 1.4 boxed expressions
const config = inject('config', {})
const autosave = useAutosave(() => _saveDiagram(true), autosaveOptions)

provide('loadVersionHook', async (xml, version) => {
	const migratedXml = await migrateDiagram(xml)
	await validate(dmnModeler, migratedXml)
	toggleVersionNotSaved(true, props.tabElementIndex)
	toggleEnableSave(false, props.tabElementIndex)
	changeActiveVersion(version)
})

const { updateParentHeight, updateParentWidth, parentWidth, parentHeight } = usePropertiesPanel(props, emit, containerModeler, resDiv, null, null)
const canvasWidth = ref(0)
const changeWidth = value => { canvasWidth.value = value }

let stopFieldGuard = null

onMounted(async () => {
	stopFieldGuard = guardFieldEditing(containerModeler.value, () => props.readOnly)
	// The boxed expressions of DMN 1.4 are shown; created and edited only where switched on, as only the
	// Drools DMN plugin evaluates them
	const boxedExpressionEditing = config.modeler?.dmnBoxedExpressionEditing === true
	dmnModeler = new DmnModelerWithBoxedExpressions({
		drd: {
			propertiesPanel: { parent: dmnProperties.value },
			additionalModules: [DmnPropertiesPanelModule, DmnPropertiesProviderModule, CamundaPropertiesProviderModule, minimapModule, BoxedExpressionsDrillDownModule,
				ItemDefinitionCommandsModule, ...(boxedExpressionEditing ? [BoxedExpressionsReplaceModule] : [])]
		},
		// the type lists of the views offer the data types of the file too
		decisionTable: { additionalModules: [DataTypesModule] },
		literalExpression: { additionalModules: [DataTypesModule] },
		boxedExpression: { additionalModules: [BoxedExpressionsModule, DataTypesModule, ...(boxedExpressionEditing ? [BoxedExpressionsEditingModule] : [])] },
		container: canvas.value,
		moddleExtensions: {
			camunda: camundaModdleDescriptor,
			// reads and writes the model elements DMN 1.4 and 1.5 added, so a file with them can be saved
			...dmnModdleExtensions
		}
	})
	mapDmnVersions(dmnModeler, onDmnImport)

	if (props.xml) {
		const migratedXml = await migrateDiagram(props.xml)
		// Without definitions there is nothing to write back; saving would only fail with "no definitions loaded"
		if (await validate(dmnModeler, migratedXml)) {
			emit('updateIsButtonDisabled', false, props.tabElementIndex)
			_setupDiagramFunctions()
		} else {
			// Nothing to show: say why instead of leaving an empty canvas
			emit('showToastMessage', { isSuccess: false, toastText: 'toastLoadErrorFile', bodyTextAlt: lastImportError?.message ?? '' })
		}
	}

	// None when the import failed
	const activeEditor = dmnModeler.getActiveViewer()

	activeEditor?.on('element.changed', () => {
		_setupDiagramFunctions()
		updateParentWidth()
	})

	// Use commandStack.changed (not element.changed) to detect actual user edits.
	// element.changed and views.changed also fire during initial XML import,
	// causing false-positive dirty state and an unnecessary "unsaved changes" dialog on tab close.
	const subscribedViewers = new Set()
	const subscribeCommandStackToViewer = (viewer) => {
		if (viewer && !subscribedViewers.has(viewer)) {
			// Each view of the DMN, diagram, table or expression, has a command stack of its own
			guardCommandStack(viewer.get('commandStack', false), () => props.readOnly)
			viewer.on('commandStack.changed', () => {
				emit('toggleEnableSave', true, props.tabElementIndex)
				if (autosaveOptions?.enabled && props.tabElement.isSaved && !props.readOnly) autosave.schedule()
			})
			subscribedViewers.add(viewer)
		}
	}
	subscribeCommandStackToViewer(activeEditor)

	// propertiesPanel is only registered on the DRD viewer. A DMN without DMNDI layout
	// causes importXML to leave the decision-table view active, so the initial
	// getActiveViewer() may not be the DRD viewer. Retrieve it safely here and also
	// register the attach/detach listeners lazily via views.changed (same pattern as
	// drdSelectionListenerRegistered below).
	let drdListenersRegistered = false
	const _registerDrdListeners = (viewer) => {
		if (drdListenersRegistered || !viewer) return false
		try { propertiesPanelComponent.value = viewer.get('propertiesPanel') } catch { return false }
		viewer.on('propertiesPanel.detach', async () => {
			isDrdShowing.value = false
			if (!props.isModelerVisible) togglePropertiesPanel(false)
			await nextTick()
			const decisionTableRef = containerModeler.value?.querySelector('.dmn-decision-table-container')
			if (decisionTableRef) observerDecisionTables = createObserver(decisionTableRef)
		})
		viewer.on('propertiesPanel.attach', () => {
			isDrdShowing.value = true
			if (!props.isModelerVisible) togglePropertiesPanel(true)
			observerDecisionTables?.disconnect()
		})
		viewer.on('searchPad.opened', () => { isSearchOpen.value = true })
		viewer.on('searchPad.closed', () => { isSearchOpen.value = false })
		drdListenersRegistered = true
		return true
	}
	// If the initial active view is a decision table (DMN with no DMNDI layout),
	// the DRD viewer isn't available yet — hide the properties panel immediately
	// so it doesn't render as an empty pane. Listeners are registered lazily
	// in views.changed when the user first navigates to the DRD view.
	if (!_registerDrdListeners(activeEditor)) {
		isDrdShowing.value = false
		togglePropertiesPanel(false)
	}

	// Track view changes to update XML and download links
	let drdSelectionListenerRegistered = false
	dmnModeler.on('views.changed', async ({ activeView }) => {
		if (activeView && (activeView.type === 'decisionTable' || activeView.type === 'literalExpression')) {
			const el = activeView.element
			selectedElement.value = { id: el.id, name: el.name || el.id, type: el.$type }
		} else {
			selectedElement.value = null
			const viewer = dmnModeler.getActiveViewer()
			// Register DRD-specific listeners lazily — only once the DRD viewer is first active.
			// propertiesPanel.attach fires during the same views.changed emit, before our listener
			// is in place, so show the panel eagerly on first registration instead of waiting.
			const justRegistered = _registerDrdListeners(viewer)
			if (justRegistered && !props.isModelerVisible) {
				isDrdShowing.value = true
				togglePropertiesPanel(true)
			}
			// Register selection.changed on the DRD viewer once it is available.
			// dmnModeler.get() is not available at the manager level; use getActiveViewer() here.
			if (!drdSelectionListenerRegistered) {
				if (viewer) {
					viewer.get('eventBus').on('selection.changed', ({ newSelection }) => {
						const el = newSelection?.length === 1 ? newSelection[0] : null
						selectedElement.value = (el && el.type !== 'dmn:Definitions')
							? { id: el.id, name: el.businessObject?.name || el.id, type: el.type }
							: null
					})
					drdSelectionListenerRegistered = true
				}
			}
		}
		// Subscribe commandStack.changed to each new active viewer (decision table, literal expression, etc.)
		// so edits in those views are also tracked without false positives on view-switch
		subscribeCommandStackToViewer(dmnModeler.getActiveViewer())
		try {
			const { xml } = await dmnModeler.saveXML({ format: true })
			emit('updateEditorXML', xml, props.tabElementIndex)
			saveXmlAfterUpdate(false, xml, props.tabElementIndex, dmnModeler)
		} catch (err) {
			console.error(err)
		}
	})

	window.addEventListener('resize', updateParentWidth, true)
	window.addEventListener('resize', updateParentHeight, true)
	document.addEventListener('fullscreenchange', onFullscreenChange)
	await nextTick()
	emit('resizeTabNav', canvasWidth.value)
	preventCanvasFocusWhenPopupOpen()
})

onBeforeUnmount(() => {
	autosave.cancel()
	stopFieldGuard?.()
	window.removeEventListener('resize', updateParentWidth, true)
	window.removeEventListener('resize', updateParentHeight, true)
	document.removeEventListener('fullscreenchange', onFullscreenChange)
	if (canvas.value && canvasFocusHandler) {
		canvas.value.removeEventListener('focus', canvasFocusHandler)
	}
	if (observerDecisionTables) observerDecisionTables.disconnect()
})

// Destroy after children unmount so they detach their listeners first (avoids null.off).
onUnmounted(() => {
	dmnModeler?.destroy()
	dmnModeler = null
})

onUpdated(() => {
	updateParentWidth()
	updateParentHeight()
})

watch(() => props.xml, async newValue => {
	if (newValue && dmnModeler) {
		const migratedXml = await migrateDiagram(newValue)
		_validate(migratedXml)
	}
})

watch(() => props.isModelerVisible, async newValue => {
	if (!newValue && dmnModeler) {
		_setupDiagramFunctions()
		if (isDrdShowing.value && propertiesPanelComponent.value) {
			await nextTick()
			propertiesPanelComponent.value.attachTo(dmnProperties.value)
			togglePropertiesPanel(true)
		}
	}
	updateParentWidth()
})

watch(() => props.isActiveTab, async newValue => {
	if (newValue && propertiesPanelComponent.value) {
		// Only the diagram has a properties panel; attaching it on a decision table would bring
		// the diagram's canvas controls back over the table
		if (dmnModeler?.getActiveView()?.type === 'drd') propertiesPanelComponent.value.attachTo(dmnProperties.value)
		await nextTick()
		emit('resizeTabNav', resDiv.value?._changeWidth() ?? canvasWidth.value)
	} else if (propertiesPanelComponent.value) {
		propertiesPanelComponent.value.detach()
	}
})

const styleCanvas = computed(() => ({ width: `${canvasWidth.value}px !important` }))

const _setupDiagramFunctions = debounce(async () => {
	try {
		const { xml } = await dmnModeler.saveXML({ format: true })
		emit('updateEditorXML', xml, props.tabElementIndex)
		saveXmlAfterUpdate(false, xml, props.tabElementIndex, dmnModeler.getActiveViewer())
	} catch (err) {
		console.error('Error saving DMN XML:', err)
	}
}, 5)

const preventCanvasFocusWhenPopupOpen = () => {
	const canvasElement = canvas.value
	if (!canvasElement) return

	// Override the DOM element's focus method to prevent focus when DMN popups are open
	const originalFocus = canvasElement.focus
	canvasElement.focus = (...args) => {
		const hasOpenPopup = document.querySelector('.dms-select-options, .options, .type-ref-edit-select')
		if (!hasOpenPopup) {
			return originalFocus.apply(canvasElement, args)
		}
	}

	// Prevent canvas focus events when DMN popups are open
	canvasFocusHandler = (e) => {
		const hasOpenPopup = document.querySelector('.dms-select-options, .options, .type-ref-edit-select')
		if (hasOpenPopup) {
			e.preventDefault()
			e.stopPropagation()
			canvasElement.blur()
			return false
		}
	}
	canvasElement.addEventListener('focus', canvasFocusHandler)
}

const createObserver = divToObserve => {
	if (!divToObserve) return
	const config = { attributes: false, childList: true, subtree: true }
	const callback = mutationsList => {
		for (const mutation of mutationsList) {
			if (mutation.type === 'childList' || mutation.type === 'attributes') {
				_setupDiagramFunctions()
				emit('toggleEnableSave', true, props.tabElementIndex)
			}
		}
	}
	const observer = new MutationObserver(callback)
	observer.observe(divToObserve, config)
	return observer
}


const _saveDiagram = (isAutosave = false) => saveDecisionTable(dmnModeler, props.tabElement.type, isAutosave)

const _saveXmlAfterUpdate = (isBpmn, updatedXml, tabElementIndex) => {
	saveXmlAfterUpdate(false, updatedXml, tabElementIndex, dmnModeler)
}

const _validate = (xml) => validate(dmnModeler, xml)

const _getTagValueFromXml = (tagName, attribute) => getTagValueFromXml(props.xml, tagName, attribute)

const togglePropertiesPanel = value => {
	isPropertyPanelVisible.value = value
	if (!value) {
		resDiv.value?._resetPropertiesPanelWidth()
		canvasWidth.value = containerModeler.value?.parentNode.clientWidth ?? parentWidth.value
		return
	}
	if (!props.isModelerVisible) {
		resDiv.value?._restorePropertiesPanelWidth()
		updateParentWidth()
	}
}

const changeHeight = value => { canvasHeight.value = value }

const focusLost = () => monacoEditorConsole.value?.focusLost()

const _getCommandStack = () => dmnModeler?.getActiveViewer()?.get('commandStack')

const _undo = () => _getCommandStack()?.undo()

const _redo = () => _getCommandStack()?.redo()

defineExpose({
	_validate,
	_saveXmlAfterUpdate,
	_saveDiagram,
	_getTagValueFromXml,
	togglePropertiesPanel,
	toggleConsole,
	isConsolePanelShowing,
	isConsoleOpen,
	addLineWithErrorToConsole,
	_undo,
	_redo,
})
</script>

<style scoped>
:deep(.djs-minimap .toggle) {
  display: none;
}
:deep(.dmn-definitions) {
  display: none !important;
}
:deep(.dmn-decision-table-container .allowed-values-edit .placeholder) {
  color: #b9bcc6;
  cursor: auto;
  opacity: 1;
  background: transparent;
}
:deep(.dmn-decision-table-container [contenteditable="true"]) {
  cursor: text !important;
  -webkit-user-select: text !important;
  -moz-user-select: text !important;
  user-select: text !important;
  opacity: 1;
  background: transparent;
}
:deep(.dmn-decision-table-container [contenteditable="true"]:focus) {
  outline: none !important;
  box-shadow: inset 0 -2px 0 0 rgba(0,0,0,0.06);
}
/* dmn-js-shared renders the same .bjs-powered-by badge as bpmn-js (both with
   position: absolute; bottom: 15px; right: 15px inline) — nudge it flush to the
   corner to match BpmnModeler.vue's override. */
:deep(.bjs-powered-by) {
  bottom: 1.125rem !important;
  right: 0rem !important;
}
</style>
