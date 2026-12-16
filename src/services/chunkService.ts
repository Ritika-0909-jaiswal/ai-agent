import type { VisualBlock } from "./pdfExtracter";

export interface RagChunk {
    text: string;
    metadata: {
        chunkType: "text" | "table" | "chart" | "scanned_text";
        page?: number;
        confidence?: "high" | "low";
    };
}

export function chunkText(text: string, maxLength: number = 800, overlapSentences: number = 1
): string[] {
    const sentences = text
        .replace(/\s+/g, " ")
        .split(/(?<=[.?!])\s+/);

    const chunks: string[] = [];
    let currentChunk: string[] = [];
    let currentLength = 0;
    
    for (const sentence of sentences) {
        if ((currentLength + sentence.length) > maxLength) {
            if (currentChunk.length > 0) {
                chunks.push(currentChunk.join(" "));
            }
            currentChunk = currentChunk.slice(-overlapSentences);

            currentLength = currentChunk.join(" ").length;
        }

        currentChunk.push(sentence);
        currentLength += sentence.length + 1;
    }

    if (currentChunk.length) {
        chunks.push(currentChunk.join(" ").trim());
    }

    return chunks;
}

function labelFor(kind: VisualBlock["kind"]): string {
    if (kind === "table") return "TABLE";
    if (kind === "chart") return "CHART/GRAPH";
    return "SCANNED TEXT";
}

export function chunkVisualBlock(block: VisualBlock, maxLength: number = 1500): RagChunk[] {
    const header = `[${labelFor(block.kind)} extracted from page ${block.page}]\n`;
    const fullContent = header + block.content;

    if (fullContent.length <= maxLength) {
        return [
            {
                text: fullContent,
                metadata: { chunkType: block.kind, page: block.page, confidence: block.confidence }
            }
        ];
    }

    const lines = block.content.split("\n").filter((l) => l.trim());
    const headerLines = block.kind === "table" ? lines.slice(0, 2).join("\n") : "";
    const bodyLines = block.kind === "table" ? lines.slice(2) : lines;

    const chunks: RagChunk[] = [];
    let current = header + (headerLines ? headerLines + "\n" : "");

    for (const line of bodyLines) {
        if ((current + line).length > maxLength) {
            chunks.push({
                text: current.trim(),
                metadata: { chunkType: block.kind, page: block.page, confidence: block.confidence }
            });
            current = header + (headerLines ? headerLines + "\n" : "") + line + "\n";
        } else {
            current += line + "\n";
        }
    }

    if (current.trim()) {
        chunks.push({
            text: current.trim(),
            metadata: { chunkType: block.kind, page: block.page, confidence: block.confidence }
        });
    }

    return chunks;
}

export function buildAllChunks(
    rawText: string,
    visualBlocks: VisualBlock[],
    maxTextLength: number = 800
): RagChunk[] {
    const textChunks: RagChunk[] = chunkText(rawText, maxTextLength)
        .filter((t) => t.length > 0)
        .map((t) => ({ text: t, metadata: { chunkType: "text" as const } }));

    const visualChunks: RagChunk[] = visualBlocks.flatMap((b) => chunkVisualBlock(b));

    return [...textChunks, ...visualChunks];
}