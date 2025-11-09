# Communicator - LLM API with GraphQL Integration

## Overview
A TypeScript-based API built with Hono.js that serves as an intelligent middleware between a web frontend and backend data sources. It uses LLM capabilities (via LM Studio) to interpret natural language queries, generate GraphQL queries, and explain results back to users.

## Tech Stack
- **Runtime**: Node.js or Bun (recommend Bun for better performance with Hono)
- **Framework**: Hono.js (lightweight, fast, Express-like API)
- **Language**: TypeScript
- **LLM Provider**: LM Studio (local endpoint)
- **Data Layer**: GraphQL endpoint
- **HTTP Client**: fetch API (native) or axios

## Environment Variables
```
LM_STUDIO_ENDPOINT=http://localhost:1234/v1
GRAPHQL_ENDPOINT=https://your-graphql-api.com/graphql
PORT=3000
NODE_ENV=development
API_KEYS=key1,key2,key3  # Comma-separated list of valid API keys
```

## GraphQL Schema Strategy
**Approach**: Support both introspection (if available) and manual schema file.

**Implementation**:
- Primary: Try introspection query on startup/refresh
- Fallback: Load from `schema.graphql` file if introspection fails
- Cache the schema in memory and refresh periodically
- Manual refresh endpoint if needed

**File**: Store schema in `schema.graphql` for offline development/testing and as fallback.

## API Endpoints

### 1. GET `/api/models`
**Purpose**: Get available LLM models from LM Studio

**Flow**:
1. Query LM Studio endpoint: `GET /v1/models`
2. Parse and return model list
3. Error handling: Return `[]` if LM Studio is down

**Response**:
```json
{
  "models": [
    {
      "id": "model-name",
      "name": "Model Display Name",
      "available": true
    }
  ]
}
```

### 2. POST `/api/chat`
**Purpose**: Direct passthrough to LM Studio chat completion

**Flow**:
1. Receive chat messages from frontend
2. Forward to LM Studio: `POST /v1/chat/completions`
3. Stream or return response

**Request**:
```json
{
  "model": "model-name",
  "messages": [
    {"role": "user", "content": "Hello"}
  ],
  "temperature": 0.7,
  "stream": false
}
```

**Response**: Standard OpenAI-compatible chat completion response

### 3. POST `/api/query`
**Purpose**: Natural language to GraphQL query with explained results

**Flow**:
1. Receive natural language question from user
2. **Step 1**: Get GraphQL schema (cached or fetched)
3. **Step 2**: Use LLM to generate GraphQL query
   - Prompt: "Given this GraphQL schema: {schema}, generate a GraphQL query for: {user_question}"
   - Include validation to ensure valid GraphQL syntax
4. **Step 3**: Execute GraphQL query against the GraphQL endpoint
5. **Step 4**: Use LLM to explain results
   - Prompt: "Given the user asked: {question}, and we got this data: {results}, explain the answer in natural language"
6. Return both the raw data and explanation

**Request**:
```json
{
  "question": "What are the top 5 products by sales?",
  "model": "model-name",
  "includeRawData": true
}
```

**Response**:
```json
{
  "question": "What are the top 5 products by sales?",
  "explanation": "Based on the data, the top 5 products are...",
  "graphqlQuery": "query { products(orderBy: sales, limit: 5) { ... } }",
  "rawData": { ... },
  "timestamp": "2025-11-09T..."
}
```

## Project Structure
```
communicator/
├── src/
│   ├── index.ts                 # Main Hono app entry
│   ├── config/
│   │   └── env.ts               # Environment configuration
│   ├── routes/
│   │   ├── models.ts            # GET /api/models
│   │   ├── chat.ts              # POST /api/chat
│   │   └── query.ts             # POST /api/query
│   ├── services/
│   │   ├── lmStudio.ts          # LM Studio client
│   │   ├── graphql.ts           # GraphQL client + introspection
│   │   └── queryGenerator.ts   # LLM-powered query generation
│   ├── middleware/
│   │   ├── errorHandler.ts     # Global error handling
│   │   └── cors.ts              # CORS configuration
│   ├── types/
│   │   └── index.ts             # TypeScript type definitions
│   └── utils/
│       ├── schemaCache.ts       # GraphQL schema caching
│       └── validation.ts        # Request validation
├── schema.graphql               # Optional: Fallback GraphQL schema
├── .env.example
├── .env
├── package.json
├── tsconfig.json
└── README.md
```

## Implementation Phases

### Phase 1: Project Setup
- [ ] Initialize TypeScript project with Hono
- [ ] Configure environment variables
- [ ] Set up development tooling (ESLint, Prettier, ts-node/tsx)
- [ ] Create basic Hono server with health check endpoint

### Phase 2: LM Studio Integration
- [ ] Implement LM Studio client service
- [ ] Build `/api/models` endpoint with error handling
- [ ] Build `/api/chat` passthrough endpoint
- [ ] Test with running LM Studio instance

### Phase 3: GraphQL Integration
- [ ] Implement GraphQL client
- [ ] Build schema introspection function
- [ ] Implement schema caching strategy
- [ ] Test GraphQL connectivity

### Phase 4: Query Endpoint (Core Feature)
- [ ] Build query generation service with LLM
- [ ] Implement GraphQL query execution
- [ ] Build result explanation service with LLM
- [ ] Integrate all steps into `/api/query` endpoint
- [ ] Add validation and error handling

### Phase 5: Testing & Refinement
- [ ] Add request validation
- [ ] Improve error messages
- [ ] Add logging
- [ ] Performance optimization (caching, etc.)
- [ ] Documentation

## Decisions Made

### Runtime & Framework
- **Runtime**: Bun
- **LLM Format**: OpenAI-compatible API with tool calling support
- **Responses**: Non-streaming (wait for full response)
- **Authentication**: API key based - multiple keys stored in env (comma-separated)

### Schema Management
- **How often should schema refresh?** Every 5 minutes or on-demand with cache
- **What if introspection is disabled?** Fallback to file-based schema
- **Schema size limits?** Some schemas are very large - may need to summarize for LLM context

### LLM Prompting Strategy
- **Tool calling**: Use LLM's tool calling capability for GraphQL query generation
- **System prompts**: Craft effective prompts for:
  1. Query generation (ensure valid GraphQL)
  2. Result explanation (natural, accurate, concise)
- **Token limits**: May need to truncate large schemas or results

### Error Handling
- LM Studio down → return empty array for models, error for chat/query
- GraphQL endpoint down → clear error message
- Invalid GraphQL generated → retry with error context or return explanation
- Malformed user input → validation errors

### Security
- **Authentication**: API key in header (X-API-Key)
- **Input sanitization**: Validate all inputs
- **GraphQL query complexity**: Consider limiting depth/complexity

### Performance
- **Non-streaming**: Return complete responses
- **Caching**: Cache GraphQL schema in memory
- **Timeout handling**: Set reasonable timeouts for all external calls
