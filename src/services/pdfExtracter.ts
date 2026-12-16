import fs from "fs";
import crypto from "crypto";
import zlib from "zlib";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import { GoogleGenAI } from "@google/genai";
import { createCanvas, Image } from "canvas";
;(globalThis as any).Image = Image;
try {
    (globalThis as any).HTMLImageElement = Image;
    const tmp = createCanvas(1, 1);
    (globalThis as any).HTMLCanvasElement = tmp.constructor;
} catch (e) {
}
import dotenv from "dotenv";

dotenv.config();

export interface VisualBlock {
    page: number;
    kind: "table" | "chart" | "scanned_text";
    content: string;
    confidence: "high" | "low";
}

export interface PageExtractionResult {
    fullText: string;
    visualBlocks: VisualBlock[];
    stats: {
        totalPages: number;
        pagesWithVision: number;
        visionCallsMade: number;
        visionCallsCachedHit: number;
        elapsedMs: number;
    };
}


if (!process.env.GEMINI_API_KEY) {
    console.error("GEMINI_API_KEY is not set. Set it in environment variables.");
    throw new Error("GEMINI_API_KEY missing");
}

const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
});


const VISION_CONCURRENCY = Number(process.env.VISION_CONCURRENCY || 3);
const MIN_IMAGE_DIMENSION = 40;

const visionCache = new Map<string, VisualBlock | null>();

const VISION_SYSTEM_PROMPT = `
You are an advanced document parsing engine specialized in layout analysis. Analyze the provided page image and extract data blocks structurally.

Rules:
1. TABLES: Convert into accurate Markdown tables. Match rows and columns exactly.
2. CHARTS / GRAPHS: Extract the underlying data structure. Carefully cross-reference the heights of bars or points against the y-axis and x-axis labels. If a value falls between grid lines, calculate the closest logical estimate based on the axis scale. Cross-reference with any companion pictographs or text blocks on the page to ensure numbers match.
3. SCANNED TEXT: Provide a verbatim transcription of text blocks.

Output valid JSON matching this schema:
{
  "blocks": [
    {
      "kind": "table" | "chart" | "scanned_text",
      "confidence": "high" | "low",
      "content": "The generated markdown table, chart data summary, or extracted text"
    }
  ]
}

If no tables, charts, or text blocks require extraction, return an empty array: {"blocks": []}.
`;

function hashImage(buffer: Buffer): string {
    return crypto.createHash("sha256").update(buffer).digest("hex");
}

function crc32(buf: Buffer): number {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
        crc ^= buf[i];
        for (let j = 0; j < 8; j++) {
            crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
        }
    }
    return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
    const typeBuf = Buffer.from(type, "ascii");
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);

    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);

    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRgbaToPng(width: number, height: number, rgba: Buffer): Buffer {
    const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8;
    ihdr[9] = 6;
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;

    const stride = width * 4;
    const raw = Buffer.alloc((stride + 1) * height);

    for (let y = 0; y < height; y++) {
        raw[y * (stride + 1)] = 0;
        rgba.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
    }

    const idat = zlib.deflateSync(raw);

    return Buffer.concat([
        signature,
        pngChunk("IHDR", ihdr),
        pngChunk("IDAT", idat),
        pngChunk("IEND", Buffer.alloc(0)),
    ]);
}


function toRgbaBuffer(image: any): Buffer | null {
    const src = image.data;
    if (!src) return null;

    const pixelCount = image.width * image.height;
    const bytesPerPixel = Math.max(1, Math.round(src.length / pixelCount));

    const out = Buffer.alloc(pixelCount * 4);

    for (let p = 0; p < pixelCount; p++) {
        const s = p * bytesPerPixel;
        const d = p * 4;

        if (bytesPerPixel >= 3) {
            out[d] = src[s];
            out[d + 1] = src[s + 1];
            out[d + 2] = src[s + 2];
            out[d + 3] = 255;
        } else {
            const v = src[s];
            out[d] = v;
            out[d + 1] = v;
            out[d + 2] = v;
            out[d + 3] = 255;
        }
    }

    return out;
}

function getPageObject(page: any, key: string): Promise<any> {
    return new Promise((resolve) => {
        page.objs.get(key, (obj: any) => resolve(obj ?? null));
    });
}


class NodeCanvasFactory {
    create(width: number, height: number) {
        const canvas = createCanvas(width, height);
        const context = canvas.getContext("2d");
        return { canvas, context } as any;
    }

    reset(canvasAndContext: any, width: number, height: number) {
        canvasAndContext.canvas.width = width;
        canvasAndContext.canvas.height = height;
    }

    destroy(canvasAndContext: any) {
    }
}


async function callVisionModel(
    base64Image: string,
    pageNum: number,
    label: string
): Promise<VisualBlock | null> {
    try {
        console.debug(`[Vision] Calling Gemini for page ${pageNum} (${label})`);

        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: [
                {
                    role: "user",
                    parts: [
                        { text: VISION_SYSTEM_PROMPT + "\n\n" + label },
                        {
                            inlineData: {
                                mimeType: "image/png",
                                data: base64Image,
                            },
                        },
                    ],
                },
            ],
        });

        // Response shape may vary across SDK versions — check common places
        const raw = (response as any).text || (response as any).output?.[0]?.content?.map((c: any) => c.text).join("\n") || null;

        if (!raw) {
            console.debug(`[Vision] No text returned by Gemini for page ${pageNum}`);
            return null;
        }

        // extract the first balanced JSON object from the model output
        function extractFirstJson(s: string): string | null {
            const start = s.indexOf("{");
            if (start === -1) return null;
            let depth = 0;
            for (let i = start; i < s.length; i++) {
                const ch = s[i];
                if (ch === "{") depth++;
                else if (ch === "}") depth--;

                if (depth === 0) {
                    return s.slice(start, i + 1);
                }
            }
            return null;
        }

        const jsonStr = extractFirstJson(String(raw));
        if (!jsonStr) {
            console.debug(`[Vision] No JSON object found in Gemini output for page ${pageNum}`);
            return null;
        }

        let parsed: any;
        try {
            parsed = JSON.parse(jsonStr);
        } catch (err) {
            console.debug(`[Vision] Failed parsing JSON from Gemini for page ${pageNum}`, err);
            return null;
        }

        if (!parsed?.kind || parsed.kind === "none") {
            return null;
        }

        return {
            page: pageNum,
            kind: parsed.kind,
            content: String(parsed.content || ""),
            confidence: parsed.confidence === "high" ? "high" : "low",
        };
    } catch (err) {
        console.error(`[Gemini Error] Page ${pageNum}`, err);
        return null;
    }
}

async function runWithConcurrency<T, R>(
    items: T[],
    limit: number,
    worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
    const results: R[] = [];
    let index = 0;

    async function runner() {
        while (index < items.length) {
            const i = index++;
            results[i] = await worker(items[i], i);
        }
    }

    await Promise.all(Array.from({ length: limit }, runner));
    return results;
}

export async function extractTextFromPdf(pdfPath: string): Promise<PageExtractionResult> {
    const startTime = Date.now();

    const data = new Uint8Array(fs.readFileSync(pdfPath));
    const pdfDoc = await pdfjsLib.getDocument({ data }).promise;

    const pageTexts: string[] = [];

    const images: any[] = [];

    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
        const page = await pdfDoc.getPage(pageNum);

        console.info(`[PDF] Processing page ${pageNum}/${pdfDoc.numPages}`);

        let text = "";
        try {
            const txt = await page.getTextContent();
            text = (txt.items || []).map((i: any) => i.str).join(" ").trim();
        } catch (e) {
            console.debug(`[PDF] getTextContent failed on page ${pageNum}`, e);
            text = "";
        }

        pageTexts.push(text);

        if (!text || text.length < 20) {
            console.debug(`[PDF] Page ${pageNum} has low/empty extracted text; will fallback to rendering`);
        }

        const opList = await page.getOperatorList();

        for (let i = 0; i < opList.fnArray.length; i++) {
            const isImg =
                opList.fnArray[i] === pdfjsLib.OPS.paintImageXObject ||
                opList.fnArray[i] === pdfjsLib.OPS.paintInlineImageXObject;

            if (!isImg) continue;

            const key = opList.argsArray[i][0];
            const img = await getPageObject(page, key);

            if (!img || !img.width || !img.height) continue;
            if (img.width < MIN_IMAGE_DIMENSION || img.height < MIN_IMAGE_DIMENSION) continue;

            const rgba = toRgbaBuffer(img);
            if (!rgba) continue;

            const png = encodeRgbaToPng(img.width, img.height, rgba);

            images.push({
                page: pageNum,
                png,
            });
        }

        const foundImagesForPage = images.some((it) => it.page === pageNum);
        if (!foundImagesForPage || !text || text.length < 20) {
            try {
                const viewport = page.getViewport({ scale: 2.0 });
                const canvasFactory = new NodeCanvasFactory();
                const canvasAndContext: any = canvasFactory.create(Math.ceil(viewport.width), Math.ceil(viewport.height));
                const pngBuffer = canvasAndContext.canvas.toBuffer("image/png");
                if (pngBuffer && pngBuffer.length > 100) {
                    images.push({ page: pageNum, png: pngBuffer });
                    console.debug(`[PDF] Rendered page ${pageNum} to PNG (fallback)`);
                }
            } catch (e) {
                console.debug(`[PDF] Failed rendering page ${pageNum} fallback`, e);
            }
        }
    }

    let cacheHits = 0;
    const visualResults = await runWithConcurrency(
        images,
        VISION_CONCURRENCY,
        async (img) => {
            const hash = hashImage(img.png);

            if (visionCache.has(hash)) {
                cacheHits++;
                return visionCache.get(hash)!;
            }

            const base64 = img.png.toString("base64");

            const result = await callVisionModel(base64, img.page, `page ${img.page} image`);

            visionCache.set(hash, result);
            return result;
        }
    );

    const visualBlocks = visualResults.filter(Boolean) as VisualBlock[];

    return {
        fullText: pageTexts.join("\n"),
        visualBlocks,
        stats: {
            totalPages: pdfDoc.numPages,
            pagesWithVision: new Set(images.map((i) => i.page)).size,
            visionCallsMade: visionCache.size,
            visionCallsCachedHit: cacheHits,
            elapsedMs: Date.now() - startTime,
        },
    };
}