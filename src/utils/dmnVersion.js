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

// dmn-js (dmn-moddle 12) only reads the DMN 1.3 namespaces. DMN 1.4 changed only the MODEL
// namespace, DMN 1.5 the MODEL and DMNDI namespaces (DC and DI stayed), so their files load once
// those are mapped to 1.3. DMN 1.1 and 1.2 are left to @bpmn-io/dmn-migrate, which converts them
// before the import.
const NAMESPACE_DATES = {
  '1.3': { MODEL: '20191111', DMNDI: '20191111' },
  // DMN 1.4 has no DMNDI namespace of its own: the engine rejects a 1.4 file with a 20211108 DMNDI
  '1.4': { MODEL: '20211108', DMNDI: '20191111' },
  '1.5': { MODEL: '20230324', DMNDI: '20230324' }
}
const VERSION_BY_DATE = Object.fromEntries(Object.entries(NAMESPACE_DATES).map(([version, { MODEL }]) => [MODEL, version]))
const DMN_NAMESPACE = /https:\/\/www\.omg\.org\/spec\/DMN\/(\d{8})\/(MODEL|DMNDI)\//g
const DMN_MODEL_NAMESPACE = /https:\/\/www\.omg\.org\/spec\/DMN\/(\d{8})\/MODEL\//

// Maps each MODEL and DMNDI namespace of the dates in from to the date in to
const replaceNamespaces = (xml, from, to) => xml.replace(DMN_NAMESPACE,
  (uri, date, kind) => date === from[kind] ? `https://www.omg.org/spec/DMN/${to[kind]}/${kind}/` : uri)

/** True for the versions dmn-js only reads through the DMN 1.3 namespaces. */
export const isNewerThanDmn13 = version => version === '1.4' || version === '1.5'

/**
 * @param {string} xml a DMN file
 * @returns {{ xml: string, version: string | null }} the XML with DMN 1.4/1.5 namespaces mapped
 *   to DMN 1.3, and the DMN version of the file ('1.3', '1.4', '1.5'); null when the file uses
 *   none of these namespaces, in which case the XML is returned unchanged
 */
export const toDmn13 = xml => {
  const date = xml?.match(DMN_MODEL_NAMESPACE)?.[1]
  const version = VERSION_BY_DATE[date] ?? null
  if (!isNewerThanDmn13(version)) return { xml, version }
  // A DMNDI of the file's own date is read too, for DMN 1.4 files that have one; saving writes the right one
  return { xml: replaceNamespaces(xml, { MODEL: date, DMNDI: date }, NAMESPACE_DATES['1.3']), version }
}

/**
 * The reverse of toDmn13: gives XML written by dmn-js the namespaces of the version it was read in.
 * @param {string} xml DMN 1.3 XML as dmn-js writes it
 * @param {string | null} version the version toDmn13 reported for the file
 */
export const fromDmn13 = (xml, version) => {
  if (!isNewerThanDmn13(version) || typeof xml !== 'string') return xml
  return replaceNamespaces(xml, NAMESPACE_DATES['1.3'], NAMESPACE_DATES[version])
}

// What a newer DMN version added, as dmn-js writes it: in the DMN 1.3 namespace, which is the default
// one or has the dmn prefix. A file with them is no valid file of an older version.
const DMN15_CONTENT = /<(?:dmn:)?typeConstraint[\s>/]|\suseAlternativeInputDataShape=/
const DMN14_CONTENT = /<(?:dmn:)?(?:conditional|filter|for|every|some)[\s>/]/
const VERSIONS = ['1.3', '1.4', '1.5']

/**
 * The oldest DMN version a file can be saved in.
 * @param {string} xml DMN 1.3 XML as dmn-js writes it
 * @returns {'1.3' | '1.4' | '1.5'}
 */
export const requiredVersion = xml => DMN15_CONTENT.test(xml) ? '1.5' : DMN14_CONTENT.test(xml) ? '1.4' : '1.3'

/** The newer of the version a file was read in and the one its content needs; null stays as read. */
export const versionToSave = (readVersion, xml) => {
  const required = requiredVersion(xml)
  if (required === '1.3') return readVersion
  return VERSIONS.indexOf(readVersion) >= VERSIONS.indexOf(required) ? readVersion : required
}

/**
 * Lets a dmn-js modeler open and save DMN 1.4 and 1.5 files. Every import goes through toDmn13 and
 * every saveXML gives the result the namespaces of the version that was read, so a DMN 1.5 file
 * stays DMN 1.5. A file that got content of a newer version, such as a boxed conditional in a DMN 1.3
 * file, is saved in that version. dmn-js leaves out elements DMN 1.3 doesn't know and reports them as
 * warnings.
 * @param {object} modeler a dmn-js Modeler or Viewer
 * @param {(result: { version: string | null, error: Error | undefined, warnings: Array }) => void} [onImport]
 *   called when an import is done
 */
export const mapDmnVersions = (modeler, onImport) => {
  let version = null
  modeler.on('import.parse.start', ({ xml }) => {
    const result = toDmn13(xml)
    version = result.version
    return result.xml
  })
  modeler.on('saveXML.serialized', ({ xml }) => fromDmn13(xml, versionToSave(version, xml)))
  modeler.on('import.done', ({ error, warnings }) => onImport?.({ version, error, warnings: warnings ?? [] }))
}
