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
import { describe, it, expect } from 'vitest'
import { CIB_SEVEN_MANUAL, toCibSevenManual } from '../../utils/cibSevenManual.js'

const CAMUNDA = 'https://docs.camunda.org/manual/latest'
const TIMER = '/reference/bpmn20/events/timer-events/#time-cycle'
const VARIABLE_EVENTS = '/reference/bpmn20/custom-extensions/extension-attributes/#variableevents'
const HISTORY = '/user-guide/process-engine/history/'

describe('cibSevenManual', () => {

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
})
