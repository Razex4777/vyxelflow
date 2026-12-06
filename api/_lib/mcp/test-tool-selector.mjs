/**
 * Tool Selector Subagent Test
 * Tests AI-based tool selection using gemini-3.5-flash-lite
 */

import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Load env
function loadEnv() {
    try {
        const envPath = resolve(__dirname, '../../.env');
        const content = readFileSync(envPath, 'utf-8');
        const vars = {};
        for (const line of content.split('\n')) {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith('#')) continue;
            const eq = trimmed.indexOf('=');
            if (eq > 0) {
                vars[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).replace(/\r$/, '').trim();
            }
        }
        return vars;
    } catch {
        return {};
    }
}

const envVars = loadEnv();
let GEMINI_API_KEY = envVars.GEMINI_API_KEY;
if (!GEMINI_API_KEY && envVars.GEMINI_API_KEYS) {
    const keys = envVars.GEMINI_API_KEYS.split(',').map(k => k.trim()).filter(Boolean);
    if (keys.length > 0) {
        GEMINI_API_KEY = keys[0];
    }
}

const GEMINI_MODEL = 'gemini-3.5-flash-lite';

const C = {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    green: '\x1b[32m',
    blue: '\x1b[34m',
    yellow: '\x1b[33m',
    cyan: '\x1b[36m',
    red: '\x1b[31m',
    bgGreen: '\x1b[42m',
    bgBlue: '\x1b[44m',
};

// Simulated tool metadata
const mockTools = [
    { name: 'brave_search_web', provider: 'Brave Search', description: 'Search the web for information' },
    { name: 'brave_news_search', provider: 'Brave Search', description: 'Search for recent news' },
    { name: 'google_docs_create', provider: 'Google Docs', description: 'Create a new Google Doc' },
    { name: 'gmail_send_email', provider: 'Gmail', description: 'Send an email via Gmail' },
    { name: 'shopify_create_order', provider: 'Shopify', description: 'Create a new order in Shopify' },
    { name: 'slack_post_message', provider: 'Slack', description: 'Post a message to Slack' },
    { name: 'stripe_create_payment', provider: 'Stripe', description: 'Create a payment link' },
];

async function selectRelevantTools(userMessage, toolMetadata) {
    const prompt = `Given the user message and available tools, select the most relevant tools.

User message: "${userMessage}"

Available tools:
${toolMetadata.map(t => `- ${t.name}: ${t.description}`).join('\n')}

Return a JSON array of tool names that are relevant. Maximum 3 tools.`;

    const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`,
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: prompt }] }],
                generationConfig: {
                    temperature: 0.2,
                    maxOutputTokens: 1024,
                },
            }),
        }
    );

    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    
    // Parse JSON array from response
    const match = text.match(/\[[\s\S]*\]/);
    if (match) {
        return JSON.parse(match[0]);
    }
    return [];
}

async function test() {
    console.log(`${C.bgBlue}${C.bold} Tool Selector Subagent Test ${C.reset}\n`);
    
    const testCases = [
        'Search the web for latest AI news',
        'Create a document in Google Docs',
        'Send an email to customer',
        'Create a new order in Shopify',
    ];
    
    for (const message of testCases) {
        console.log(`${C.cyan}User: "${message}"${C.reset}`);
        
        const tStart = performance.now();
        const selected = await selectRelevantTools(message, mockTools);
        const tEnd = performance.now();
        
        console.log(`${C.green}Selected: ${selected.join(', ')}${C.reset}`);
        console.log(`${C.yellow}Time: ${(tEnd - tStart).toFixed(0)}ms${C.reset}\n`);
    }
    
    console.log(`${C.bgGreen}${C.bold} ✅ Tool selector subagent test complete! ${C.reset}`);
}

test().catch(console.error);
