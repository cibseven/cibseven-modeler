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

/**
 * Documentation link per lint rule, keyed by the rule name the lint panel shows.
 * A rule mapped to null shows its name without a link; unlisted rules keep their own link.
 */
export const LINT_DOCUMENTATION_URLS = {
	'camunda-compat/history-time-to-live':
		'https://docs.cibseven.org/manual/latest/user-guide/process-engine/history/history-time-to-live/'
}

const PLUGIN_PREFIX = 'bpmnlint-plugin-'

function ruleDisplayName(pkg, ruleName) {
	if (pkg === 'bpmnlint') return ruleName
	const plugin = pkg.startsWith(PLUGIN_PREFIX) ? pkg.slice(PLUGIN_PREFIX.length) : pkg
	return `${plugin}/${ruleName}`
}

/**
 * Returns a copy of a bpmnlint bundle ({ config, resolver }) whose resolved rules
 * link to the documentation in `urls`. The bundle itself is not changed.
 */
export function withDocumentationUrls(bundle, urls = LINT_DOCUMENTATION_URLS) {
	const { resolver } = bundle
	return {
		...bundle,
		resolver: {
			resolveConfig: (...args) => resolver.resolveConfig(...args),
			resolveRule(pkg, ruleName) {
				const factory = resolver.resolveRule(pkg, ruleName)
				const name = ruleDisplayName(pkg, ruleName)
				if (!factory || !Object.hasOwn(urls, name)) return factory
				return config => {
					const rule = factory(config)
					return {
						...rule,
						meta: {
							...rule.meta,
							documentation: { ...rule.meta?.documentation, url: urls[name] }
						}
					}
				}
			}
		}
	}
}
