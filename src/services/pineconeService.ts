import { Pinecone } from '@pinecone-database/pinecone';
import { config } from '../config/index.js';

const pc = new Pinecone({
    apiKey: config.pinecone.apiKey
});

export const index = pc.index(
    config.pinecone.indexName
);

