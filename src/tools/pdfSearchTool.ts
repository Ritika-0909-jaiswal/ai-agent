// src/tools/PdfSearchTool.ts

import { ResearchService } from "../services/ResearchService";

export class PdfSearchTool {
    constructor(private readonly researchService: ResearchService) { }

    /**
     * Tool Name: PDF Search
     * Description:
     * Searches the uploaded PDF using the RAG pipeline and
     * returns a natural language answer.
     */
    async execute(question: string): Promise<string> {
        return await this.researchService.executeRagSearch(question);
    }

    /**
     * Optional metadata.
     * This becomes useful later when building an AI agent.
     */
    getName(): string {
        return "pdf_search";
    }

    getDescription(): string {
        return "Searches the uploaded PDF knowledge base using RAG.";
    }
}