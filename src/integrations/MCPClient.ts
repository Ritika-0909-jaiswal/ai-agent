import { config } from '../config/index.js';

export interface MCPToolDescriptor {
  name: string;
  description: string;
  inputSchema?: Record<string, unknown>;
}

/**
 * MCP client stub for connecting to external MCP servers.
 * Extend with @modelcontextprotocol/sdk Client transport.
 */
export class MCPClient {
  constructor(private readonly serverUrl = config.mcp.serverUrl) {}

  isEnabled(): boolean {
    return config.mcp.enabled && Boolean(this.serverUrl);
  }

  async listTools(): Promise<MCPToolDescriptor[]> {
    if (!this.isEnabled()) {
      return [];
    }

    const response = await fetch(`${this.serverUrl}/tools`, {
      signal: AbortSignal.timeout(config.research.requestTimeoutMs),
    });

    if (!response.ok) {
      throw new Error(`MCP list tools failed: ${response.status}`);
    }

    return response.json() as Promise<MCPToolDescriptor[]>;
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    if (!this.isEnabled()) {
      throw new Error('MCP is not enabled. Set MCP_ENABLED=true and MCP_SERVER_URL.');
    }

    const response = await fetch(`${this.serverUrl}/tools/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(config.research.requestTimeoutMs),
    });

    if (!response.ok) {
      throw new Error(`MCP tool "${name}" failed: ${response.status}`);
    }

    return response.json();
  }
}
