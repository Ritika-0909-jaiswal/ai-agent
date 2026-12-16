// src/tools/DatabaseSearchTool.ts

import { ResearchService } from "../services/ResearchService";

interface SummaryPayload {
    query: string;
    type: string | undefined;
    data: any;
    fallbackAnswer?: unknown;
}

export class DatabaseSearchTool {
    constructor(private readonly researchService: ResearchService) { }

    async execute(payload: SummaryPayload): Promise<string> {
        return await this.researchService.generateLLMSummary(payload);
    }

    getName(): string {
        return "database_search";
    }

    getDescription(): string {
        return "Converts database search results into a natural language response.";
    }
}