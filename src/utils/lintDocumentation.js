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
import { CIB_SEVEN_MANUAL, toCibSevenManual } from './cibSevenManual.js'

/**
 * Documentation link per lint rule, keyed by the rule name the lint panel shows, for pages
 * that are not at the same path in the CIB seven manual. A rule mapped to null shows its
 * name without a link. Unlisted rules keep their own link, moved from the Camunda 7 manual
 * to the CIB seven manual like the help links of the properties panels.
 */
export const LINT_DOCUMENTATION_URLS = {
	'camunda-compat/history-time-to-live': `${CIB_SEVEN_MANUAL}/user-guide/process-engine/history/history-time-to-live/`
}

const PLUGIN_PREFIX = 'bpmnlint-plugin-'

function ruleDisplayName(pkg, ruleName) {
	if (pkg === 'bpmnlint') return ruleName
	const plugin = pkg.startsWith(PLUGIN_PREFIX) ? pkg.slice(PLUGIN_PREFIX.length) : pkg
	return `${plugin}/${ruleName}`
}

function documentationUrl(rule, name, urls) {
	if (Object.hasOwn(urls, name)) return urls[name]
	const own = rule.meta?.documentation?.url
	return typeof own === 'string' ? toCibSevenManual(own) : own
}

/**
 * Returns a copy of a bpmnlint bundle ({ config, resolver }) whose resolved rules link to
 * the documentation in `urls`, or to their own page in the CIB seven manual. The bundle
 * itself is not changed.
 */
export function withDocumentationUrls(bundle, urls = LINT_DOCUMENTATION_URLS) {
	const { resolver } = bundle
	return {
		...bundle,
		resolver: {
			resolveConfig: (...args) => resolver.resolveConfig(...args),
			resolveRule(pkg, ruleName) {
				const factory = resolver.resolveRule(pkg, ruleName)
				if (!factory) return factory
				const name = ruleDisplayName(pkg, ruleName)
				return config => {
					const rule = factory(config)
					const url = documentationUrl(rule, name, urls)
					if (url === rule.meta?.documentation?.url) return rule
					return {
						...rule,
						meta: {
							...rule.meta,
							documentation: { ...rule.meta?.documentation, url }
						}
					}
				}
			}
		}
	}
}
