import { lmStudio } from './lmStudio';
import { graphql } from './graphql';
import type { Tool } from '../types';

// Tool for identifying relevant schema types
const IDENTIFY_TYPES_TOOL: Tool = {
  type: 'function',
  function: {
    name: 'identify_schema_types',
    description:
      'Identify which GraphQL types are needed to answer the user\'s question.',
    parameters: {
      type: 'object',
      properties: {
        types: {
          type: 'array',
          items: { type: 'string' },
          description: 'List of GraphQL type names needed (e.g., ["User", "Post"])',
        },
        reasoning: {
          type: 'string',
          description: 'Brief explanation of why these types are needed',
        },
      },
      required: ['types'],
    },
  },
};

// Tool for generating GraphQL query
const GRAPHQL_TOOL: Tool = {
  type: 'function',
  function: {
    name: 'generate_graphql_query',
    description:
      'Generate a valid GraphQL query based on the user question and available schema. The query should fetch all necessary data to answer the user\'s question.',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'The complete GraphQL query string including operation type, field selections, and any necessary arguments',
        },
        variables: {
          type: 'object',
          description: 'Optional variables for the GraphQL query',
        },
        reasoning: {
          type: 'string',
          description: 'Brief explanation of why this query was chosen',
        },
      },
      required: ['query'],
    },
  },
};

export class QueryGeneratorService {
  // Token/character limits for context management
  private readonly MAX_RESULT_CHARS = 8000; // ~2000 tokens
  private readonly MAX_TOKENS = 2000; // Max tokens for LLM responses

  /**
   * Truncate large JSON results to fit within token limits
   */
  private truncateResults(results: any, maxChars: number = this.MAX_RESULT_CHARS): any {
    const jsonString = JSON.stringify(results, null, 2);

    if (jsonString.length <= maxChars) {
      return results;
    }

    // If it's an array, truncate the array
    if (Array.isArray(results)) {
      const truncated = [];
      let currentLength = 2; // Start with "[]"

      for (const item of results) {
        const itemString = JSON.stringify(item, null, 2);
        if (currentLength + itemString.length + 2 > maxChars) {
          break;
        }
        truncated.push(item);
        currentLength += itemString.length + 2; // +2 for comma and newline
      }

      return {
        _truncated: true,
        _totalItems: results.length,
        _showingItems: truncated.length,
        data: truncated
      };
    }

    // If it's an object with arrays, truncate the arrays
    if (typeof results === 'object' && results !== null) {
      const truncated: any = { _truncated: false };

      for (const [key, value] of Object.entries(results)) {
        if (Array.isArray(value) && value.length > 10) {
          truncated[key] = value.slice(0, 10);
          truncated._truncated = true;
          truncated[`_${key}_total`] = value.length;
        } else {
          truncated[key] = value;
        }
      }

      return truncated;
    }

    // Fallback: just truncate the string
    return {
      _truncated: true,
      _note: 'Results were too large and have been truncated',
      _preview: jsonString.substring(0, maxChars) + '...'
    };
  }

  /**
   * Parse the schema to extract a type summary (just type names and descriptions)
   */
  private getTypeSummary(schema: string): string {
    const lines = schema.split('\n');
    const summary: string[] = ['Available GraphQL Types:\n'];

    for (const line of lines) {
      // Match type definitions
      if (line.match(/^(type|input|enum|interface)\s+(\w+)/)) {
        summary.push(line.trim());
      }
    }

    return summary.join('\n');
  }

  /**
   * Extract specific types from the full schema
   */
  private extractTypes(schema: string, typeNames: string[]): string {
    const lines = schema.split('\n');
    const result: string[] = [];
    let inType = false;

    for (const line of lines) {
      // Check if we're starting a new type definition
      const typeMatch = line.match(/^(type|input|enum|interface)\s+(\w+)/);
      if (typeMatch && typeMatch[2]) {
        const typeName = typeMatch[2];
        if (typeNames.includes(typeName)) {
          inType = true;
          result.push(line);
        } else {
          inType = false;
        }
        continue;
      }

      // If we're in a relevant type, add the line
      if (inType) {
        result.push(line);
        // Check if the type definition ends
        if (line.trim() === '}') {
          inType = false;
          result.push(''); // Add blank line between types
        }
      }
    }

    return result.join('\n');
  }

  /**
   * Step 1: Identify which schema types are relevant
   */
  async identifyRelevantTypes(
    question: string,
    model: string
  ): Promise<{ types: string[]; reasoning: string }> {
    const schema = await graphql.getSchema();
    const typeSummary = this.getTypeSummary(schema);

    console.log('Type summary length:', typeSummary.length, 'characters');

    const systemPrompt = `You are a GraphQL schema analyzer. Given a user's question and a list of available GraphQL types, identify which types are needed to answer the question.`;

    const userPrompt = `${typeSummary}

User Question: "${question}"

Use the identify_schema_types tool to specify which types are needed.`;

    const response = await lmStudio.chatCompletionWithTools({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      tools: [IDENTIFY_TYPES_TOOL],
      tool_choice: 'required',
      temperature: 0.2,
      max_tokens: 500, // Type identification should be brief
    });

    const choice = response.choices[0];
    if (!choice || !choice.message.tool_calls || choice.message.tool_calls.length === 0) {
      throw new Error('LLM did not identify types using the tool');
    }

    const toolCall = choice.message.tool_calls[0];
    if (!toolCall) {
      throw new Error('No tool call returned');
    }

    const args = JSON.parse(toolCall.function.arguments);

    console.log('Identified types:', args.types);
    console.log('Reasoning:', args.reasoning);

    return {
      types: args.types || [],
      reasoning: args.reasoning || 'No reasoning provided',
    };
  }

  /**
   * Step 2: Generate a GraphQL query with only relevant types
   */
  async generateQuery(
    question: string,
    model: string
  ): Promise<{ query: string; variables?: Record<string, any>; reasoning: string }> {
    // Step 1: Identify relevant types
    const { types } = await this.identifyRelevantTypes(question, model);

    // Step 2: Get full schema and extract only relevant types
    const fullSchema = await graphql.getSchema();
    const relevantSchema = this.extractTypes(fullSchema, types);

    console.log('Relevant schema length:', relevantSchema.length, 'characters');
    console.log('Relevant schema:\n', relevantSchema);

    // Step 3: Generate query with focused schema
    const systemPrompt = `You are a GraphQL query generator. Given a user's natural language question and a GraphQL schema, your job is to generate a valid GraphQL query that will fetch the data needed to answer the question.

Important guidelines:
1. Generate syntactically correct GraphQL queries
2. Only use fields and types that exist in the provided schema
3. Include all necessary fields to answer the user's question
4. Use appropriate filters, sorting, and pagination if needed
5. Keep queries efficient - don't over-fetch data
6. CRITICAL: You must ONLY generate queries (query { ... }), NEVER mutations or subscriptions
7. If the user asks to create, update, or delete data, you must refuse and explain that only read operations are allowed

GraphQL Schema:
${relevantSchema}`;

    const userPrompt = `Generate a GraphQL query to answer this question: "${question}"

Use the generate_graphql_query tool to provide your answer.`;

    const response = await lmStudio.chatCompletionWithTools({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      tools: [GRAPHQL_TOOL],
      tool_choice: 'required',
      temperature: 0.2,
      max_tokens: 1000, // Queries should be concise
    });

    const choice = response.choices[0];
    if (!choice || !choice.message.tool_calls || choice.message.tool_calls.length === 0) {
      throw new Error('LLM did not generate a query using the tool');
    }

    const toolCall = choice.message.tool_calls[0];
    if (!toolCall) {
      throw new Error('No tool call returned');
    }

    const args = JSON.parse(toolCall.function.arguments);

    // Validate that the generated GraphQL is a query, not a mutation or subscription
    const generatedQuery = args.query.trim();
    if (!this.isQueryOperation(generatedQuery)) {
      throw new Error(
        'Operation not allowed. Only read operations (queries) are permitted. Mutations and subscriptions are not supported.'
      );
    }

    return {
      query: args.query,
      variables: args.variables,
      reasoning: args.reasoning || 'No reasoning provided',
    };
  }

  /**
   * Validate that a GraphQL operation is a query (not mutation or subscription)
   */
  private isQueryOperation(graphqlString: string): boolean {
    // Remove comments and normalize whitespace
    const normalized = graphqlString
      .replace(/#.*/g, '') // Remove comments
      .replace(/\s+/g, ' ') // Normalize whitespace
      .trim();

    // Check if it starts with 'mutation' or 'subscription' (case insensitive)
    if (/^\s*(mutation|subscription)\s*[{\(]/i.test(normalized)) {
      return false;
    }

    // If it starts with 'query' keyword, it's valid
    if (/^\s*query\s*[{\(]/i.test(normalized)) {
      return true;
    }

    // If it starts with '{', it's a shorthand query (allowed)
    if (/^\s*\{/.test(normalized)) {
      return true;
    }

    // Default to false for safety
    return false;
  }

  /**
   * Generate an explanation of query results
   */
  async explainResults(
    question: string,
    query: string,
    results: any,
    model: string
  ): Promise<string> {
    // Truncate large results to avoid token overflow
    const originalSize = JSON.stringify(results).length;
    const truncatedResults = this.truncateResults(results);
    const wasTruncated = truncatedResults._truncated === true;
    const truncatedSize = JSON.stringify(truncatedResults).length;

    console.log(`Results size: ${originalSize} chars -> ${truncatedSize} chars (truncated: ${wasTruncated})`);

    const systemPrompt = `You are a helpful assistant that explains data to users. Given a user's question, the GraphQL query that was executed, and the results, provide a clear, concise, natural language explanation of the answer.

Guidelines:
1. Directly answer the user's question
2. Be specific and cite actual data from the results (names, titles, descriptions, etc.)
3. Keep it concise but complete
4. Use natural, conversational language
5. If the results are empty or don't contain relevant data, clearly state that
6. IMPORTANT: Do NOT include or mention any IDs (user IDs, record IDs, etc.) in your response - users don't need to see internal identifiers
7. IMPORTANT: Do NOT include email addresses in your response unless the user specifically asked for emails
${wasTruncated ? '8. Note that the results shown are truncated/summarized due to size' : ''}`;

    const userPrompt = `User's Question: "${question}"

GraphQL Query Executed:
\`\`\`graphql
${query}
\`\`\`

Query Results${wasTruncated ? ' (truncated for brevity)' : ''}:
\`\`\`json
${JSON.stringify(truncatedResults, null, 2)}
\`\`\`

Please explain what this data tells us in answer to the user's question.`;

    const explanation = await lmStudio.complete(
      model,
      userPrompt,
      systemPrompt,
      0.7,
      this.MAX_TOKENS // Add max_tokens parameter
    );

    return explanation.trim();
  }

  /**
   * Complete flow: Identify types, generate query, execute it, and explain results
   */
  async processQuery(question: string, model: string): Promise<{
    query: string;
    variables?: Record<string, any>;
    reasoning: string;
    data: any;
    explanation: string;
  }> {
    // Step 1: Generate GraphQL query (internally does type identification)
    const { query, variables, reasoning } = await this.generateQuery(question, model);

    console.log('Generated query:', query);

    // Step 2: Execute the query
    const result = await graphql.query({ query, variables });

    if (result.errors) {
      throw new Error(
        `GraphQL query failed: ${result.errors.map((e) => e.message).join(', ')}`
      );
    }

    // Step 3: Explain the results
    const explanation = await this.explainResults(
      question,
      query,
      result.data,
      model
    );

    return {
      query,
      variables,
      reasoning,
      data: result.data,
      explanation,
    };
  }
}

// Export singleton instance
export const queryGenerator = new QueryGeneratorService();
