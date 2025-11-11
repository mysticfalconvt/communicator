#!/usr/bin/env node

/**
 * Fetch GraphQL schema from the endpoint and save it to schema.graphql
 */

import { writeFile } from 'fs/promises';

const GRAPHQL_ENDPOINT = process.env.GRAPHQL_ENDPOINT || 'http://localhost:3000/api/graphql';
const GRAPHQL_API_KEY = process.env.GRAPHQL_API_KEY || '';

const INTROSPECTION_QUERY = `
  query IntrospectionQuery {
    __schema {
      queryType { name }
      mutationType { name }
      subscriptionType { name }
      types {
        ...FullType
      }
      directives {
        name
        description
        locations
        args {
          ...InputValue
        }
      }
    }
  }

  fragment FullType on __Type {
    kind
    name
    description
    fields(includeDeprecated: true) {
      name
      description
      args {
        ...InputValue
      }
      type {
        ...TypeRef
      }
      isDeprecated
      deprecationReason
    }
    inputFields {
      ...InputValue
    }
    interfaces {
      ...TypeRef
    }
    enumValues(includeDeprecated: true) {
      name
      description
      isDeprecated
      deprecationReason
    }
    possibleTypes {
      ...TypeRef
    }
  }

  fragment InputValue on __InputValue {
    name
    description
    type { ...TypeRef }
    defaultValue
  }

  fragment TypeRef on __Type {
    kind
    name
    ofType {
      kind
      name
      ofType {
        kind
        name
        ofType {
          kind
          name
          ofType {
            kind
            name
            ofType {
              kind
              name
              ofType {
                kind
                name
                ofType {
                  kind
                  name
                }
              }
            }
          }
        }
      }
    }
  }
`;

function typeToString(type) {
  if (type.kind === 'NON_NULL') {
    return `${typeToString(type.ofType)}!`;
  } else if (type.kind === 'LIST') {
    return `[${typeToString(type.ofType)}]`;
  } else {
    return type.name;
  }
}

function formatSchemaFromIntrospection(introspectionData) {
  const schema = introspectionData.__schema;
  let sdl = '# GraphQL Schema (Query-only)\n';
  sdl += `# Fetched: ${new Date().toISOString()}\n`;
  sdl += '# Mutations and Create/Update inputs excluded\n\n';

  // Add schema definition (only query, skip mutations)
  if (schema.queryType) {
    sdl += 'schema {\n';
    sdl += `  query: ${schema.queryType.name}\n`;
    sdl += '}\n\n';
  }

  // Helper function to check if an input type should be excluded
  const shouldExcludeInput = (typeName) => {
    return typeName.endsWith('CreateInput') ||
           typeName.endsWith('UpdateInput') ||
           typeName.endsWith('UpdateArgs') ||
           typeName.includes('RelateToOneForCreate') ||
           typeName.includes('RelateToOneForUpdate') ||
           typeName.includes('RelateToManyForCreate') ||
           typeName.includes('RelateToManyForUpdate');
  };

  // Sort types by kind and name, excluding Mutation type and create/update inputs
  const types = schema.types
    .filter((type) => {
      if (type.name.startsWith('__')) return false;
      if (type.name === 'Mutation') return false;
      if (type.kind === 'INPUT_OBJECT' && shouldExcludeInput(type.name)) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.kind !== b.kind) {
        const order = ['OBJECT', 'INPUT_OBJECT', 'ENUM', 'SCALAR', 'UNION', 'INTERFACE'];
        return order.indexOf(a.kind) - order.indexOf(b.kind);
      }
      return a.name.localeCompare(b.name);
    });

  // Add types
  for (const type of types) {
    if (type.description) {
      sdl += `"""${type.description}"""\n`;
    }

    if (type.kind === 'OBJECT') {
      const interfaces = type.interfaces?.length
        ? ` implements ${type.interfaces.map((i) => i.name).join(' & ')}`
        : '';
      sdl += `type ${type.name}${interfaces} {\n`;
      if (type.fields) {
        for (const field of type.fields) {
          if (field.description) {
            sdl += `  """${field.description}"""\n`;
          }
          const args = field.args?.length
            ? `(${field.args
                .map((arg) => {
                  const defaultVal = arg.defaultValue ? ` = ${arg.defaultValue}` : '';
                  return `${arg.name}: ${typeToString(arg.type)}${defaultVal}`;
                })
                .join(', ')})`
            : '';
          sdl += `  ${field.name}${args}: ${typeToString(field.type)}\n`;
        }
      }
      sdl += '}\n\n';
    } else if (type.kind === 'INPUT_OBJECT') {
      sdl += `input ${type.name} {\n`;
      if (type.inputFields) {
        for (const field of type.inputFields) {
          if (field.description) {
            sdl += `  """${field.description}"""\n`;
          }
          const defaultVal = field.defaultValue ? ` = ${field.defaultValue}` : '';
          sdl += `  ${field.name}: ${typeToString(field.type)}${defaultVal}\n`;
        }
      }
      sdl += '}\n\n';
    } else if (type.kind === 'ENUM') {
      sdl += `enum ${type.name} {\n`;
      if (type.enumValues) {
        for (const value of type.enumValues) {
          if (value.description) {
            sdl += `  """${value.description}"""\n`;
          }
          sdl += `  ${value.name}\n`;
        }
      }
      sdl += '}\n\n';
    } else if (type.kind === 'SCALAR') {
      sdl += `scalar ${type.name}\n\n`;
    } else if (type.kind === 'UNION') {
      const types = type.possibleTypes?.map((t) => t.name).join(' | ') || '';
      sdl += `union ${type.name} = ${types}\n\n`;
    } else if (type.kind === 'INTERFACE') {
      sdl += `interface ${type.name} {\n`;
      if (type.fields) {
        for (const field of type.fields) {
          if (field.description) {
            sdl += `  """${field.description}"""\n`;
          }
          const args = field.args?.length
            ? `(${field.args
                .map((arg) => {
                  const defaultVal = arg.defaultValue ? ` = ${arg.defaultValue}` : '';
                  return `${arg.name}: ${typeToString(arg.type)}${defaultVal}`;
                })
                .join(', ')})`
            : '';
          sdl += `  ${field.name}${args}: ${typeToString(field.type)}\n`;
        }
      }
      sdl += '}\n\n';
    }
  }

  return sdl;
}

async function fetchSchema() {
  console.log(`Fetching schema from ${GRAPHQL_ENDPOINT}...`);

  const headers = {
    'Content-Type': 'application/json',
  };

  if (GRAPHQL_API_KEY) {
    headers['Authorization'] = GRAPHQL_API_KEY;
  }

  const response = await fetch(GRAPHQL_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify({ query: INTROSPECTION_QUERY }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Failed to fetch schema: ${response.statusText}. ${errorText}`);
  }

  const result = await response.json();

  if (result.errors) {
    throw new Error(`GraphQL errors: ${JSON.stringify(result.errors, null, 2)}`);
  }

  if (!result.data) {
    throw new Error('No data returned from introspection query');
  }

  const sdl = formatSchemaFromIntrospection(result.data);

  // Write to schema.graphql
  await writeFile('schema.graphql', sdl, 'utf-8');

  console.log('✓ Schema successfully written to schema.graphql');
  console.log(`  Types: ${result.data.__schema.types.filter((t) => !t.name.startsWith('__')).length}`);
}

// Run the script
fetchSchema().catch((error) => {
  console.error('Error fetching schema:', error);
  process.exit(1);
});
