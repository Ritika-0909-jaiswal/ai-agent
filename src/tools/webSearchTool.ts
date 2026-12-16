// src/tools/WebSearchTool.ts

import { ResearchService } from "../services/ResearchService";

export class WebSearchTool {
    constructor(private readonly researchService: ResearchService) { }

    async execute(query: string): Promise<any> {
        return await this.researchService.searchWeb(query);
    }

    getName(): string {
        return "web_search";
    }

    getDescription(): string {
        return "Searches the internet or external sources for information.";
    }
}