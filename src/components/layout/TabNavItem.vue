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
    <div class="m-0 p-0">
        <div v-if="props.isDashboard" class="nav-item bg-light dashboard" role="none" @keyup.enter.stop="selectTab" @click.stop="selectTab">
            <div ref="tabItem" id="dashboard-tab"
                style="height: 41px;" :class="{ 'active': props.activeTab === props.index }" role="tab"
                class="nav-link dashboard nav-icon d-flex align-items-center" aria-labelledby="dashboard-tab" aria-controls="dashboard-tab-pane"
                tabindex="0" :aria-selected="props.activeTab === props.index">
                    <span :class="props.spanIconClass" aria-hidden="true"></span>
            </div>

        </div>
        <div v-if="!props.isDashboard && props.isVisible" class="nav-item d-inline-flex align-items-center">
            <div class="nav-link nav-icon d-inline-flex p-0 calculated-tab"
                :class="{ 'active': props.activeTab === props.index }"
                @mousedown.middle.prevent
                @auxclick.middle="checkIfProcessIsSaved">
                <div ref="tabItem" :id="`process${props.keyOfTabNav}-tab`" @keyup.enter.stop="selectTab" @click.stop="selectTab" :title="tabTooltip"
                    class="ps-3 text-truncate align-middle" :style="{ maxWidth: props.maxTabItemWidth + 'px' }" style="line-height: 38px; height: 39px;"
                    role="tab"
                    :aria-labelledby="`process${props.keyOfTabNav}-tab`"
                    :aria-controls="`process${props.keyOfTabNav}-tab-pane`" tabindex="0"
                    :aria-selected="props.activeTab === props.index">
                    {{ tabTitle }}
                </div>
                <span v-if="hasUnsavedChanges(props.tabNavList)" class="unsaved-dot bg-warning rounded-circle align-self-center flex-shrink-0 ms-2" role="img" :title="$t('tabs.unsavedChanges')" :aria-label="$t('tabs.unsavedChanges')"></span>
                <div class="d-flex align-items-center">
                    <span class="mdi mdi-close ms-2 float-end px-2" role="button" :aria-label="$t('buttons.close')" style="cursor: pointer;" tabindex="0"
                    @keyup.enter="checkIfProcessIsSaved"  @click.stop="checkIfProcessIsSaved"></span>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, inject, ref } from 'vue'
import { hasUnsavedChanges } from '../../utils/unsavedChanges.js'

const tabItem = ref(null)
const closeSessionHook = inject('closeSessionHook', null)
const closeFormSessionHook = inject('closeFormSessionHook', null)
const folderPathFor = inject('folderPathFor', null)
const props = defineProps({
    id: { type: String },
    tabNavList: Object,
    isVisible: { type: Boolean, default: true },
    isSaved: { type: Boolean, default: false },
    isDashboard: { type: Boolean, default: false },
    spanIconClass: String, processkey: String, name: String, activeTab: { type: Number }, navId: String, index: Number, active: Boolean,
    editorXML: String,
    keyOfTabNav: String,
    maxTabItemWidth: Number,
})

const emit = defineEmits(['showModalMessage',
    'showToastMessage',
    'removeSelectedTab',
    'openDiagram',
    'selectedTab',
    'switchTabFromTabNavItem',
])

const tabTitle = computed(() => {
    return props.name !== 'undefined' && props.name !== '' 
        ? `${props.name}.${props.tabNavList.type.startsWith('bpmn') ? 'bpmn' : props.tabNavList.type}` 
        : `${props.processkey}.${props.tabNavList.type.startsWith('bpmn') ? 'bpmn' : props.tabNavList.type}`
})

// The label is cut to the width of the tab and says nothing about where the model is kept
const tabTooltip = computed(() => {
    const path = props.tabNavList.folderId ? folderPathFor?.(props.tabNavList.folderId) : null
    return path ? `${path} / ${tabTitle.value}` : tabTitle.value
})

// Also called from TabNav for tabs sitting in the overflow dropdown.
const closeTab = () => {
    if (hasUnsavedChanges(props.tabNavList) && props.index > -1) // the process has unsaved changes
    {
        emit('showModalMessage', props.index)
        return
    }
    removeSelectedTab() // if the process has been saved it will close the tab without displaying the modal
}

const checkIfProcessIsSaved = e => {
    e.stopPropagation()
    closeTab()
}

const selectBySimulateClick = () => {
    tabItem.value.click()
}

const removeSelectedTab = async() => {
    try {
        if (props.tabNavList.type !== 'form') {
            if (closeSessionHook) await closeSessionHook(props.tabNavList.sessionId, props.tabNavList.type)
        } else {
            if (closeFormSessionHook) await closeFormSessionHook(props.tabNavList.sessionId, props.tabNavList.type)
        }
    } catch (error) {
        console.error(error)
    } finally {
        if (props.index >= 0) emit('removeSelectedTab', props.index)
    }
 
}

const selectTab = (e) => {
    e.preventDefault()
    emit('switchTabFromTabNavItem', props.index)
}

defineExpose({
    selectBySimulateClick,
    closeTab
})
</script>

<style scoped>
.nav-link.active {
    border-left: none !important;
    border-bottom: 2px solid var(--bs-light) !important;
    cursor: pointer;
    font-weight: 500;
}

.dashboard.active {
    border-bottom: 2px solid var(--bs-light) !important;
    cursor: pointer;
}

.dashboard {
    background-color: white !important;
}

/* No top border: the header above already draws that line */
.nav-link {
    border-color: transparent var(--bs-border-color) var(--bs-border-color) var(--bs-border-color) !important;
    cursor: pointer !important;
}

.nav-icon:not(.active) {
    background-color: var(--bs-white);
    color: var(--bs-gray-700);
}

.nav-icon.active {
    background-color: var(--bs-light) !important;
    color: var(--bs-dark);
}

.unsaved-dot {
    width: 0.625rem;
    height: 0.625rem;
}

.btn-close:hover {
    color: var(--bs-primary) !important;
}
</style>
