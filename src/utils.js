/*
 * Copyright CIB software GmbH and/or licensed to CIB software GmbH
 * under one or more contributor license agreements. See the NOTICE file
 * distributed with this work for additional information regarding copyright
 * ownership. CIB software licenses this file to you under the Apache License,
 * Version 2.0; you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 *  Unless required by applicable law or agreed to in writing, software
 *  distributed under the License is distributed on an "AS IS" BASIS,
 *  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 *  See the License for the specific language governing permissions and
 *  limitations under the License.
 */

import moment from 'moment'

const TYPEC7 = 'bpmn-c7'
const TYPEDMN = 'dmn'
const TYPEFORM = 'form'

export const getTimeStamp = () => {
	const currentTime = new Date()
	const hours = currentTime.getHours().toString().padStart(2, '0')
	const minutes = currentTime.getMinutes().toString().padStart(2, '0')
	const seconds = currentTime.getSeconds().toString().padStart(2, '0')
	return `${hours}:${minutes}:${seconds}`
}

// checks that the name and the key is not null and is unique in the database
// used in BpmnModeler.vue and DmnModeler.vue
export const checkBeforeAction = (
	newProcessKey,
	storedProcessSelectedProcesskey,
	storeList,
	searchKey
) => {
	let toastErrorMessage = ''
	if (
		checkIfProcessExists(storeList, searchKey, newProcessKey) &&
		newProcessKey !== storedProcessSelectedProcesskey
	) {
		// it already exists one with the same key
		toastErrorMessage = 'toastSaveErrorDuplicateKey'
	}
	return toastErrorMessage
}

// if returns truthy it cannot be created or updated because there is already one with that key.
// `storedList` is the items array (processes or forms); `property` is the key field to match.
const checkIfProcessExists = (storedList, property, value) => {
	return storedList?.find((item) => {
		return item[property] === value
	})
}

// Index of the tab whose id matches, preferring the active tab; -1 if none
// (e.g. on the dashboard where activeIndex is -1, or the tab was closed).
export const resolveTabIndexById = (activeIndex, tabs, id) => {
	if (activeIndex >= 0 && tabs?.[activeIndex]?.id === id) return activeIndex
	return tabs?.findIndex(t => t.id === id) ?? -1
}

export function decodeBase64ToUtf8(base64) {
	const binaryString = atob(base64)
	const byteArray = new Uint8Array(binaryString.length)
	for (let i = 0; i < binaryString.length; i++) {
		byteArray[i] = binaryString.charCodeAt(i)
	}
	const decoder = new TextDecoder('utf-8')
	return decoder.decode(byteArray)
}

export const getTagValueFromXml = (resXmlExternalUrl, xmlTag, xmlProperty) => {
	const attributes = new DOMParser().parseFromString(resXmlExternalUrl, 'text/xml')
	const processElement = attributes.querySelector(`*|${xmlTag}`)
	return processElement ? processElement.getAttribute(xmlProperty) : null
}

export const getProcessKeyFromBpmn = (resXmlExternalUrl) => {
	let foundExternalProcessKey = getTagValueFromXml(resXmlExternalUrl, 'collaboration', 'id')
	if (!foundExternalProcessKey) {
		foundExternalProcessKey = getTagValueFromXml(resXmlExternalUrl, 'process', 'id')
	}
	return foundExternalProcessKey
}

/**
 * The processes of a BPMN diagram the engine can start, in document order. A new deployment skips a
 * process without isExecutable="true", so only those count.
 */
export const getStartableProcesses = xml => {
	const doc = new DOMParser().parseFromString(xml ?? '', 'text/xml')
	return [...doc.querySelectorAll('*|process')]
		.filter(process => process.getAttribute('id') && process.getAttribute('isExecutable')?.toLowerCase() === 'true')
		.map(process => ({ id: process.getAttribute('id'), name: process.getAttribute('name') }))
}

export const setTagValueOfXml = (resXmlExternalUrl, xmlTag, attribute, xmlPropertyValue) => {
	const doc = new DOMParser().parseFromString(resXmlExternalUrl, 'text/xml')
	// Strip any namespace prefix (e.g. "bpmn:process" → "process") before building
	// the CSS selector so *|bpmn:process never causes a SyntaxError.
	const localName = xmlTag.includes(':') ? xmlTag.split(':').pop() : xmlTag
	doc.querySelector(`*|${localName}`)?.setAttribute(attribute, xmlPropertyValue)
	return new XMLSerializer().serializeToString(doc)
}

/**
 * Whether a key can be the id of a BPMN or DMN element, as a process or decision key is: a letter or
 * "_" first, then letters, digits, ".", "-" and "_". The rule of the properties panel; the engine
 * refuses to deploy anything else.
 */
export const isValidXmlId = id => /^[a-z_][\w.-]*$/i.test(id ?? '')

// Letters spelled out rather than stripped: umlauts, and Latin letters that have no accent to strip
const _SPELLED_OUT = {
	ä: 'ae', ö: 'oe', ü: 'ue', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue', ß: 'ss',
	æ: 'ae', Æ: 'Ae', œ: 'oe', Œ: 'Oe', ø: 'o', Ø: 'O', ł: 'l', Ł: 'L', đ: 'd', Đ: 'D',
}

/**
 * A key that passes isValidXmlId, derived from a diagram name (CIB7-3115): umlauts and letters such
 * as "ø" or "ł" are spelled out, other accents dropped, every run of characters an id cannot hold
 * becomes one "_" (together with any "-" or "." next to it), separators at either end are dropped,
 * and a leading digit gets a "_" in front. "Invoice approval (DE)" and "Invoice - approval (DE)"
 * both become "Invoice_approval_DE". A name with no usable character (e.g. only Cyrillic) gives "".
 * At most maxLength characters, as the id field takes.
 */
export const xmlIdFromName = (name, maxLength = 100) => {
	const id = (name ?? '')
		// The same name gives the same id whether its umlauts arrive composed or decomposed
		.normalize('NFC')
		.replace(/[äöüÄÖÜßæÆœŒøØłŁđĐ]/g, letter => _SPELLED_OUT[letter])
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.replace(/[^\w.-]+/g, '_')
		.replace(/[._-]*_[._-]*/g, '_')
		.replace(/^[._-]+/, '')
	return (/^\d/.test(id) ? `_${id}` : id).slice(0, maxLength).replace(/[._-]+$/, '')
}

// In BPMN the collaboration or process the first diagram shows (without a diagram the collaboration,
// else the first process), as the modeler opens it; in DMN the definitions
const _keyElement = (doc, isDmn) => {
	if (isDmn) return doc.querySelector('*|definitions')
	const shown = doc.querySelector('*|BPMNPlane')?.getAttribute('bpmnElement')
	const candidates = [...doc.querySelectorAll('*|collaboration'), ...doc.querySelectorAll('*|process')]
	return shown ? candidates.find(element => element.getAttribute('id') === shown) ?? null : candidates[0] ?? null
}

/**
 * The diagram with a new key on the element the modeler reads it from, and on the references to it
 * (bpmnElement, processRef). Other elements keep their ids, so the file stays valid. The same rule as
 * a copy with a new key in the backend. Unchanged when the diagram has no such element.
 */
export const rekeyXml = (xml, newKey, isDmn = false) => {
	const doc = new DOMParser().parseFromString(xml, 'text/xml')
	const keyElement = _keyElement(doc, isDmn)
	const oldKey = keyElement?.getAttribute('id')
	if (!oldKey || oldKey === newKey) return xml
	keyElement.setAttribute('id', newKey)
	if (!isDmn) {
		for (const element of doc.getElementsByTagName('*')) {
			for (const attribute of ['bpmnElement', 'processRef']) {
				if (element.getAttribute(attribute) === oldKey) element.setAttribute(attribute, newKey)
			}
		}
	}
	return new XMLSerializer().serializeToString(doc)
}

export const getOnlyNameOfTemplate = (templateWithVersion) => {
	const parts = templateWithVersion.split('-')
	return parts.slice(0, -1).join('-')
}

export const generateUniqueId = () => Math.random().toString(36).substring(2)

export const checkJSON = (xml, template) => {
	const xmlDoc = new DOMParser().parseFromString(xml, 'text/xml')
	const camundaNamespace = 'http://camunda.org/schema/1.0/bpmn'
	const nodesArray = []

	const allElements = Array.from(xmlDoc.getElementsByTagName('*'))

	allElements.forEach((element) => {
		const modelerTemplate = element.getAttributeNS(camundaNamespace, 'modelerTemplate')
		if (modelerTemplate) {
			const tagName = element.nodeName.replace(/\d+/g, '') // clean tag name
			const id = element.getAttribute('id')
			nodesArray.push({
				id,
				// Fall back to the element id so name-less elements still show a
				// meaningful, searchable label instead of an empty row.
				name: element.getAttribute('name') || id,
				typeOfTask: tagName,
				nameOfTemplate: modelerTemplate,
			})
		}
	})

	return nodesArray.filter((node) => {
		const foundId = checkIfIdFromTemplateExistsInJson(template, node)
		return foundId
	})
}

export const checkIfIdFromTemplateExistsInJson = (template, node) => {
	const checkId = node.nameOfTemplate
	if (!checkId) return null
	let isFound = false
	const idToCheck = getOnlyNameOfTemplate(checkId)
	const foundTemplates = template.find((el) => el.id === checkId)
	if (foundTemplates) isFound = true
	else {
		for (let i = 0; i < template.length; i++) {
			const obj = template[i]
			const partialId = getOnlyNameOfTemplate(obj.id) // id until last dash
			// If the object is found
			if (partialId === idToCheck) {
				//the name without the version matches
				//check if the type of task matches
				const foundIndex = obj.appliesTo.find(
					(el) => el.toLowerCase() === node.typeOfTask.toLowerCase()
				)
				if (!foundIndex) isFound = true
				if (obj.id === checkId) isFound = true
				// if the ids are the same the id is not found ( in case there are 2 templates sharing id with different versions)
				break // finish the search if the exact id is found
			}
		}
	}
	return isFound ? null : checkId
}

// The diagram layout lists its shapes in no meaningful order, and the modeler reorders them on save
const _LAYOUT_CONTAINERS = ['BPMNPlane', 'DMNDiagram']

const _sortLayout = doc => {
	for (const name of _LAYOUT_CONTAINERS) {
		for (const container of Array.from(doc.getElementsByTagNameNS('*', name))) {
			const shapes = Array.from(container.children)
				.sort((a, b) => (a.getAttribute('id') ?? '').localeCompare(b.getAttribute('id') ?? ''))
			container.replaceChildren(...shapes)
		}
	}
	return doc
}

export const compareXML = (xml1, xml2) => {
	const parser = new DOMParser()
	const xmlDoc1 = _sortLayout(parser.parseFromString(xml1, 'text/xml'))
	const xmlDoc2 = _sortLayout(parser.parseFromString(xml2, 'text/xml'))
	return xmlDoc1.isEqualNode(xmlDoc2)
}

export async function loadFromPublic(folder, file) {
	try {
		const response = await fetch(`/${folder}/${file}`)
		if (!response.ok) {
			console.warn(`[loadFromPublic] Failed to load ${folder}/${file}:`, response.status)
			return null
		}
		return await response.json()
	} catch (error) {
		console.warn(`[loadFromPublic] Error loading ${folder}/${file}:`, error)
		return null
	}
}

// Alias functions for library compatibility
export const parseXml = (xmlString) => {
	return new DOMParser().parseFromString(xmlString, 'text/xml')
}

export const base64Decode = decodeBase64ToUtf8

export const applyTheme = (theme) => {
	document.documentElement.setAttribute('data-bs-theme', theme)
	localStorage.setItem('theme', theme)
}

export const getTheme = () => {
	return localStorage.getItem('theme') || 'light'
}

/**
 * The user's session token, where the webclient keeps it: in sessionStorage after a login without
 * "Remember me" (or a token passed in the URL), in localStorage after one with it.
 */
export const getSessionToken = () => sessionStorage.getItem('token') || localStorage.getItem('token')

export const getBearerToken = () => {
	const sessionToken = getSessionToken()
	if (!sessionToken) return null
	return sessionToken.split(' ')[1] ?? null
}

/**
 * Regular expression to match wildcard cleanup criteria
 * It matches strings that consist only of asterisks (*) and optional whitespaces.
 */
export const wildcardCleanupRegex = /^\s*\*+\s*$/

/**
 * Cleans up the template criteria by removing empty strings and wildcard-only entries
 * @param {List} criteria 
 * @returns The cleaned list or an empty list if the input is undefined or empty.
 */
export const cleanupTemplateCriteria = (criteria) => {
	if (!criteria || criteria.length === 0) {
		return []
	}

	return criteria.filter(element => !(
		element.trim().length === 0 || wildcardCleanupRegex.test(element)
	))
}

/**
 * Filters templates based on exclusion criteria from the config
 * @param {List} templates The list of templates to filter
 * @param {Map} config The configuration object containing the filtering criteria
 * @returns The filtered list of templates
 */
export const filterTemplates = (templates, config) => {
	if (!Array.isArray(templates) || templates.length === 0) {
		return []
	}

	if (!config) {
		return templates
	}

	try {
		let exclusionCriteria = config.modeler?.excludeTemplates ?? config.excludeTemplates

		if (!exclusionCriteria || exclusionCriteria.length === 0) {
			return templates
		}

		exclusionCriteria = cleanupTemplateCriteria(exclusionCriteria)

		return templates.filter(template => !exclusionCriteria.some(criteria => {
			// Check with wildcard criteria
			if (criteria.startsWith('*') && criteria.endsWith('*')) {
				return template.id.includes(criteria.replace(/\*/g, '')) // Match found in the middle
			}
			else if (criteria.startsWith('*')) {
				return template.id.endsWith(criteria.replace('*', '')) // Match found at the start
			}
			else if (criteria.endsWith('*')) {
				return template.id.startsWith(criteria.replace('*', '')) // Match found at the end
			}

			if (template.id === criteria) {
				return true // Exact match by ID
			}

			if (!template.name) return false
			const splitName = template.name.split('-').map(part => part.trim())

			if (splitName.length > 1) {
				if (splitName[0].toLowerCase() === criteria.toLowerCase()) {
					return true
				}
			}
			return false
		}))

	} catch (error) {
		console.error('Error filtering templates', error)
		return templates
	}
}

/**
 * Combines two lists of element templates, giving priority to the custom list.
 */
export const mergeTemplates = (defaultList, customList) => {
	const defaultTemplatesMap = Object.fromEntries(defaultList.map(item => [item.id, item]))
	
	customList.forEach(template => {
		defaultTemplatesMap[template.id] = template
	})
	
	return Object.values(defaultTemplatesMap)
}

// Add errors in html to the console log panel
export const addHtmlErrorsToConsole = error => {
	return error
}

export const toMoment = date => {
	if (!date) return null
	if (Array.isArray(date)) {
		// Java LocalDateTime serializes as [year, month(1-indexed), day, hour, min, sec, nanoseconds]
		// Moment expects                   [year, month(0-indexed), day, hour, min, sec, milliseconds]
		// Jackson leaves out trailing fields that are zero
		const [year, month, day, hour = 0, min = 0, sec = 0, nanos = 0] = date
		return moment([year, month - 1, day, hour, min, sec, Math.floor(nanos / 1_000_000)])
	}
	return moment(date)
}

export const formatDate = (date, format = null) => {
	const d = toMoment(date)
	if (!d?.isValid()) return ''
	return d.format(format || localStorage.getItem('cibseven:preferences:formatDefault') || 'LL HH:mm')
}

/** A project is a folder at the top level; a user folder has its own icon wherever it shows. */
export const folderIcon = folder => {
	if (folder.userFolder) return 'mdi-folder-account-outline'
	return folder.parentId ? 'mdi-folder-outline' : 'mdi-briefcase'
}

/** A form goes by its form id; a diagram by its name, or by its key when it has none. */
export const modelName = item => {
	if (item.type === TYPEFORM) return item.formId ?? ''
	return item.name && item.name !== 'undefined' ? item.name : (item.processkey ?? '')
}

export const formatFileSize = (bytes) => {
	if (bytes < 1024) return `${bytes} B`
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export const getFormRefsFromBpmn = (xmlString) => {
	if (!xmlString) return []
	try {
		const xmlDoc = new DOMParser().parseFromString(xmlString, 'text/xml')
		const refs = new Set()
		Array.from(xmlDoc.getElementsByTagName('*')).forEach(el => {
			const ref = el.getAttributeNS('http://camunda.org/schema/1.0/bpmn', 'formRef')
			if (ref) refs.add(ref.trim())
		})
		return Array.from(refs)
	} catch { return [] }
}

export { TYPEC7, TYPEDMN }
