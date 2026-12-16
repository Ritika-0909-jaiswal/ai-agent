import path from "path";
import fs from "fs";
import Tesseract from "tesseract.js";
import { extractTextFromPdf } from "./pdfExtracter";
import { buildAllChunks, type RagChunk } from "./chunkService";
import { generateEmbedding } from "./embedding";
import { index } from "./pineconeService";

const EMBED_CONCURRENCY = Number(process.env.EMBED_CONCURRENCY || 5);

async function runWithConcurrency<T>(
    items: T[],
    limit: number,
    worker: (item: T, index: number) => Promise<void>
): Promise<void> {
    let cursor = 0;
    async function next(): Promise<void> {
        const i = cursor++;
        if (i >= items.length) return;
        await worker(items[i], i);
        return next();
    }
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => next()));
}

async function ingestPdf(relativeFilePath: string) {
    const absolutePath = path.resolve(relativeFilePath);
    const fileExtension = path.extname(absolutePath).toLowerCase();
    const startedAt = Date.now();

    console.log(`Reading file from ${absolutePath}`);

    let rawText = "";
    let chunks: RagChunk[] = [];

    try {
        if ([".png", ".jpg", ".jpeg", ".webp", ".tiff", ".bmp"].includes(fileExtension)) {
            // Standalone image upload — Tesseract OCR path is unchanged.
            console.log("Processing as image file using Tesseract OCR...");
            const ocrResult = await Tesseract.recognize(absolutePath, "eng");
            rawText = ocrResult.data.text;
            chunks = buildAllChunks(rawText, []);
        } else if (fileExtension === ".pdf") {
            console.log("Processing as PDF file...");

            const { fullText, visualBlocks, stats } = await extractTextFromPdf(absolutePath);
            rawText = fullText;

            console.log(
                `[Stats] ${stats.totalPages} page(s) | ${stats.pagesWithVision} needed vision | ` +
                `${stats.visionCallsMade} model call(s), ${stats.visionCallsCachedHit} served from cache | ` +
                `extraction took ${(stats.elapsedMs / 1000).toFixed(1)}s`
            );
            console.log(
                `Extracted ${visualBlocks.length} table/chart/scanned block(s), ` +
                `${visualBlocks.filter((b) => b.confidence === "low").length} flagged low-confidence`
            );

            chunks = buildAllChunks(fullText, visualBlocks);
        } else {
            throw new Error(`Unsupported file format: ${fileExtension}`);
        }
    } catch (error) {
        console.error("Extraction failed, aborting ingestion:", error);
        return;
    }

    if (!rawText.trim() && chunks.length === 0) {
        console.error("Extracted text content is empty — nothing to ingest");
        return;
    }

    console.log(`Generated ${chunks.length} chunk(s) total`);

    let successCount = 0;
    let failCount = 0;

    await runWithConcurrency(chunks, EMBED_CONCURRENCY, async (chunk, i) => {
        try {
            const values = await generateEmbedding(chunk.text);
            if (!values) {
                console.warn(`Chunk ${i + 1}: embedding returned no vector, skipping`);
                failCount++;
                return;
            }

            await index.upsert({
                records: [
                    {
                        id: `doc-${Date.now()}-${i}`,
                        values,
                        metadata: {
                            // Same field name ('text') your ResearchService.ts already
                            // reads via match.metadata?.text — no change needed there.
                            text: chunk.text,
                            source: relativeFilePath,
                            chunkType: chunk.metadata.chunkType,
                            ...(chunk.metadata.page !== undefined ? { page: chunk.metadata.page } : {}),
                            ...(chunk.metadata.confidence ? { confidence: chunk.metadata.confidence } : {})
                        }
                    }
                ]
            });

            successCount++;
        } catch (err) {
            failCount++;
            console.error(`Chunk ${i + 1} failed (continuing with remaining chunks):`, err);
        }
    });

    const totalSeconds = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log(
        `Ingestion finished in ${totalSeconds}s: ${successCount} stored, ${failCount} failed out of ${chunks.length}`
    );
}

const targetFile = process.argv[2] || "./multimedia.pdf";
ingestPdf(targetFile);