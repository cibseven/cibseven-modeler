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
import dmn13 from 'dmn-moddle/resources/dmn/json/dmn13.json'
import dmndi13 from 'dmn-moddle/resources/dmn/json/dmndi13.json'

// dmn-moddle 12 knows the elements of DMN 1.3 only and drops the others on import. These are the
// model elements DMN 1.4 and 1.5 added (DMN14.xsd, DMN15.xsd), so that dmn-js reads them and
// writes them back. dmn-js has no views for them: they are kept, not shown or edited.
// The files are read through the DMN 1.3 namespaces (see dmnVersion.js), so the types go into
// the DMN 1.3 packages; dmn-moddle merges packages by prefix, so these replace its "dmn" and "dmndi".
const property = (name, type, xml) => ({ name, type, ...(xml && { xml }) })
const childElement = (name, type) => property(name, type, { serialize: 'property' })

const DMN14_TYPES = [
  // The box around an expression: its child element is the expression, named by its type
  { name: 'ChildExpression', properties: [{ name: 'id', type: 'String', isAttr: true }, property('value', 'Expression')] },
  { name: 'TypedChildExpression', superClass: ['ChildExpression'], properties: [{ name: 'typeRef', type: 'String', isAttr: true }] },
  {
    name: 'Conditional',
    superClass: ['Expression'],
    properties: [childElement('if', 'ChildExpression'), childElement('then', 'ChildExpression'), childElement('else', 'ChildExpression')]
  },
  {
    name: 'Iterator',
    isAbstract: true,
    superClass: ['Expression'],
    properties: [childElement('in', 'TypedChildExpression'), { name: 'iteratorVariable', type: 'String', isAttr: true }]
  },
  { name: 'For', superClass: ['Iterator'], properties: [childElement('return', 'ChildExpression')] },
  { name: 'Quantified', isAbstract: true, superClass: ['Iterator'], properties: [childElement('satisfies', 'ChildExpression')] },
  { name: 'Every', superClass: ['Quantified'] },
  { name: 'Some', superClass: ['Quantified'] },
  { name: 'Filter', superClass: ['Expression'], properties: [childElement('in', 'ChildExpression'), childElement('match', 'ChildExpression')] }
]

// DMN 1.5: the type constraint of an item definition, after its allowed values in schema order
const withTypeConstraint = type => {
  if (type.name !== 'ItemDefinition') return type
  const properties = [...type.properties]
  properties.splice(properties.findIndex(p => p.name === 'allowedValues') + 1, 0, childElement('typeConstraint', 'UnaryTests'))
  return { ...type, properties }
}

// DMNDI 1.5: whether the diagram draws input data in the alternative shape. dmn-js draws the usual
// one; known here, the attribute is no "unknown attribute" warning, which would open the file view only
const withAlternativeInputDataShape = type => type.name !== 'DMNDiagram'
  ? type
  : { ...type, properties: [...type.properties, { name: 'useAlternativeInputDataShape', type: 'Boolean', isAttr: true }] }

/** The DMN 1.3 package of dmn-moddle with the model elements of DMN 1.4 and 1.5. */
export const dmnPackage = { ...dmn13, types: [...dmn13.types.map(withTypeConstraint), ...DMN14_TYPES] }

/** The DMNDI 1.3 package of dmn-moddle with the attribute DMNDI 1.5 added. */
export const dmndiPackage = { ...dmndi13, types: dmndi13.types.map(withAlternativeInputDataShape) }

/** For the moddleExtensions of a dmn-js Modeler or Viewer. */
export const dmnModdleExtensions = { dmn: dmnPackage, dmndi: dmndiPackage }
