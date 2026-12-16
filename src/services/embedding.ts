import { Pinecone } from '@pinecone-database/pinecone';
import { config } from '../config/index.js';

const pc = new Pinecone({
    apiKey: config.pinecone.apiKey
});

export async function generateEmbedding(
    text: string
) {

    const result = await pc.inference.embed({
        model: 'llama-text-embed-v2',
        inputs: [text],
        parameters: {
            inputType: 'passage'
        }
    });

    return (result.data?.[0] as any)?.values;
}