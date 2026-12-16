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

export const CIB_SEVEN_MANUAL = 'https://docs.cibseven.org/manual/latest'

// The CIB seven manual keeps the paths of the Camunda 7 manual, so only the site changes.
// Pages of a fixed Camunda version (/manual/7.20/) are left alone: CIB seven versions differ.
const CAMUNDA_MANUAL = /^(?:https?:)?\/\/docs\.camunda\.org\/manual\/(?:latest|develop)(?=[/?#]|$)/i

/**
 * Returns the address of the same page in the CIB seven manual for a link to the
 * Camunda 7 manual, and any other address unchanged.
 */
export function toCibSevenManual(href) {
	const target = href.replace(CAMUNDA_MANUAL, CIB_SEVEN_MANUAL)
	return target === CIB_SEVEN_MANUAL ? `${target}/` : target
}
