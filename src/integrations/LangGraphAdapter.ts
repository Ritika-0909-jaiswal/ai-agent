import type { AgentContext } from '../core/AgentContext.js';
import type { Agent } from '../core/AgentRegistry.js';

export type LangGraphNodeState = Record<string, unknown>;

export interface LangGraphNode {
  id: string;
  agentId: string;
  next?: string | ((state: LangGraphNodeState) => string);
}

/**
 * Adapter to map internal agents to LangGraph-style node graphs.
 * Replace with @langchain/langgraph when integrating fully.
 */
export class LangGraphAdapter {
  constructor(
    private readonly getAgent: (id: string) => Agent | undefined
  ) {}

  private nodes = new Map<string, LangGraphNode>();
  private entryNode?: string;

  addNode(node: LangGraphNode): this {
    this.nodes.set(node.id, node);
    if (!this.entryNode) {
      this.entryNode = node.id;
    }
    return this;
  }

  setEntry(nodeId: string): this {
    this.entryNode = nodeId;
    return this;
  }

  async run(ctx: AgentContext, initialState: LangGraphNodeState = {}): Promise<LangGraphNodeState> {
    if (!this.entryNode) {
      throw new Error('No entry node configured');
    }

    let state = { ...initialState };
    let currentNodeId: string | undefined = this.entryNode;

    while (currentNodeId) {
      const node = this.nodes.get(currentNodeId);
      if (!node) break;

      const agent = this.getAgent(node.agentId);
      if (!agent) {
        throw new Error(`Agent not found for node: ${node.agentId}`);
      }

      const result = await agent.run(ctx, state);
      state = { ...state, [`${node.id}_result`]: result };

      if (!node.next) break;

      currentNodeId =
        typeof node.next === 'function' ? node.next(state) : node.next;
    }

    return state;
  }

  toGraphDefinition(): { nodes: LangGraphNode[]; entry: string | undefined } {
    return {
      nodes: [...this.nodes.values()],
      entry: this.entryNode,
    };
  }
}
