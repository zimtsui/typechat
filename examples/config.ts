import type * as TypeChat from '@zimtsui/typechat';

// 配置推理服务商 API 接入点
export const config: TypeChat.Config = {
    endpoints: {
        'gpt-6.2-sol': {
            baseUrl: 'https://api.openai.com/v1',
            model: 'gpt-6.2-sol',
            name: 'GPT-6.2 Sol',
            apiType: 'openai:responses',
        },
        'gemini-4-neon': {
            baseUrl: 'https://generativelanguage.googleapis.com',
            model: 'gemini-4-neon',
            name: 'Gemini 4 Neon',
            apiType: 'google:gemini',
        },
    },
};
export const secret: TypeChat.Secret = {
    endpoints: {
        'gpt-6.2-sol': {
            apiKey: process.env.OPENAI_API_KEY!,
        },
        'gemini-4-neon': {
            apiKey: process.env.GOOGLE_API_KEY!,
        },
    },
};
