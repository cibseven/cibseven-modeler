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
    <div class="d-flex flex-wrap flex-row-reverse m-0 px-1 justify-content-end align-items-center"
        style="z-index: 11;" >
        <!-- Right section: save, deploy, download as svg, normal download -->
        <!-- v-if throughout: d-flex sets display !important, which a v-show cannot override -->
        <div v-if="!props.isButtonDisabled" class="btn-menu d-flex align-items-center mx-1">
            <a @click="canBeDownloaded" :href="downloadLink" :download="downloadName" :name="downloadName"
                :title="$t('buttons.downloadDiagram')" :aria-label="$t('buttons.downloadDiagram')"
                class="btn btn-outline-light border-0 btn-sm">
                <span class="mdi mdi-24px mdi-download" aria-hidden="true"></span>
            </a>
        </div>
        <template v-if="!props.isButtonDisabled && extraDownloadLinks?.[props.tabElementIndex]">
            <div v-for="(link, i) in extraDownloadLinks[props.tabElementIndex]" :key="i"
                class="btn-menu d-flex align-items-center mx-1">
                <a @click="canBeDownloaded"
                    :href="link.href"
                    :download="link.download"
                    :title="$t(link.titleKey)"
                    :aria-label="$t(link.titleKey)"
                    class="btn btn-outline-light border-0 btn-sm"
                    :class="{ disabled: link.disabled }">
                    <span :class="`mdi mdi-24px ${link.icon}`" aria-hidden="true"></span>
                </a>
            </div>
        </template>
        <div v-if="props.readOnly" class="btn-menu d-flex align-items-center mx-1 px-2 small text-light read-only-badge"
            role="note" :title="$t('readOnlyNotice')">
            <span class="mdi mdi-18px mdi-eye-outline me-1" aria-hidden="true"></span>{{ $t('readOnlyBadge') }}
            <span class="visually-hidden">{{ $t('readOnlyNotice') }}</span>
        </div>
        <div v-if="!props.readOnly && !props.isButtonDisabled && modelProperties[props.tabElement.type].canDeploy" class="btn-menu d-flex align-items-center mx-1">
            <button type="button"
                class="btn btn-outline-light border-0 btn-sm"
                @click="canDeploy" aria-haspopup="true"
                aria-expanded="false" :title="$t('buttons.deploy')" :aria-label="$t('buttons.deploy')">
                <span class="mdi mdi-24px mdi-rocket" aria-hidden="true"></span>
            </button>
        </div>
        <div v-if="!props.readOnly && !props.isButtonDisabled" class="btn-menu d-flex align-items-center mx-1">
            <!-- A disabled button lets the hover through (Bootstrap: pointer-events none), so the group carries its title too -->
            <div class="btn-group" :title="saveTitle">
                <button type="button"
                    class="btn btn-outline-light border-0 btn-sm rounded save-diagram"
                    :title="saveTitle"
                    :aria-label="saveTitle"
                    :aria-busy="isSaving"
                    :disabled="!hasChanges || isSaving" @click="_saveDiagram">
                    <span class="mdi mdi-24px" :class="saveIcon" aria-hidden="true"></span>
                </button>
                <!-- What saving offers beyond the button, e.g. autosave, comes from the host as a menu -->
                <template v-if="AutosaveToggleComponent">
                    <button type="button"
                        class="btn btn-outline-light border-0 btn-sm rounded px-0"
                        data-bs-toggle="dropdown" aria-expanded="false"
                        :title="$t('buttons.saveOptions')" :aria-label="$t('buttons.saveOptions')">
                        <span class="mdi mdi-18px mdi-chevron-down" aria-hidden="true"></span>
                    </button>
                    <div class="dropdown-menu">
                        <component
                            :is="AutosaveToggleComponent"
                            :tab-element="props.tabElement"
                            :is-saving="isSaving"
                        />
                    </div>
                </template>
            </div>
        </div>

        <div class="btn-menu menu-divider vr mx-2 opacity-100 align-self-center" aria-hidden="true"></div>

        <!-- Undo/Redo buttons -->
        <div class="btn-menu d-flex align-items-center mx-1" v-if="!props.isButtonDisabled">
            <button type="button"
                class="btn btn-outline-light border-0 btn-sm"
                :title="`${$t('buttons.redo')} (Ctrl+Y)`"
                :aria-label="`${$t('buttons.redo')} (Ctrl+Y)`"
                @click="performRedo">
                <span class="mdi mdi-24px mdi-redo-variant" aria-hidden="true"></span>
            </button>
        </div>
        <div class="btn-menu d-flex align-items-center mx-1" v-if="!props.isButtonDisabled">
            <button type="button"
                class="btn btn-outline-light border-0 btn-sm"
                :title="`${$t('buttons.undo')} (Ctrl+Z)`"
                :aria-label="`${$t('buttons.undo')} (Ctrl+Z)`"
                @click="performUndo">
                <span class="mdi mdi-24px mdi-undo-variant" aria-hidden="true"></span>
            </button>
        </div>

        <div class="btn-menu menu-divider vr mx-2 opacity-100 align-self-center" aria-hidden="true"></div>

        <!-- Left section: filters, xml, console -->
        <div
            v-if="BpmnFilterButtonComponent && isBpmnTab && !props.isButtonDisabled"
            class="btn-menu d-flex align-items-center mx-1"
        >
            <component
                :is="BpmnFilterButtonComponent"
                :container="props.modeler?.getContainerElement?.()"
                :filter-bpmn="config.modeler?.filterBpmn"
                :tab-element-id="props.tabElement.id"
                :get-bpmn-modeler="() => props.modeler?.getBpmnModeler?.()"
                classesOn="mdi mdi-24px mdi-filter-outline"
                classesOff="mdi mdi-24px mdi-filter"
            />
        </div>
        <div v-if="!props.isButtonDisabled" class="btn-menu d-flex align-items-center mx-1">
            <button type="button"
                class="btn btn-outline-light border-0 btn-sm"
                :class="{ active: props.tabElement.isEditorVisible }"
                :title="props.tabElement.isEditorVisible ? $t('buttons.viewDiagram') : $t('buttons.viewXml')"
                :aria-label="props.tabElement.isEditorVisible ? $t('buttons.viewDiagram') : $t('buttons.viewXml')"
                :aria-pressed="props.tabElement.isEditorVisible"
                @click="toggleVisibilityEditor">
                <span class="mdi mdi-24px"
                    :class="{ 'mdi-xml': !tabElement.isEditorVisible, 'mdi-map': props.tabElement.isEditorVisible }" aria-hidden="true"></span>
            </button>
        </div>
        <div class="btn-menu d-flex align-items-center mx-1" v-if="modelProperties[props.tabElement.type].canOpenConsole">
            <button type="button"
                class="btn btn-outline-light border-0 btn-sm position-relative"
                :class="{ active: props.consoleOpen }"
                :title="$t('buttons.console')"
                :aria-label="$t('buttons.console')"
                :disabled="props.tabElement.isEditorVisible" :aria-expanded="consoleOpen" @click="openConsole">
                <span class="mdi mdi-24px mdi-console" aria-hidden="true"></span>
                <span
                    v-if="hasConsoleNotification"
                    class="position-absolute end-0 bottom-0 m-1 bg-danger rounded-circle"
                    style="width: 7px; height: 7px"
                ></span>
            </button>
        </div>
        <!-- A disabled button gets no mouse events, so its wrapper carries the title -->
        <div class="link-to-project btn-menu d-flex align-items-center mx-1" v-if="canLinkDiagram" :title="linkToProjectTitle">
            <button type="button"
                class="btn btn-outline-light border-0 btn-sm position-relative"
                :aria-label="linkToProjectTitle"
                :disabled="!props.tabElement.isSaved" @click="linkToProject">
                <span class="mdi mdi-24px mdi-vector-link" aria-hidden="true"></span>
            </button>
        </div>
        <div v-if="isOutdatedTemplateWarning" class="btn-menu d-flex align-items-center mx-1">
            <button type="button"
                class="btn btn-outline-light border-0 btn-sm opacity-100"
                @click="toggleVisibilityOutdatedTemplates"
                :title="$t('buttons.outdatedTemplates')"
                :aria-label="$t('buttons.outdatedTemplates')"
                :disabled="props.tabElement.isEditorVisible">
                <span class="mdi mdi-24px mdi-exclamation" aria-hidden="true"></span>
            </button>
        </div>
    </div>
</template>

<script setup>

import { ref, inject, onMounted, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { DIAGRAM_TYPE, DIAGRAM_FILE_EXT } from '../constants/diagramTypes.js'
import { hasUnsavedChanges } from '../utils/unsavedChanges.js'

const { t } = useI18n()

const props = defineProps({ 
    tabElementIndex: Number, 
    tabNavList: Object, 
    canSave: { type: Boolean, default: false }, 
    tabNavListXml: String, 
    isXmlValidated: { type: Object, default: () => ({ validation: false, text: '' }) }, 
    modeler: { type: Object, default: null }, 
    tabElement: { type: Object, required: true }, 
    isButtonDisabled: { type: Boolean, required: true, default: false },
    consoleOpen: { type: Boolean, default: false },
    // A viewer of the project can neither save nor deploy the model
    readOnly: { type: Boolean, default: false },
    width: Number
    }
)
const extraDownloadLinks = inject('extraDownloadLinks', null)
const BpmnFilterButtonComponent = inject('bpmnFilterButtonComponent', null)
const AutosaveToggleComponent = inject('autosaveToggleComponent', null)
const autosaveOptions = inject('autosaveOptions', null)
const config = inject('config', {})
const announce = inject('announce', () => {})
// How a diagram is linked to a project is up to the host; without the hook there is no button
const linkDiagramHook = inject('linkDiagramHook', null)
const isBpmnTab = computed(() => props.tabElement.type.startsWith('bpmn'))
// canSave comes as a prop, which holds the tab's canSave
const hasChanges = computed(() => hasUnsavedChanges({ ...props.tabElement, canSave: props.canSave }))
const emit = defineEmits([
    'toggleOutdatedTemplateModal', 
    'openDiagram', 
    'toggleEditor', 
    'showToastMessage', 
    'toggleEnableSave', 
    'toggleModal',
    'toggleConsole',
    'linkDiagram'
])
const isOutdatedTemplateWarning = ref(false)

const isSaving = ref(false)
// The save button tells whether autosave is on, so the state shows without opening the menu
const saveIcon = computed(() => {
    if (isSaving.value) return 'mdi-loading mdi-spin'
    return autosaveOptions?.enabled ? 'mdi-content-save-check-outline' : 'mdi-content-save-outline'
})
const saveTitle = computed(() => {
    if (!AutosaveToggleComponent || !autosaveOptions) return t('buttons.saveDiagram')
    return `${t('buttons.saveDiagram')} – ${t(autosaveOptions.enabled ? 'buttons.autosaveOn' : 'buttons.autosaveOff')}`
})

const downloadName = ref()
const downloadLink = ref('#')
const containerWidth = ref(0)
const hasConsoleNotification = ref(false)
const haslinkToProject = ref(false)
// A form is no diagram. The button stays disabled until the first save: a new diagram only has a temporary ID.
const canLinkDiagram = computed(() =>
    !!linkDiagramHook && haslinkToProject.value && !!props.tabElement.id && props.tabElement.type !== DIAGRAM_TYPE.FORM)
// While it is disabled, it says why
const linkToProjectTitle = computed(() =>
    t(props.tabElement.isSaved ? 'buttons.linkToProject' : 'buttons.linkToProjectUnsaved'))

const modelProperties = {
    [DIAGRAM_TYPE.DMN]: {
        fileExtension: DIAGRAM_FILE_EXT[DIAGRAM_TYPE.DMN],
        canDeploy: true,
        canOpenConsole: true,
    },
    [DIAGRAM_TYPE.BPMN_C7]: {
        fileExtension: DIAGRAM_FILE_EXT[DIAGRAM_TYPE.BPMN_C7],
        canDeploy: true,
        canOpenConsole: true,
    },
    [DIAGRAM_TYPE.FORM]: {
        fileExtension: DIAGRAM_FILE_EXT[DIAGRAM_TYPE.FORM],
        canDeploy: true,
        canOpenConsole: false,
    },
}

onMounted(() => {
    const hash = globalThis.location.hash
    const queryString = hash.includes('?') ? hash.split('?')[1] : ''

    const params = Object.fromEntries(new URLSearchParams(queryString))
    if (params.linkToProject === 'true') {
        haslinkToProject.value = true
    }
})

//prevents or allows the download of the bpmn file
const canBeDownloaded = async e => {
    let fileNameFromProcessId
    if (props.tabElement.type === DIAGRAM_TYPE.DMN) {
        fileNameFromProcessId = await _getTagValueFromXml('definitions', 'id')
    }
    else if (props.tabElement.type.startsWith('bpmn')) {
         fileNameFromProcessId = _downloadFileWithProcessId('bpmn:collaboration')
         if (!fileNameFromProcessId) fileNameFromProcessId = _downloadFileWithProcessId('bpmn2:collaboration')
         if (!fileNameFromProcessId) fileNameFromProcessId = _downloadFileWithProcessId('bpmn:process')
    }
    else if (props.tabElement.type === DIAGRAM_TYPE.FORM) { 
        fileNameFromProcessId = await props.modeler.getFormId()
    }
    else {
        fileNameFromProcessId = props.tabElement.key    }

    if (!fileNameFromProcessId || !props.isXmlValidated.validation) {
        e.preventDefault()
        emit('showToastMessage', { isSuccess: false, toastText: 'toastCantDownloadFailValidationXml', bodyTextAlt: props.isXmlValidated.text }) // to pass the text of the error to the toast
        return
    }
    downloadName.value = fileNameFromProcessId + modelProperties[props.tabElement.type].fileExtension
}

const toggleVisibilityEditor = () => {
    if (!props.isXmlValidated.validation) {
        emit('showToastMessage', { isSuccess: false, toastText: 'toastCantViewModelerFailValidationXml', bodyTextAlt: props.isXmlValidated.text })
        return
    }
    emit('toggleEditor', props.tabElementIndex)
}

// toggles the visibility of the property in argument
const toggleVisibilityOutdatedTemplates = () => emit('toggleOutdatedTemplateModal', true)

const canDeploy = e => {
    if (!props.isXmlValidated.validation) {
        e.preventDefault()
        emit('showToastMessage', { isSuccess: false, toastText: 'toastCantDeployFailValidationXml', bodyTextAlt: props.isXmlValidated.text }) // to pass the text of the error to the toast
        return
    }
    emit('toggleModal', true)
}

const linkToProject = () => {
    const diagram = { key: props.tabElement.key, id: props.tabElement.id }
    emit('linkDiagram', diagram)
    linkDiagramHook(diagram)
}

const openConsole = () => {
    const next = !props.consoleOpen
    emit('toggleConsole', props.tabElementIndex, next)
    showConsoleNotification(false)
}

const changeWidth = value => {
    containerWidth.value = value
}

const _saveDiagram = async () => {
    if (props.readOnly) return // also Ctrl+S, which comes here rather than through the button
    if (isSaving.value) return // prevent re-entry (e.g. rapid Ctrl+S)
    if (!hasChanges.value) return // only saves if button is enabled
    if (!props.isXmlValidated.validation) {
        emit('showToastMessage', { isSuccess: false, toastText: 'toastCantSaveFailValidationXml', bodyTextAlt: props.isXmlValidated.text }) // to pass the text of the error to the toast
        return
    }
    //only is the xml is validated
    isSaving.value = true
    announce(t('a11y.saving'))
    try {
        await props.modeler._saveDiagram()
    } finally {
        // Keep the saving state briefly after completion to block rapid re-triggering
        // (e.g. two quick Ctrl+S presses where the first save finishes before the second fires)
        setTimeout(() => { isSaving.value = false }, 1000)
    }
}

const _toggleOutDatedTemplateBtn = comp => isOutdatedTemplateWarning.value = comp



const _getTagValueFromXml = (mainTag, valueTag) => props.modeler._getTagValueFromXml(mainTag, valueTag)

const _downloadFileWithProcessId = type => {
    try {
        return props.modeler._getElementRegistryFromModeler(type) // same method name in bpmnmodeler and dmnmodeler
    } catch (error) {

        emit('showToastMessage', { isSuccess: false, toastText: 'toastLoadErrorFile' })
        console.error(error)
        return null
    }
}

const _updateDownloadFile = (downloadLinkValue, downloadNameValue) => {
    downloadLink.value = downloadLinkValue
    downloadName.value = downloadNameValue
}

const showConsoleNotification = value => hasConsoleNotification.value = value

const performUndo = () => props.modeler?._undo?.()

const performRedo = () => props.modeler?._redo?.()

defineExpose({ _toggleOutDatedTemplateBtn, _saveDiagram, _updateDownloadFile, changeWidth, showConsoleNotification })
</script>
