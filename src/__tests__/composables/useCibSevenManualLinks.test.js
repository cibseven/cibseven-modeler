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
import { describe, it, expect, afterEach } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { CIB_SEVEN_MANUAL, toCibSevenManual, linkToCibSevenManual, useCibSevenManualLinks } from '../../composables/useCibSevenManualLinks.js'

const CAMUNDA = 'https://docs.camunda.org/manual/latest'
const TIMER = '/reference/bpmn20/events/timer-events/#time-cycle'
const VARIABLE_EVENTS = '/reference/bpmn20/custom-extensions/extension-attributes/#variableevents'
const HISTORY = '/user-guide/process-engine/history/'

// MutationObserver callbacks run as a microtask
const settle = () => new Promise(resolve => setTimeout(resolve))

function element(html, className = '') {
	const div = document.createElement('div')
	div.className = className
	div.innerHTML = html
	return div
}
const panel = html => element(html, 'bio-properties-panel')
const hrefOf = (root, selector = 'a') => root.querySelector(selector).getAttribute('href')

describe('useCibSevenManualLinks', () => {

	describe('toCibSevenManual', () => {

		it.each([TIMER, VARIABLE_EVENTS, HISTORY])('moves %s to the same page of the CIB seven manual', path => {
			expect(toCibSevenManual(`${CAMUNDA}${path}`)).toBe(`${CIB_SEVEN_MANUAL}${path}`)
		})

		it.each([
			['http', `http://docs.camunda.org/manual/latest${HISTORY}`],
			['no protocol', `//docs.camunda.org/manual/latest${HISTORY}`],
			['upper case', `https://DOCS.Camunda.org/manual/latest${HISTORY}`],
			['the development version', `https://docs.camunda.org/manual/develop${HISTORY}`],
		])('also moves a link with %s', (_, href) => {
			expect(toCibSevenManual(href)).toBe(`${CIB_SEVEN_MANUAL}${HISTORY}`)
		})

		it('moves the start page of the manual, with or without a slash', () => {
			expect(toCibSevenManual('https://docs.camunda.org/manual/latest')).toBe(`${CIB_SEVEN_MANUAL}/`)
			expect(toCibSevenManual('https://docs.camunda.org/manual/latest/')).toBe(`${CIB_SEVEN_MANUAL}/`)
			expect(toCibSevenManual('https://docs.camunda.org/manual/latest#top')).toBe(`${CIB_SEVEN_MANUAL}#top`)
		})

		it.each([
			['another site', 'https://github.com/bpmn-io/bpmnlint/blob/main/docs/rules/end-event-required.md'],
			['the CIB seven manual', `${CIB_SEVEN_MANUAL}${HISTORY}`],
			['the Camunda 8 docs', 'https://docs.camunda.io/docs/components/modeler/feel/builtin-functions/'],
			['a fixed version of the Camunda 7 manual', `https://docs.camunda.org/manual/7.20${HISTORY}`],
			['a page of docs.camunda.org outside the manual', 'https://docs.camunda.org/get-started/'],
			['a manual whose name only starts with latest', 'https://docs.camunda.org/manual/latest-beta/'],
			['a page that only mentions the manual further on', `https://example.org/?u=${CAMUNDA}${HISTORY}`],
		])('leaves a link to %s as it is', (_, href) => {
			expect(toCibSevenManual(href)).toBe(href)
		})
	})

	describe('linkToCibSevenManual', () => {
		let root
		let stop

		afterEach(() => {
			stop?.()
			root?.remove()
		})

		function watch(...children) {
			root = document.createElement('div')
			root.append(...children)
			document.body.appendChild(root)
			stop = linkToCibSevenManual(root)
		}

		it('moves the help links already in a panel and keeps the rest of the link', () => {
			const p = panel(`<p><a href="${CAMUNDA}${HISTORY}" target="_blank" rel="noopener noreferrer">Learn more</a></p>`)
			watch(p)

			const a = p.querySelector('a')
			expect(a.getAttribute('href')).toBe(`${CIB_SEVEN_MANUAL}${HISTORY}`)
			expect(a.target).toBe('_blank')
			expect(a.rel).toBe('noopener noreferrer')
			expect(a.textContent).toBe('Learn more')
		})

		it('moves the links of a tooltip a panel opens later', async () => {
			const p = panel('<div class="bio-properties-panel-group"></div>')
			watch(p)

			const tooltip = element(`<div class="bio-properties-panel-tooltip-content"><a href="${CAMUNDA}${TIMER}">Documentation: Timer events</a></div>`)
			const direct = element(`<a href="${CAMUNDA}${VARIABLE_EVENTS}">Documentation: Variable events</a>`).firstChild
			p.firstChild.append(tooltip, direct)
			await settle()

			expect(hrefOf(tooltip)).toBe(`${CIB_SEVEN_MANUAL}${TIMER}`)
			expect(direct.getAttribute('href')).toBe(`${CIB_SEVEN_MANUAL}${VARIABLE_EVENTS}`)
		})

		it('moves the links of a panel that is added later', async () => {
			watch()
			const editor = element('', 'tab-pane')
			editor.appendChild(panel(`<a href="${CAMUNDA}${HISTORY}">Learn more</a>`))
			root.appendChild(editor)
			await settle()

			expect(hrefOf(editor)).toBe(`${CIB_SEVEN_MANUAL}${HISTORY}`)
		})

		it('moves a link in a panel whose address changes to the Camunda manual later', async () => {
			const p = panel('<a href="https://example.org/">Example</a>')
			watch(p)
			p.querySelector('a').setAttribute('href', `${CAMUNDA}${HISTORY}`)
			await settle()

			expect(hrefOf(p)).toBe(`${CIB_SEVEN_MANUAL}${HISTORY}`)
		})

		it('leaves links outside a panel alone, like the ones a form author writes', async () => {
			const form = element(`<div class="fjs-form"><a href="${CAMUNDA}${HISTORY}">See the manual</a></div>`)
			watch(form)
			const later = element(`<a href="${CAMUNDA}${HISTORY}">Later</a>`)
			root.appendChild(later)
			form.querySelector('a').setAttribute('href', `${CAMUNDA}${TIMER}`)
			await settle()

			expect(hrefOf(form)).toBe(`${CAMUNDA}${TIMER}`)
			expect(hrefOf(later)).toBe(`${CAMUNDA}${HISTORY}`)
		})

		it('skips changes inside the diagram canvas and the XML editor', async () => {
			const canvas = element('', 'djs-container')
			const xml = element('', 'monaco-editor')
			watch(canvas, xml)
			// Help links never show up there; a panel would only get there in a broken layout
			canvas.appendChild(panel(`<a href="${CAMUNDA}${HISTORY}">canvas</a>`))
			xml.appendChild(panel(`<a href="${CAMUNDA}${HISTORY}">xml</a>`))
			await settle()

			expect(hrefOf(canvas)).toBe(`${CAMUNDA}${HISTORY}`)
			expect(hrefOf(xml)).toBe(`${CAMUNDA}${HISTORY}`)
		})

		it('leaves other links in a panel and text alone', async () => {
			const p = panel('<a href="https://github.com/bpmn-io/bpmnlint">bpmnlint</a><a name="anchor">anchor</a>')
			watch(p)
			p.append(document.createTextNode('plain text'))
			await settle()

			expect(hrefOf(p, 'a[href]')).toBe('https://github.com/bpmn-io/bpmnlint')
			expect(p.querySelector('a[name]').hasAttribute('href')).toBe(false)
		})

		it('does not touch panels outside the element it watches', async () => {
			watch()
			const outside = panel(`<a href="${CAMUNDA}${HISTORY}">outside</a>`)
			document.body.appendChild(outside)
			await settle()

			expect(hrefOf(outside)).toBe(`${CAMUNDA}${HISTORY}`)
			outside.remove()
		})

		it('stops moving links once stopped', async () => {
			const p = panel('')
			watch(p)
			stop()
			p.appendChild(element(`<a href="${CAMUNDA}${HISTORY}">late</a>`))
			await settle()

			expect(hrefOf(p)).toBe(`${CAMUNDA}${HISTORY}`)
		})
	})

	describe('in a component', () => {

		const Harness = defineComponent({
			name: 'ManualLinksHarness',
			setup() {
				const root = ref(null)
				useCibSevenManualLinks(root)
				return () => h('div', { ref: root }, [h('div', { class: 'bio-properties-panel' })])
			}
		})

		it('watches its element while mounted and stops when unmounted', async () => {
			const wrapper = mount(Harness, { attachTo: document.body })
			const p = wrapper.element.querySelector('.bio-properties-panel')
			p.appendChild(element(`<a href="${CAMUNDA}${HISTORY}">mounted</a>`))
			await settle()
			expect(hrefOf(p)).toBe(`${CIB_SEVEN_MANUAL}${HISTORY}`)

			wrapper.unmount()
			const late = element(`<a href="${CAMUNDA}${HISTORY}">unmounted</a>`)
			p.appendChild(late)
			await settle()
			expect(hrefOf(late)).toBe(`${CAMUNDA}${HISTORY}`)
		})
	})
})
