import dotenv from 'dotenv';
import OpenAI from 'openai';

// Load environment variables from .env before reading OPENAI_API_KEY
dotenv.config();

if (!process.env.OPENAI_API_KEY) {
  throw new Error('OPENAI_API_KEY is not set');
}

export const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});
