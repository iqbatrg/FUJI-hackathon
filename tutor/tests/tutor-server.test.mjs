import assert from 'node:assert/strict';
import test from 'node:test';
import { getTutorStatus, postTutor, postVoice } from '../src/lib/tutor-server.mjs';

function request(body, accessCode) {
  return new Request('http://localhost/api/tutor', {
    method: 'POST',
    headers: accessCode ? { 'x-fuji-access': accessCode } : {},
    body: JSON.stringify(body),
  });
}

test('live tutor is opt-in, stays gated in production, and sends only the selected payload', async () => {
  const vars = ['NODE_ENV', 'FUJI_TUTOR_PROVIDER', 'FUJI_TUTOR_ACCESS_CODE', 'OPENAI_API_KEY'];
  const prior = vars.map(name => process.env[name]);
  const originalFetch = globalThis.fetch;
  const calls = [];
  try {
    process.env.NODE_ENV = 'production';
    process.env.FUJI_TUTOR_PROVIDER = 'openai';
    process.env.OPENAI_API_KEY = 'synthetic-test-key';
    delete process.env.FUJI_TUTOR_ACCESS_CODE;
    globalThis.fetch = async (...args) => {
      calls.push(args);
      return Response.json({
        status: 'completed',
        output: [{ content: [{ type: 'output_text', text: JSON.stringify({
          status: 'hint', reading: '4x = 12', hint: 'How can you undo multiplication by 4?', speech: 'How do you undo multiplication by four?',
        }) }] }],
      });
    };
    assert.deepEqual(await getTutorStatus().json(), { ready: false, accessCodeRequired: false, audioInput: false });
    assert.equal((await postTutor(request({ question: 'Check it' }))).status, 503);
    process.env.FUJI_TUTOR_ACCESS_CODE = 'synthetic-code';
    assert.deepEqual(await getTutorStatus().json(), { ready: true, accessCodeRequired: true, audioInput: true });
    assert.equal((await postTutor(request({ question: 'Check it' }))).status, 401);
    assert.equal((await postTutor(request({ question: 'Check it', image: 'https://example.com' }, 'synthetic-code'))).status, 400);
    assert.equal(calls.length, 0);
    const image = 'data:image/jpeg;base64,YWJj';
    const response = await postTutor(request({ question: 'Check it', image, unrelatedNotebook: 'private' }, 'synthetic-code'));
    assert.equal(response.status, 200);
    assert.equal((await response.json()).status, 'hint');
    assert.equal(calls[0][0], 'https://api.openai.com/v1/responses');
    const sent = JSON.parse(calls[0][1].body);
    assert.equal(sent.store, false);
    assert.deepEqual(sent.input[0].content.map(item => item.type), ['input_text', 'input_image']);
    assert.equal(sent.input[0].content[1].image_url, image);
    assert.doesNotMatch(JSON.stringify(sent), /unrelatedNotebook|synthetic-code|synthetic-test-key/);
  } finally {
    globalThis.fetch = originalFetch;
    prior.forEach((value, index) => {
      if (value === undefined) delete process.env[vars[index]];
      else process.env[vars[index]] = value;
    });
  }
});

test('OpenRouter handles vision, text, and silent checks without switching endpoint or uploading audio', async (t) => {
  const env = { NODE_ENV: 'production', FUJI_TUTOR_PROVIDER: 'openrouter',
    FUJI_TUTOR_ACCESS_CODE: 'pilot', OPENROUTER_API_KEY: 'fixture-key' };
  const saved = Object.entries(env).map(([name, value]) => {
    const original = process.env[name];
    process.env[name] = value;
    return [name, original];
  });
  t.after(() => {
    for (const [name, value] of saved) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  let calls = 0;
  let sentSchema;
  let reply = { status: 'hint', reading: 'x+2=3', hint: 'Subtract $2$.', speech: 'Subtract two.' };
  let upstreamStatus = 200;
  const image = 'data:image/jpeg;base64,YWJj';
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(options.headers.Authorization, 'Bearer fixture-key');
    const body = JSON.parse(options.body);
    assert.equal(body.model, 'qwen/qwen3.8-flash');
    assert.deepEqual(body.provider, {
      only: ['alibaba/us-east-1'], allow_fallbacks: false, require_parameters: true,
    });
    assert.deepEqual(body.reasoning, { enabled: false });
    assert.equal(body.enable_thinking, undefined);
    assert.equal(body.response_format.type, 'json_schema');
    sentSchema = body.response_format.json_schema.schema;
    if (body.messages[0].content.endsWith('AUTOMATIC CHECK.')) assert.equal(body.messages.length, 2);
    const scope = calls === 5 ? 'selected region' : body.messages.at(-1).content[0].text === 'Check image'
      ? 'current annotated notebook page' : 'No worksheet image is attached';
    assert.ok(body.messages[0].content.includes(scope));
    const content = body.messages.at(-1).content;
    assert.equal(content[0].type, 'text');
    assert.deepEqual(content.slice(1), content[0].text === 'Check image'
      ? [{ type: 'image_url', image_url: { url: image } }] : []);
    calls++;
    if (upstreamStatus !== 200) return Response.json({ error: { message: 'upstream details' } }, { status: upstreamStatus });
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(reply) } }] });
  });
  assert.deepEqual(await getTutorStatus().json(), { ready: true, accessCodeRequired: true, audioInput: false });
  assert.equal((await postTutor(request({ question: 'Check' }))).status, 401);
  assert.equal((await postVoice(request({}, 'pilot'))).status, 503);
  assert.equal(calls, 0);

  const hint = await postTutor(request({ question: 'Check image', image }, 'pilot'));
  assert.deepEqual(await hint.json(), reply);
  const text = await postTutor(request({ question: 'How do I isolate x?' }, 'pilot'));
  assert.deepEqual(await text.json(), reply);
  upstreamStatus = 402;
  const failed = await postTutor(request({ question: 'Check' }, 'pilot'));
  assert.equal(failed.status, 502);
  const { error } = await failed.json();
  assert.match(error, /credits/);
  assert.doesNotMatch(error, /upstream details|fixture-key/);

  upstreamStatus = 200;
  reply = { status: 'quiet', reading: '', hint: '', speech: '' };
  const quiet = await postTutor(request({ question: 'Check image', image, automatic: true }, 'pilot'));
  assert.deepEqual(await quiet.json(), { status: 'quiet' });
  reply = { observation: 'unreadable', status: 'clarify', reading: '', hint: 'Which angle is labeled?', speech: 'Which angle is labeled?' };
  const unclear = await postTutor(request({ question: 'Check image', image, automatic: true }, 'pilot'));
  assert.deepEqual(await unclear.json(), { status: 'clarify' });
  delete reply.observation;
  const manual = await postTutor(request({ question: 'Check image', image, imageScope: 'selection' }, 'pilot'));
  assert.deepEqual(await manual.json(), reply);
  reply = { status: 'hint', reading: '', hint: 'Check the angle sum.', speech: 'Check the angle sum.' };
  const unrelated = await postTutor(request({ question: 'Check image', image, automatic: true }, 'pilot'));
  assert.deepEqual(await unrelated.json(), { status: 'quiet' }, 'an unsolicited reply needs a confirmed wrong step');
  reply.observation = 'specific_wrong_step';
  const updated = await postTutor(request({
    question: 'Check image', image, automatic: true, history: [{ role: 'assistant', text: 'Which angle is labeled?' }],
  }, 'pilot'));
  assert.deepEqual(await updated.json(), {
    status: 'hint', reading: '', hint: 'Check the angle sum.', speech: 'Check the angle sum.',
  });
  assert.equal(calls, 8);

  const automaticCheck = async allowEncouragement => (await postTutor(request({
    question: 'Check image', image, automatic: true, allowEncouragement,
  }, 'pilot'))).json();
  const praise = { status: 'encourage', reading: 'x + 2 = 3', hint: 'Good job keeping both sides equal.', speech: 'Good job keeping both sides equal.' };
  reply = { observation: 'correct', ...praise };
  assert.deepEqual(await automaticCheck(false), { status: 'quiet' });
  assert.ok(!sentSchema.properties.status.enum.includes('encourage'));
  assert.deepEqual(await automaticCheck(true), praise);
  assert.ok(sentSchema.properties.status.enum.includes('encourage'));
  reply = { observation: 'correct', status: 'quiet', reading: 'x + 2 = 3', hint: '', speech: '' };
  assert.equal((await automaticCheck(true)).speech, 'That step checks out. Keep going.');
  reply = { observation: 'unrelated_or_incomplete', ...praise };
  assert.deepEqual(await automaticCheck(true), { status: 'quiet' });
  reply = { observation: 'specific_wrong_step', status: 'hint', reading: '', hint: 'Check the signs.', speech: 'Check the signs.' };
  assert.equal((await automaticCheck(true)).hint, 'Check the signs.');
});
