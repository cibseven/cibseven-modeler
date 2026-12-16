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
import { describe, it, expect, vi } from 'vitest'
import { Linter } from 'bpmnlint'
import { BpmnModdle } from 'bpmn-moddle'
import bundle from '../../../linterConfig.js'
import { LINT_DOCUMENTATION_URLS, withDocumentationUrls } from '../../utils/lintDocumentation.js'

const HTTL_RULE = 'camunda-compat/history-time-to-live'
const CIB_SEVEN_HTTL_PAGE =
	'https://docs.cibseven.org/manual/latest/user-guide/process-engine/history/history-time-to-live/'

// A process without historyTimeToLive and without start or end event: it gets the
// history time to live info plus core rule reports (start-event-required, end-event-required).
const XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
                  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
                  id="Definitions_1" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="Process_1" isExecutable="true">
    <bpmn:task id="Task_1" />
  </bpmn:process>
  <bpmndi:BPMNDiagram id="Diagram_1">
    <bpmndi:BPMNPlane id="Plane_1" bpmnElement="Process_1" />
  </bpmndi:BPMNDiagram>
</bpmn:definitions>`

async function lint(linterBundle) {
	const { rootElement } = await new BpmnModdle().fromXML(XML)
	return new Linter(linterBundle).lint(rootElement)
}

const urlOf = (reports, rule) => reports[rule][0].meta?.documentation?.url

function fakeBundle(rules) {
	return {
		config: { rules: {} },
		resolver: {
			resolveRule: vi.fn((pkg, ruleName) => rules[`${pkg}/${ruleName}`]),
			resolveConfig: vi.fn(() => ({ rules: {} }))
		}
	}
}

describe('lintDocumentation', () => {

	describe('with the bundled lint rules', () => {

		it('links the history time to live issue to the CIB seven manual', async () => {
			const reports = await lint(withDocumentationUrls(bundle))

			expect(urlOf(reports, HTTL_RULE)).toBe(CIB_SEVEN_HTTL_PAGE)
		})

		it('keeps the issues, severities and other links of the lint result', async () => {
			const before = await lint(bundle)
			const after = await lint(withDocumentationUrls(bundle))

			const summary = reports => Object.fromEntries(Object.entries(reports).map(([rule, issues]) =>
				[rule, issues.map(({ id, message, category }) => ({ id, message, category }))]))
			expect(summary(after)).toEqual(summary(before))
			expect(Object.keys(before)).toEqual(expect.arrayContaining([HTTL_RULE, 'start-event-required']))

			for (const rule of Object.keys(before).filter(rule => rule !== HTTL_RULE)) {
				expect(urlOf(after, rule), rule).toBe(urlOf(before, rule))
			}
			expect(urlOf(after, 'start-event-required'))
				.toBe('https://github.com/bpmn-io/bpmnlint/blob/main/docs/rules/start-event-required.md')
		})

		it('does not change the bundle it wraps', async () => {
			withDocumentationUrls(bundle)

			const reports = await lint(bundle)
			expect(urlOf(reports, HTTL_RULE)).toBe('https://docs.camunda.org/manual/latest/modeler/history-time-to-live/')
		})
	})

	describe('withDocumentationUrls', () => {

		it('uses the map that points history time to live at the CIB seven manual by default', () => {
			expect(LINT_DOCUMENTATION_URLS).toEqual({ [HTTL_RULE]: CIB_SEVEN_HTTL_PAGE })
		})

		it('overrides the link of a mapped plugin rule and keeps the rest of the rule', () => {
			const check = () => {}
			const factory = vi.fn(() => ({ meta: { documentation: { url: 'old', title: 'Docs' }, type: 'x' }, check }))
			const wrapped = withDocumentationUrls(fakeBundle({ 'bpmnlint-plugin-acme/rule-a': factory }), { 'acme/rule-a': 'new' })

			const rule = wrapped.resolver.resolveRule('bpmnlint-plugin-acme', 'rule-a')({ level: 1 })

			expect(factory).toHaveBeenCalledWith({ level: 1 })
			expect(rule).toEqual({ meta: { documentation: { url: 'new', title: 'Docs' }, type: 'x' }, check })
		})

		it('maps a core rule by its bare name and adds a link to a rule without meta', () => {
			const wrapped = withDocumentationUrls(fakeBundle({ 'bpmnlint/rule-b': () => ({ check: () => {} }) }), { 'rule-b': 'b-docs' })

			const rule = wrapped.resolver.resolveRule('bpmnlint', 'rule-b')()

			expect(rule.meta.documentation.url).toBe('b-docs')
		})

		it.each([
			['another site', 'https://github.com/bpmn-io/bpmnlint/blob/main/docs/rules/rule-c.md'],
			['the Camunda 8 docs', 'https://docs.camunda.io/docs/components/modeler/bpmn/'],
			['a fixed version of the Camunda 7 manual', 'https://docs.camunda.org/manual/7.20/user-guide/'],
		])('leaves a rule without an override that links to %s untouched', (_, url) => {
			const ruleC = { meta: { documentation: { url } }, check: () => {} }
			const wrapped = withDocumentationUrls(fakeBundle({ 'bpmnlint/rule-c': () => ruleC }), { 'rule-d': 'other' })

			expect(wrapped.resolver.resolveRule('bpmnlint', 'rule-c')()).toBe(ruleC)
		})

		it('moves the own link of a rule without an override from the Camunda 7 manual to the CIB seven manual', () => {
			const check = () => {}
			const factory = () => ({ meta: { documentation: { url: 'https://docs.camunda.org/manual/latest/reference/bpmn20/events/timer-events/', title: 'Timers' }, type: 'x' }, check })
			const wrapped = withDocumentationUrls(fakeBundle({ 'bpmnlint-plugin-camunda-compat/timer': factory }), {})

			expect(wrapped.resolver.resolveRule('bpmnlint-plugin-camunda-compat', 'timer')()).toEqual({
				meta: { documentation: { url: 'https://docs.cibseven.org/manual/latest/reference/bpmn20/events/timer-events/', title: 'Timers' }, type: 'x' },
				check
			})
		})

		it('prefers the map over moving the own link of a rule', () => {
			const factory = () => ({ meta: { documentation: { url: 'https://docs.camunda.org/manual/latest/modeler/page/' } } })
			const wrapped = withDocumentationUrls(fakeBundle({ 'bpmnlint-plugin-acme/rule-g': factory }), { 'acme/rule-g': 'mapped' })

			expect(wrapped.resolver.resolveRule('bpmnlint-plugin-acme', 'rule-g')().meta.documentation.url).toBe('mapped')
		})

		it('leaves a rule without any link untouched', () => {
			const ruleH = { check: () => {} }
			const wrapped = withDocumentationUrls(fakeBundle({ 'bpmnlint/rule-h': () => ruleH }), {})

			expect(wrapped.resolver.resolveRule('bpmnlint', 'rule-h')()).toBe(ruleH)
		})

		it('removes the link of a rule mapped to null, so the panel shows its name as plain text', () => {
			const factory = () => ({ meta: { documentation: { url: 'own' } } })
			const wrapped = withDocumentationUrls(fakeBundle({ 'bpmnlint-plugin-acme/rule-e': factory }), { 'acme/rule-e': null })

			const rule = wrapped.resolver.resolveRule('bpmnlint-plugin-acme', 'rule-e')()

			// bpmn-js-bpmnlint reads entry.meta?.documentation.url, so documentation must stay an object
			expect(rule.meta.documentation).toEqual({ url: null })
		})

		it('does not mistake an inherited object key for a mapped rule', () => {
			const rule = { meta: {} }
			const wrapped = withDocumentationUrls(fakeBundle({ 'bpmnlint/toString': () => rule }), {})

			expect(wrapped.resolver.resolveRule('bpmnlint', 'toString')()).toBe(rule)
		})

		it('passes an unknown rule and configs through to the wrapped resolver', () => {
			const inner = fakeBundle({})
			const wrapped = withDocumentationUrls(inner, { 'acme/missing': 'x' })

			expect(wrapped.resolver.resolveRule('bpmnlint-plugin-acme', 'missing')).toBeUndefined()
			expect(wrapped.resolver.resolveConfig('bpmnlint', 'recommended')).toEqual({ rules: {} })
			expect(inner.resolver.resolveConfig).toHaveBeenCalledWith('bpmnlint', 'recommended')
			expect(wrapped.config).toBe(inner.config)
		})

		it('names a rule of a package without the plugin prefix by its package', () => {
			const wrapped = withDocumentationUrls(fakeBundle({ 'custom/rule-f': () => ({}) }), { 'custom/rule-f': 'f-docs' })

			expect(wrapped.resolver.resolveRule('custom', 'rule-f')().meta.documentation.url).toBe('f-docs')
		})
	})
})
