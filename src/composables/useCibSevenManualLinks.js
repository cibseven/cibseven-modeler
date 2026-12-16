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
import { onMounted, onUnmounted } from 'vue'

// The CIB seven manual keeps the paths of the Camunda 7 manual, so only the site changes.
// Pages of a fixed Camunda version (/manual/7.20/) are left alone: CIB seven versions differ.
const CAMUNDA_MANUAL = /^(?:https?:)?\/\/docs\.camunda\.org\/manual\/(?:latest|develop)(?=[/?#]|$)/i

export const CIB_SEVEN_MANUAL = 'https://docs.cibseven.org/manual/latest'

// The help texts and tooltips of the BPMN, DMN and form properties panels
const PROPERTIES_PANEL = '.bio-properties-panel'
// Parts that change often and never hold help links: the diagram canvas and the XML editor
const SKIPPED = '.djs-container, .monaco-editor'

export function toCibSevenManual(href) {
	const target = href.replace(CAMUNDA_MANUAL, CIB_SEVEN_MANUAL)
	return target === CIB_SEVEN_MANUAL ? `${target}/` : target
}

function rewriteLink(link) {
	const href = link.getAttribute('href')
	const target = toCibSevenManual(href)
	if (target !== href) link.setAttribute('href', target)
}

function rewriteLinksIn(node) {
	if (node.nodeType !== Node.ELEMENT_NODE) return
	if (node.closest(PROPERTIES_PANEL)) {
		if (node.matches('a[href]')) rewriteLink(node)
		node.querySelectorAll('a[href]').forEach(rewriteLink)
	} else {
		node.querySelectorAll(`${PROPERTIES_PANEL} a[href]`).forEach(rewriteLink)
	}
}

/**
 * Points the links to the Camunda 7 manual in the properties panels inside `root` to the same
 * page of the CIB seven manual, also those the panels add later (tooltips, other elements).
 * Links outside a properties panel, such as the ones a form author writes, stay as they are.
 * Returns a function that stops watching.
 */
export function linkToCibSevenManual(root) {
	rewriteLinksIn(root)
	const observer = new MutationObserver(records => {
		for (const record of records) {
			if (record.target.closest?.(SKIPPED)) continue
			if (record.type === 'attributes') rewriteLinksIn(record.target)
			else record.addedNodes.forEach(rewriteLinksIn)
		}
	})
	observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['href'] })
	return () => observer.disconnect()
}

/**
 * Keeps the help links of the properties panels inside the element of `rootRef` on the
 * CIB seven manual while the component is mounted.
 */
export function useCibSevenManualLinks(rootRef) {
	let stop = null
	onMounted(() => { stop = linkToCibSevenManual(rootRef.value) })
	onUnmounted(() => stop?.())
}
