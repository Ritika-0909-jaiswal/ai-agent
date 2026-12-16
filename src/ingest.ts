import { Pinecone } from '@pinecone-database/pinecone';
import OpenAI from 'openai';
import * as fs from 'fs';
const pdf = require('pdf-parse') as any;

// Initialize Pinecone and your Google Colab connection
const pc = new Pinecone({ apiKey: process.env.PINECONE_API_KEY! });
const index = pc.index(process.env.PINECONE_INDEX_NAME!);

const visionClient = new OpenAI({
    baseURL: process.env.VISION_BASE_URL, // Points to your Ngrok URL: https://xxxx.ngrok-free.app/v1
    apiKey: 'ollama'
});

// Capture the PDF path directly from the command line argument (.\multimedia.pdf)
const pdfPath = process.argv[2];

async function runIngestion() {
    if (!pdfPath) {
        console.error("❌ Please provide a PDF file path. Example: npx tsx ingestPdf.ts .\\multimedia.pdf");
        return;
    }

    try {
        console.log(`📖 Reading local file: ${pdfPath}...`);
        const dataBuffer = fs.readFileSync(pdfPath);

        // Parse PDF text structure
        const parsedPdf = await pdf(dataBuffer);
        const extractedText = parsedPdf.text.trim();

        if (!extractedText) {
            throw new Error("PDF contains no readable plain text layout.");
        }

        console.log("🔄 Generating embeddings via Pinecone Inference (1024 Dimensions)...");

        // Generate the matching 1024-dimension vector array using your inference model
        const embeddingResult = await pc.inference.embed({
            model: 'multilingual-e5-large',
            inputs: [extractedText]
        });

        const vectorValues = (embeddingResult.data[0] as any).values;

        if (!vectorValues) {
            throw new Error("Failed to extract vector matrix values from inference endpoint.");
        }

        console.log(`📦 Upserting data into Pinecone Index: ${process.env.PINECONE_INDEX_NAME}...`);

        await index.upsert({
            records: [{
                id: `pdf_doc_${Date.now()}`,
                values: vectorValues,
                metadata: {
                    text: extractedText, // Your main Groq client model reads this later
                    source: pdfPath
                }
            }]
        });

        console.log("✅ Data successfully saved in Pinecone vector database!");
    } catch (error) {
        console.error("❌ Ingestion failed:", error);
    }
}

runIngestion();