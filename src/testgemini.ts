import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import fs from "fs";

dotenv.config();

const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY!,
});

async function main() {
    const image = fs.readFileSync("test.png");

    const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [
            {
                role: "user",
                parts: [
                    {
                        text: `
You are extracting content from a PDF page for a RAG system.

Instructions:

1. Extract ALL visible text exactly as written.
2. Preserve table rows and columns if present.
3. If there is a chart:
   - describe the chart type
   - extract labels
   - extract legends
   - extract values if visible
4. If there is a QR code, write:
   [QR Code Present]
5. Ignore decorative shapes and backgrounds.
6. Ignore stock photos unless they contain important information.
7. Do not invent missing text.
8. Return clean plain text.
            `,
                    },
                    {
                        inlineData: {
                            mimeType: "image/png",
                            data: image.toString("base64"),
                        },
                    },
                ],
            },
        ],
    });

    console.log(response.text);
}

main().catch(console.error);