import { readFileSync } from 'fs';
import { join } from 'path';
import { env } from '../config/env';
import type { GraphQLRequest, GraphQLResponse } from '../types';

// GraphQL introspection query to fetch the schema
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

export class GraphQLClient {
  private endpoint: string;
  private schema: string | null = null;
  private lastSchemaFetch: number = 0;
  private readonly SCHEMA_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

  constructor() {
    this.endpoint = env.GRAPHQL_ENDPOINT;
  }

  /**
   * Execute a GraphQL query
   */
  async query<T = any>(request: GraphQLRequest): Promise<GraphQLResponse<T>> {
    try {
      console.log('Sending GraphQL query:', request.query.substring(0, 200));
      if (request.variables) {
        console.log('Variables:', JSON.stringify(request.variables));
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      // Add API key if configured
      if (env.GRAPHQL_API_KEY) {
        headers['Authorization'] = `${env.GRAPHQL_API_KEY}`;
      }

      const response = await fetch(this.endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(request),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('GraphQL error response:', errorText);
        throw new Error(`GraphQL request failed: ${response.statusText}. ${errorText}`);
      }

      const result = await response.json() as GraphQLResponse<T>;

      // Log GraphQL errors even if HTTP status is 200
      if (result.errors) {
        console.error('GraphQL errors:', JSON.stringify(result.errors, null, 2));
      }

      return result;
    } catch (error) {
      console.error('GraphQL query error:', error);
      throw error;
    }
  }

  /**
   * Get the GraphQL schema (with caching)
   * Tries file first, falls back to introspection (for development)
   */
  async getSchema(forceRefresh: boolean = false): Promise<string> {
    const now = Date.now();

    // Return cached schema if still valid
    if (
      !forceRefresh &&
      this.schema &&
      now - this.lastSchemaFetch < this.SCHEMA_CACHE_TTL
    ) {
      return this.schema;
    }

    // Try file first (production-safe)
    try {
      const schemaPath = join(process.cwd(), 'schema.graphql');
      this.schema = readFileSync(schemaPath, 'utf-8');
      this.lastSchemaFetch = now;
      console.log('Loaded schema from file');
      return this.schema;
    } catch (error) {
      console.warn('Failed to load schema from file, trying introspection:', error);
    }

    // Fallback to introspection (development only)
    try {
      const introspectionResult = await this.query({
        query: INTROSPECTION_QUERY,
      });

      if (introspectionResult.data) {
        this.schema = this.formatSchemaFromIntrospection(
          introspectionResult.data,
        );
        this.lastSchemaFetch = now;
        console.log('Successfully fetched schema via introspection');

        // Log first 20 lines of schema
        const schemaLines = this.schema.split('\n').slice(0, 20);
        console.log('First 20 lines of schema:');
        console.log(schemaLines.join('\n'));

        return this.schema;
      }
    } catch (error) {
      console.error('Introspection also failed:', error);
      throw new Error(
        'Could not load GraphQL schema. File not found and introspection failed.',
      );
    }

    throw new Error('Could not load GraphQL schema from any source.');
  }

  /**
   * Format introspection result into a readable schema string
   * This is a simplified version - you might want to use a library like graphql-js for full SDL generation
   */
  private formatSchemaFromIntrospection(introspectionData: any): string {
    const schema = introspectionData.__schema;
    let sdl = '# GraphQL Schema (from introspection)\n\n';

    // Add types
    for (const type of schema.types) {
      // Skip built-in types
      if (type.name.startsWith('__')) continue;

      if (type.kind === 'OBJECT') {
        sdl += `type ${type.name} {\n`;
        if (type.fields) {
          for (const field of type.fields) {
            const args = field.args?.length
              ? `(${field.args
                  .map(
                    (arg: any) => `${arg.name}: ${this.typeToString(arg.type)}`,
                  )
                  .join(', ')})`
              : '';
            sdl += `  ${field.name}${args}: ${this.typeToString(field.type)}\n`;
          }
        }
        sdl += '}\n\n';
      } else if (type.kind === 'INPUT_OBJECT') {
        sdl += `input ${type.name} {\n`;
        if (type.inputFields) {
          for (const field of type.inputFields) {
            sdl += `  ${field.name}: ${this.typeToString(field.type)}\n`;
          }
        }
        sdl += '}\n\n';
      } else if (type.kind === 'ENUM') {
        sdl += `enum ${type.name} {\n`;
        if (type.enumValues) {
          for (const value of type.enumValues) {
            sdl += `  ${value.name}\n`;
          }
        }
        sdl += '}\n\n';
      }
    }

    return sdl;
  }

  /**
   * Convert introspection type to string representation
   */
  private typeToString(type: any): string {
    if (type.kind === 'NON_NULL') {
      return `${this.typeToString(type.ofType)}!`;
    } else if (type.kind === 'LIST') {
      return `[${this.typeToString(type.ofType)}]`;
    } else {
      return type.name;
    }
  }

  /**
   * Clear the schema cache
   */
  clearCache(): void {
    this.schema = null;
    this.lastSchemaFetch = 0;
  }
}

// Export singleton instance
export const graphql = new GraphQLClient();
