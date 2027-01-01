import assert from 'node:assert/strict';
import test from 'node:test';
import { postTutor, postVoice } from '../src/lib/tutor-server.mjs';

function audio(type = 'audio/mp4', bytes = new Uint8Array([1, 2, 3])) {
  return new Request('http://localhost/api/transcribe', {
    method: 'POST', headers: { 'Content-Type': type, 'x-fuji-access': 'test' }, body: bytes,
  });
}

test('voice and silent automatic checks use the configured provider and honor pilot access', async t => {
  const env = { ...process.env };
  const savedFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = savedFetch;
    for (const key of ['FUJI_TUTOR_PROVIDER', 'OPENAI_API_KEY', 'QWEN_US_API_KEY', 'FUJI_TUTOR_ACCESS_CODE']) {
      if (env[key] === undefined) delete process.env[key];
      else process.env[key] = env[key];
    }
  });
  Object.assign(process.env, {
    FUJI_TUTOR_PROVIDER: 'openai', OPENAI_API_KEY: 'fixture', QWEN_US_API_KEY: 'fixture',
    FUJI_TUTOR_ACCESS_CODE: 'test',
  });
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/transcriptions')) return Response.json({ text: ' Check my denominator. ' });
    const quiet = JSON.stringify({ status: 'quiet', hint: '', reading: '', speech: '' });
    return url.endsWith('/responses')
      ? Response.json({ status: 'completed', output: [{ content: [{ type: 'output_text', text: quiet }] }] })
      : Response.json({ choices: [{ finish_reason: 'stop', message: { content: quiet } }] });
  };

  const noAccess = audio();
  noAccess.headers.delete('x-fuji-access');
  assert.equal((await postVoice(noAccess)).status, 401);
  assert.equal((await postVoice(audio('application/octet-stream'))).status, 415);
  assert.equal((await postVoice(audio('audio/mp4', new Uint8Array()))).status, 400);
  assert.equal((await postVoice(audio('audio/webm', new Uint8Array(3_000_001)))).status, 413);
  assert.equal(calls.length, 0);

  for (const type of ['audio/mp4', 'audio/webm;codecs=opus']) {
    const result = await postVoice(audio(type));
    assert.equal(result.status, 200);
    assert.deepEqual(await result.json(), { text: 'Check my denominator.' });
    const { url, options } = calls.at(-1);
    assert.equal(url, 'https://api.openai.com/v1/audio/transcriptions');
    assert.equal(options.body.get('file').size, 3);
    assert.equal(options.body.get('file').type, type.split(';')[0]);
    assert.equal(options.body.get('model'), 'gpt-4o-mini-transcribe');
  }

  const check = automatic => new Request('http://localhost/api/tutor', {
    method: 'POST', headers: { 'x-fuji-access': 'test' },
    body: JSON.stringify({ automatic, question: 'Check my work.', image: 'data:image/jpeg;base64,YWJj' }),
  });
  for (const provider of ['openai', 'qwen']) {
    process.env.FUJI_TUTOR_PROVIDER = provider;
    assert.deepEqual(await (await postTutor(check(true))).json(), { status: 'quiet' });
    const sent = JSON.parse(calls.at(-1).options.body);
    assert.match(sent.instructions ?? sent.messages[0].content, /AUTOMATIC CHECK/);
    assert.equal((await postTutor(check(false))).status, 502, 'manual questions require an actual answer');
  }
  assert.equal((await postVoice(audio())).status, 503, 'never send audio to another provider');
});
