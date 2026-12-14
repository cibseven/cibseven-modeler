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
    <div class="modal fade" ref="modalAcceptCancelMessage" tabindex="-1" :aria-hidden="!showModal" :aria-labelledby="titleId">
        <div class="modal-dialog p-2 bg-transparent">
            <div class="modal-content">
                <div class="modal-header">
                    <h1 class="modal-title fs-5" :id="titleId">{{ props.title }}</h1>
                    <button type="button" class="btn-close" @click.prevent="handleCloseMessage" data-bs-dismiss="modal"
                        aria-label="Close"></button>
                </div>
                <div class="modal-body">
                    {{ props.body }} {{ props.name }}
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal"
                        @click="handleCloseMessage">{{ $t("buttons.cancel")
                        }}</button>
                    <button type="button" @click.prevent="handleAcceptMessage" class="btn" :class="props.acceptClass">{{
                        props.acceptLabel || $t("buttons.accept") }}</button>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import * as bootstrap from 'bootstrap'
import { ref, watch, onMounted, useId } from 'vue'

const titleId = useId()
const modalAcceptCancelMessage = ref(null)
const emit = defineEmits([
    'hideModal',
    'resetVariablesForModalAcceptCancelMessage',
    'modalClosed',
])
const props = defineProps({
    type: {
        type: String,
        required: true
    },
    modalData: {
        type: Object,
        default: null
    },
    id: {
        type: String,
        default: null
    },
    name: { type: String, default: null },
    functionAfterCanceling: { type: Function, default: null },
    functionAfterAccepting: { type: Function, required: true },
    showModal: { type: Boolean, required: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    acceptLabel: { type: String, default: null },
    // Red by default, as most of these dialogs delete or discard something
    acceptClass: { type: String, default: 'btn-danger text-white' },
})

const idSaved = ref(null)

let modalBootstrap = null
let _closedByButton = false
// Bootstrap ignores hide() while the dialog fades in, so a close asked for then waits for it
let _opening = false
let _hideWhenShown = false

onMounted(() => {
    modalBootstrap = new bootstrap.Modal(modalAcceptCancelMessage.value)
    modalAcceptCancelMessage.value.addEventListener('hidden.bs.modal', () => {
        if (!_closedByButton) emit('modalClosed')
        _closedByButton = false
    })
    modalAcceptCancelMessage.value.addEventListener('shown.bs.modal', () => {
        _opening = false
        if (_hideWhenShown) {
            _hideWhenShown = false
            modalBootstrap.hide()
        }
    })
})

watch(() => props.showModal, newValue => {
    if (newValue) {
        _showModalComp()
        emit('hideModal')
    }
})

const handleCloseMessage = () => {
    _closedByButton = true
    if (props.functionAfterCanceling && props.type === 'replaceXml') {
        const { id, name, processkey, xmlFromModeler, diagramType } = props.modalData
        props.functionAfterCanceling(xmlFromModeler, id, name, processkey, diagramType, true, false, false) // open xml from  modeler
    }else
    if (props.functionAfterCanceling && ['changeVersion', 'leave', 'discard'].includes(props.type)) {
        props.functionAfterCanceling() // returns to the previous selected index, or stays in the modeler
    }

    idSaved.value = ''
    emit('resetVariablesForModalAcceptCancelMessage')
    modalBootstrap.hide()
}

const handleAcceptMessage = () => {
    _closedByButton = true
    if (props.type === 'replaceXml') {
        const { id, name, processkey, xmlExternalUrl, diagramType } = props.modalData
        props.functionAfterAccepting(xmlExternalUrl, id, name, processkey, diagramType, true, true, true)// open xml from outside of modeler, the tab wont be saved until the user saves the process in the modeler
    } else if (props.type === 'closeTab') {
        props.functionAfterAccepting(idSaved.value)
        idSaved.value = ''
    } else if (props.type === 'changeVersion') {
        const { encodedXml, version } = props.modalData
        props.functionAfterAccepting(encodedXml, version) //changes the xml to the version selected
    } else if (['closeAll', 'leave', 'discard'].includes(props.type)) {
        props.functionAfterAccepting()
    }

    modalBootstrap.hide()
    emit('resetVariablesForModalAcceptCancelMessage')
}

const _showModalComp = () => {
    idSaved.value = props.id
    _opening = true
    modalBootstrap.show()
}

// Closes the dialog without an answer, as Escape does
const hide = () => {
    if (_opening) _hideWhenShown = true
    else modalBootstrap?.hide()
}

defineExpose({ hide })


</script>
