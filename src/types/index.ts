// Environment configuration
export interface Env {
  LM_STUDIO_ENDPOINT: string;
  GRAPHQL_ENDPOINT: string;
  GRAPHQL_API_KEY?: string;
  PORT: string;
  NODE_ENV: string;
  API_KEYS: string;
}

// LM Studio types (OpenAI-compatible)
export interface LMStudioModel {
  id: string;
  object: string;
  created: number;
  owned_by: string;
}

export interface LMStudioModelsResponse {
  object: string;
  data: LMStudioModel[];
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
}

export interface ToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface ChatCompletionRequest {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  max_tokens?: number;
  tools?: Tool[];
  tool_choice?: string | { type: 'function'; function: { name: string } };
}

export interface Tool {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, any>;
  };
}

export interface ChatCompletionResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: ChatMessage;
    finish_reason: string;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

// GraphQL types
export interface GraphQLRequest {
  query: string;
  variables?: Record<string, any>;
}

export interface GraphQLResponse<T = any> {
  data?: T;
  errors?: Array<{
    message: string;
    locations?: Array<{ line: number; column: number }>;
    path?: string[];
  }>;
}

// API Request/Response types
export interface ModelsResponse {
  models: Array<{
    id: string;
    name: string;
    available: boolean;
  }>;
}

export interface QueryRequest {
  question: string;
  model: string;
  includeRawData?: boolean;
}

export interface QueryResponse {
  question: string;
  explanation: string;
  graphqlQuery: string;
  rawData?: any;
  timestamp: string;
}

// Error types
export interface ApiError {
  error: string;
  message: string;
  details?: any;
}
