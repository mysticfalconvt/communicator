# Communicator

A TypeScript-based LLM API built with Hono.js that serves as an intelligent middleware between a web frontend and backend data sources. It uses LLM capabilities (via LM Studio) to interpret natural language queries, generate GraphQL queries, and explain results back to users.

## Features

- **Model Management**: Query available LLM models from LM Studio
- **Chat Interface**: Direct passthrough to LM Studio's chat API
- **Intelligent Queries**: Natural language to GraphQL query generation with explained results
- **Teacher-Specific Queries**: Support for context-aware queries (e.g., "my students", "my callbacks") when user context is provided
- **GraphQL Integration**: Schema loaded from file with automatic mutation filtering
- **API Key Authentication**: Secure endpoints with configurable API keys
- **Tool Calling**: Leverages LLM tool calling for structured GraphQL query generation
- **Iterative Refinement**: Automatically refines queries when initial results are incomplete

## Tech Stack

- **Runtime**: Bun
- **Framework**: Hono.js
- **Language**: TypeScript
- **LLM Provider**: LM Studio (OpenAI-compatible API)
- **Data Layer**: GraphQL

## Prerequisites

- [Bun](https://bun.sh) installed
- LM Studio running with an OpenAI-compatible endpoint
- A GraphQL endpoint to query

## Installation

1. Clone the repository:

```bash
git clone <your-repo-url>
cd communicator
```

2. Install dependencies:

```bash
bun install
```

3. Create a `.env` file from the example:

```bash
cp .env.example .env
```

4. Configure your environment variables in `.env`:

```env
LM_STUDIO_ENDPOINT=http://localhost:1234/v1
GRAPHQL_ENDPOINT=https://your-graphql-api.com/graphql
PORT=3000
NODE_ENV=development
API_KEYS=your-api-key-1,your-api-key-2
```

5. Generate your GraphQL schema file:

```bash
bun run scripts/fetch-schema.ts
```

This will create `schema.graphql` at the project root, which is required for query generation.

## Usage

### Development (with auto-reload)

```bash
bun run dev
```

### Production

```bash
bun run start
```

### Type checking

```bash
bun run type-check
```

The server will start on `http://localhost:3000` (or your configured PORT).

## API Endpoints

All endpoints (except `/` and `/health`) require authentication via the `X-API-Key` header.

### Health Check

```
GET /
GET /health
```

No authentication required. Returns server status.

### Get Available Models

```
GET /api/models
```

Returns a list of available LLM models from LM Studio.

**Headers:**

```
X-API-Key: your-api-key
```

**Response:**

```json
{
  "models": [
    {
      "id": "model-name",
      "name": "model-name",
      "available": true
    }
  ]
}
```

### Chat Completion

```
POST /api/chat
```

Direct passthrough to LM Studio's chat completion API.

**Headers:**

```
X-API-Key: your-api-key
Content-Type: application/json
```

**Request:**

```json
{
  "model": "model-name",
  "messages": [{ "role": "user", "content": "Hello!" }],
  "temperature": 0.7
}
```

**Response:** Standard OpenAI-compatible chat completion response

### Natural Language Query

```
POST /api/query
```

Convert natural language questions into GraphQL queries and get explained results. Supports teacher-specific queries when user context is provided.

**Headers:**

```
X-API-Key: your-api-key
Content-Type: application/json
```

**Request:**

```json
{
  "question": "What are the top 5 users?",
  "model": "model-name",
  "includeRawData": true,
  "userId": "optional-user-id",
  "userName": "optional-user-name"
}
```

**Request Fields:**

- `question` (required): The natural language question to answer
- `model` (required): The LLM model to use for query generation
- `includeRawData` (optional): Whether to include raw GraphQL results in response (default: `true`)
- `userId` (optional): Current user's ID for teacher-specific queries (e.g., "my students", "my callbacks")
- `userName` (optional): Current user's name for context-aware queries

**Response:**

```json
{
  "question": "What are the top 5 users?",
  "explanation": "Based on the data, the top 5 users are...",
  "graphqlQuery": "query { users(take: 5, orderBy: [{ name: asc }]) { id name } }",
  "rawData": { ... },
  "timestamp": "2025-11-09T...",
  "iterations": 1,
  "evaluationScore": 9
}
```

**Response Fields:**

- `question`: The original question asked
- `explanation`: Natural language explanation of the results
- `graphqlQuery`: The generated GraphQL query that was executed
- `rawData` (optional): Raw GraphQL response data
- `timestamp`: ISO timestamp of when the query was processed
- `iterations` (optional): Number of query refinement iterations performed
- `evaluationScore` (optional): Quality score (1-10) of how well the question was answered

## GraphQL Schema

The application loads the GraphQL schema from the `schema.graphql` file at the project root. The schema is cached in memory and refreshed every 5 minutes.

**Note**: The schema file should be generated using the provided script (`scripts/fetch-schema.ts` or `scripts/fetch-schema.mjs`). The application only supports queries (read operations) - mutations are automatically excluded from schema information sent to the LLM.

## Authentication

API keys are configured in the `.env` file as a comma-separated list:

```env
API_KEYS=key1,key2,key3
```

Include the API key in requests using the `X-API-Key` header:

```bash
curl -H "X-API-Key: key1" http://localhost:3000/api/models
```

## Project Structure

```
communicator/
├── src/
│   ├── index.ts              # Main application entry
│   ├── config/
│   │   └── env.ts            # Environment configuration
│   ├── routes/
│   │   ├── models.ts         # GET /api/models
│   │   ├── chat.ts           # POST /api/chat
│   │   └── query.ts          # POST /api/query
│   ├── services/
│   │   ├── lmStudio.ts       # LM Studio client
│   │   ├── graphql.ts        # GraphQL client + introspection
│   │   └── queryGenerator.ts # LLM-powered query generation
│   ├── middleware/
│   │   ├── auth.ts           # API key authentication
│   │   ├── errorHandler.ts  # Global error handling
│   │   └── cors.ts           # CORS configuration
│   └── types/
│       └── index.ts          # TypeScript type definitions
├── schema.graphql            # Optional: GraphQL schema fallback
├── .env                      # Environment variables
├── .env.example              # Example environment variables
└── package.json
```

## Example Usage

### Get available models

```bash
curl -H "X-API-Key: your-key" \
  http://localhost:3000/api/models
```

### Send a chat message

```bash
curl -X POST -H "X-API-Key: your-key" \
  -H "Content-Type: application/json" \
  -d '{"model":"your-model","messages":[{"role":"user","content":"Hello!"}]}' \
  http://localhost:3000/api/chat
```

### Query with natural language

```bash
curl -X POST -H "X-API-Key: your-key" \
  -H "Content-Type: application/json" \
  -d '{"question":"Show me all users","model":"your-model","includeRawData":true}' \
  http://localhost:3000/api/query
```

### Query with user context (for teacher-specific queries)

```bash
curl -X POST -H "X-API-Key: your-key" \
  -H "Content-Type: application/json" \
  -d '{"question":"Show me my students","model":"your-model","userId":"user-123","userName":"John Smith"}' \
  http://localhost:3000/api/query
```

## Development

This project uses:

- **Bun** as the runtime
- **TypeScript** for type safety
- **Hono.js** for the web framework
- **LM Studio** for LLM capabilities with tool calling

## License

MIT

## Contributing

Contributions are welcome! Please open an issue or submit a pull request.
