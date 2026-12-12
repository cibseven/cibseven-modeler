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
    <div>
        <div class="d-flex">
            <ul class="nav nav-tabs" role="tablist" style="flex-wrap: nowrap; min-width: 0; overflow: hidden" ref="tabNav">
                <TabNavItem spanIconClass="mdi mdi-24px mdi-text-box-search-outline" :isDashboard="true"
                    @switchTabFromTabNavItem="switchTabFromTabNavItem" navId="dashboard" :activeTab="props.activeTab"
                    name="dashboard" :index="-1" @selectedTab="selectedTab">
                </TabNavItem>
                <TabNavItem @switchTabFromTabNavItem="switchTabFromTabNavItem"
                    :isSaved="props.tabNavList[index].isSaved" :maxTabItemWidth="maxTabItemWidth"
                    :tabNavList="props.tabNavList[index]" :editorXML="editorXML[index]"
                    v-on:keydown.ctrl.s="(e) => saveWithKeyboard(e, navItem.name, index)" :activeTab="props.activeTab"
                    @openDiagram="openDiagram" @selectedTab="selectedTab" v-for="(navItem, index) in props.tabNavList"
                    :key="navItem.keyOfTabNav" :processkey="navItem.key" :id="navItem.name" :navId="navItem.id"
                    :name="navItem.name" :index="index" @removeSelectedTab="removeSelectedTab" @showModalMessage="showModal"
                    @showToastMessage="showToastMessageFromItem" :ref="(el) => (tabNavItem[index] = el)"
                    :keyOfTabNav="navItem.keyOfTabNav" :isVisible="isVisibleTab[index]">
                </TabNavItem>
            </ul>
            <ul v-if="isVisibleTabDropdown && tabNavList.length > 0" class="nav nav-tabs flex-shrink-0 mb-0">
                <li class="nav-item dropdown tab-dropdown">
                    <a class="nav-link dropdown-toggle" data-bs-toggle="dropdown" href="#" role="button"
                        style="height: 40px; border-color: #CCD7E4;" aria-expanded="false"><span class="visually-hidden">{{ $t('buttons.moreTabs') }}</span></a>
                    <ul class="dropdown-menu" role="menu">
                        <li v-for="(navItem, index) in hiddenItems" :key="navItem.id" role="none" class="d-flex align-items-center">
                            <a class="dropdown-item d-flex align-items-center gap-2" href="#" role="menuitem" @click.prevent="selectHiddenTab(index)"
                                @mousedown.middle.prevent @auxclick.middle.stop.prevent="closeHiddenTab(index)">
                                <span v-if="hasUnsavedChanges(navItem)" class="mdi mdi-18px mdi-circle-medium text-warning" :title="$t('tabs.unsavedChanges')" :aria-label="$t('tabs.unsavedChanges')"></span>
                                {{ navItem.name !== 'undefined' && navItem.name !== '' ? navItem.name : '(' + navItem.key + ')'
                                }}
                            </a>
                            <!-- Sibling of the item, and click.stop, so closing does not select the tab or dismiss the menu -->
                            <button type="button" role="menuitem" class="btn btn-sm btn-link text-muted px-2 py-0 lh-1 flex-shrink-0"
                                :title="$t('buttons.close')" :aria-label="$t('buttons.closeTab', { name: hiddenTabLabel(navItem) })"
                                @click.stop.prevent="closeHiddenTab(index)">
                                <span class="mdi mdi-close mdi-18px" aria-hidden="true"></span>
                            </button>
                        </li>
                    </ul>
                </li>
            </ul>
            <!-- Filler pushes the close-all button to the right edge and keeps the bottom border running -->
            <div class="flex-grow-1 border-bottom"></div>
            <div v-if="props.tabNavList.length > 0" class="d-flex align-items-center px-3 border-bottom flex-shrink-0">
                <button type="button" class="btn btn-sm btn-link text-muted p-0 lh-1"
                    :title="$t('buttons.closeAllTabs')" :aria-label="$t('buttons.closeAllTabs')" @click="handleCloseAll">
                    <span class="mdi mdi-close-box-multiple-outline mdi-18px" aria-hidden="true"></span>
                </button>
            </div>
        </div>
        <ConfirmModal :showModal="showModalAcceptCancelMessage" :title="modalCloseNotSavedText.title"
            type="closeTab" :body="modalCloseNotSavedText.body" @hideModal="hideModal"
            :acceptLabel="modalCloseNotSavedText.acceptLabel"
            :functionAfterAccepting="removeSelectedTabFromModal">
        </ConfirmModal>
        <ConfirmModal :showModal="showCloseAllModal" type="closeAll"
            :title="$t('tabs.closeAllTitle')" :body="$t('tabs.closeAllBody')"
            :acceptLabel="$t('buttons.discardChanges')"
            :functionAfterAccepting="confirmCloseAll"
            @hideModal="showCloseAllModal = false"
            @resetVariablesForModalAcceptCancelMessage="showCloseAllModal = false">
        </ConfirmModal>
    </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { ref, watch, onMounted, nextTick, computed } from 'vue'
//components
import TabNavItem from '../layout/TabNavItem.vue'
import ConfirmModal from '../modals/ConfirmModal.vue'
import { hasUnsavedChanges } from '../../utils/unsavedChanges.js'

const { t } = useI18n()

const tabNav = ref(null)
const props = defineProps({
    tabNavWidth: Number,
    tabNavList: Array,
    activeTab: Number,
    editorXML: Object
})
const emit = defineEmits([
    'orderTabNavListHiddenTab',
    'resizeTabNav',
    'showToastMessage',
    'removeSelectedTabFromModal',
    'removeSelectedTab',
    'saveWithKeyboardFromTab',
    'openDiagramFromNavTab',
    'selectedTab',
    'switchTabFromTabNav',
    'closeAllTabs'
])
const showModalAcceptCancelMessage = ref(false)
const showCloseAllModal = ref(false)
const tabIndex = ref(null)
const hasUnsavedTabs = computed(() => props.tabNavList.some(hasUnsavedChanges))
const tabNavItem = ref({})
const hiddenItems = ref([])
const isVisibleTab = ref([])
const isVisibleTabDropdown = ref(true) // to hide the dropdown button when tabs dont fit
const sizeOfTabItems = ref([])
const maxTabItemWidth = 150
onMounted(async () => {
    await nextTick()
    tabsVisibleAndCalculate()
})

const modalCloseNotSavedText = computed(() => {
    const idx = tabIndex.value
    if (idx !== null && idx >= 0 && props.tabNavList[idx]) {
        return { title: t('modalCloseNotSaved.title', {
            item: t(`items.${props.tabNavList[idx].type}`)
        } ), body: t('modalCloseNotSaved.body', {
            item: t(`items.${props.tabNavList[idx].type}`)
        } ), acceptLabel: t('buttons.discardChanges') }
    }
    return { title: '', body: '', acceptLabel: '' }
})

watch(() => props.tabNavList.length,
    async () => {
        await nextTick()
        tabsVisibleAndCalculate()
    }
)

watch(() => props.tabNavWidth,() => {
        _calculateTabsVisible()
    }
)

const selectHiddenTab = index => emit('orderTabNavListHiddenTab', hiddenItems.value.length - index)

const hiddenTabLabel = navItem => navItem.name !== 'undefined' && navItem.name !== '' ? navItem.name : `(${navItem.key})`

// hiddenItems holds the tail of tabNavList, so its own index maps back by the offset of that tail.
const closeHiddenTab = index => {
    const tabElementIndex = props.tabNavList.length - hiddenItems.value.length + index
    tabNavItem.value[tabElementIndex]?.closeTab()
}

const tabsVisibleAndCalculate = () => {
    const availableWidth = tabNav.value?.parentElement?.offsetWidth ?? props.tabNavWidth

    const dashboardTabWidth = document.querySelector('.dashboard').offsetWidth ?? 60
    const tabs = document.querySelectorAll('.calculated-tab')

    const visibleTabs = []
    let sumSizeTabs = dashboardTabWidth + 50  // size of dashboard tab
    const sumOfTabsSizaArr = []
    for (let i = 0; i < props.tabNavList.length; i++) {
        sumSizeTabs += tabs[i]?.offsetWidth ?? maxTabItemWidth + 20 // if the tab is hidden set space to maxwidth plus a margin
        if (sumSizeTabs >= availableWidth) {
            isVisibleTabDropdown.value = true
            visibleTabs.push(false)
            sumOfTabsSizaArr.push(sumSizeTabs)
        } else {

            sumOfTabsSizaArr.push(sumSizeTabs)
            isVisibleTabDropdown.value = false
            visibleTabs.push(true)
        }
    }
    sizeOfTabItems.value = sumOfTabsSizaArr
    isVisibleTab.value = visibleTabs
    _calculateTabsVisible()
}

const showModal = tabElementIndex => {
    showModalAcceptCancelMessage.value = true
    tabIndex.value = tabElementIndex
}
const hideModal = () => showModalAcceptCancelMessage.value = false

const removeSelectedTabFromModal = () => emit('removeSelectedTabFromModal', tabIndex.value)

const removeSelectedTab = tabElementIndex => emit('removeSelectedTab', tabElementIndex)

const handleCloseAll = () => {
    if (hasUnsavedTabs.value) {
        showCloseAllModal.value = true
    } else {
        emit('closeAllTabs')
    }
}

const confirmCloseAll = () => emit('closeAllTabs')

const selectedTab = index => {
    emit('selectedTab', index)
    emit('resizeTabNav', props.tabNavWidth)
}

const showToastMessageFromItem = toastInformation => emit('showToastMessage', toastInformation)

const saveWithKeyboard = (e, tabElementName, tabElementIndex) => emit('saveWithKeyboardFromTab', e, tabElementName, tabElementIndex)

const openDiagram = (selectedProcess, tabElementIndex) => emit('openDiagramFromNavTab', selectedProcess, tabElementIndex)

const switchTabFromTabNavItem = selectedTabIndex => emit('switchTabFromTabNav', selectedTabIndex)

const selectTab = index => {
    tabNavItem.value[index].selectBySimulateClick()
}

const _calculateTabsVisible = () => {
    const availableWidth = tabNav.value?.parentElement?.offsetWidth ?? props.tabNavWidth
    let maxTabs = 0
    const visibleTabs = []
    for (let i = 0; i < sizeOfTabItems.value.length; i++) {
        if (sizeOfTabItems.value[i] >= availableWidth) {
            isVisibleTabDropdown.value = true
            visibleTabs.push(false)
        } else {
            isVisibleTabDropdown.value = false
            visibleTabs.push(true)
            maxTabs++
        }
    }
    hiddenItems.value = [...props.tabNavList].splice(maxTabs, props.tabNavList.length)
    isVisibleTab.value = visibleTabs
    
}

defineExpose({
    _calculateTabsVisible,
    selectTab
})
</script>
