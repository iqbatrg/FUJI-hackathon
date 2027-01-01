import assert from 'node:assert/strict';
import test from 'node:test';
import { createProviders } from './providers.mjs';

function stream(...chunks) {
  return new Response(new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
      controller.close();
    },
  }));
}

test('OpenAI timing ignores reasoning and reports usage only for a completed hint', async () => {
  const providers = createProviders({
    live: true, timeoutMs: 1000, env: { OPENAI_API_KEY: 'test-only' },
    request: async (url, options) => {
      assert.equal(url, 'https://api.openai.com/v1/responses');
      const body = JSON.parse(options.body);
      assert.equal(body.store, false);
      assert.equal(body.input[0].content[1].type, 'input_image');
      return stream(
        'data: {"type":"response.reasoning_summary_text.delta","delta":"not a hint"}\r\n\r',
        '\ndata: {"type":"response.output_text.delta","delta":"Try distributing."}\n\n',
        'data: {"type":"response.completed","response":{"usage":{"input_tokens":30,"output_tokens":5}}}\n\n',
      );
    },
  });
  let firstText = 0;
  const result = await providers.tutor('luna', { question: 'Check', image: Buffer.from('fixture') }, () => firstText++);
  assert.equal(firstText, 1);
  assert.equal(result.text, 'Try distributing.');
  assert.equal(result.usage.inputTokens, 30);
});

test('Qwen streams its finished answer and trailing usage from the Virginia endpoint', async () => {
  const providers = createProviders({
    live: true, timeoutMs: 1000, env: { QWEN_US_API_KEY: 'test-only' },
    request: async (url, options) => {
      assert.match(url, /^https:\/\/us-east-1\.maas\.qwencloudapi\.com\//);
      assert.equal(JSON.parse(options.body).stream_options.include_usage, true);
      return stream(
        'data: {"choices":[{"delta":{"reasoning_content":"not a hint"}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"Flip the inequality."},"finish_reason":"stop"}]}\n\n',
        'data: {"choices":[],"usage":{"prompt_tokens":44,"completion_tokens":6}}\n\n',
        'data: [DONE]\n\n',
      );
    },
  });
  let firstText = 0;
  const result = await providers.tutor('qwen', { question: 'Check', image: Buffer.from('fixture') }, () => firstText++);
  assert.equal(firstText, 1);
  assert.equal(result.text, 'Flip the inequality.');
  assert.equal(result.usage.outputTokens, 6);
});

test('DeepSeek OCR checks the result body even when the HTTP status is 200', async () => {
  let result = { pages: [{ text: '2x = 8', finish_reason: 'stop' }], page_count: 1 };
  const providers = createProviders({
    live: true, timeoutMs: 1000, env: { DEEPSEEK_API_KEY: 'test-only' },
    request: async (_url, options) => {
      assert.equal(options.body.get('purpose'), 'text_recognition');
      assert.equal(options.body.get('file').type, 'image/png');
      return new Response('\n\n' + JSON.stringify(result));
    },
  });
  const image = Buffer.from('fixture');
  assert.deepEqual(await providers.recognize('deepseek', image), { text: '2x = 8', units: 1 });
  result = { error: { message: 'upstream timeout' } };
  await assert.rejects(providers.recognize('deepseek', image), /no complete transcription/);
});

test('OpenRouter benchmark measures visible output and records reported dollar cost', async () => {
  const providers = createProviders({
    live: true, timeoutMs: 1000, env: { OPENROUTER_API_KEY: 'test-only' },
    request: async (url, options) => {
      assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
      assert.equal(options.headers.Authorization, 'Bearer test-only');
      const body = JSON.parse(options.body);
      assert.equal(body.model, 'qwen/qwen3.8-flash');
      assert.deepEqual(body.provider.only, ['alibaba/us-east-1']);
      assert.equal(body.provider.allow_fallbacks, false);
      assert.equal(body.stream, true);
      assert.match(body.messages.at(-1).content[1].image_url.url, /^data:image\/png;base64,/);
      return stream(
        'data: {"choices":[{"delta":{"reasoning":"not a hint"}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"Check the sign."},"finish_reason":"stop"}]}\n\n',
        'data: {"choices":[],"usage":{"prompt_tokens":3000,"completion_tokens":100,"cost":0.000497}}\n\n',
        'data: [DONE]\n\n',
      );
    },
  });
  assert.equal(providers.available('openrouter'), true);
  let firstText = 0;
  const result = await providers.tutor('openrouter', { question: 'Check', image: Buffer.from('fixture') }, () => firstText++);
  assert.equal(firstText, 1);
  assert.equal(result.text, 'Check the sign.');
  assert.equal(result.usage.costUsd, 0.000497);
});
