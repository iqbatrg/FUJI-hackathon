export const openRouterChatUrl = 'https://openrouter.ai/api/v1/chat/completions';

// Use the same model, route and reasoning setting in the notebook and the benchmark.
export const openRouterQwen = {
  model: 'qwen/qwen3.8-flash',
  reasoning: { enabled: false },
  provider: {
    only: ['alibaba/us-east-1'],
    allow_fallbacks: false,
    require_parameters: true,
  },
};
