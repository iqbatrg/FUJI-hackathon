import test from 'node:test';
import assert from 'node:assert/strict';
import { recordQuestion } from '../src/lib/voice.mjs';

function mockBrowser(t) {
  const saved = ['window', 'navigator', 'MediaRecorder'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  t.after(() => {
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  const microphone = Promise.withResolvers();
  const track = { stops: 0, stop() { this.stops++; } };
  const stream = { getTracks: () => [track] };
  const device = { getUserMedia: () => microphone.promise };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: device } });
  globalThis.window = globalThis;
  globalThis.MediaRecorder = class {
    static isTypeSupported(type) { return type === 'audio/mp4'; }
    start() { this.state = 'recording'; }
    stop() {
      this.state = 'inactive';
      queueMicrotask(() => {
        this.ondataavailable({ data: new Blob(['test audio']) });
        this.onstop();
      });
    }
  };
  const replies = [];
  const errors = [];
  const ready = Promise.withResolvers();
  const recording = recordQuestion({
    useDictation: false, onReady: ready.resolve,
    onResult: result => replies.push(result), onError: error => errors.push(error),
  });
  t.after(() => recording.cancel());
  return { recording, track, allow: () => microphone.resolve(stream), ready: ready.promise, replies, errors };
}

test('releasing before the permission prompt completes cannot leave the mic running or submit audio', async t => {
  const mic = mockBrowser(t);
  await Promise.resolve();
  mic.recording.release();
  mic.allow();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(mic.track.stops, 1);
  assert.equal(mic.replies.length, 0);
  assert.equal(mic.errors.length, 1);
});

test('release finalizes a single clip and closes the microphone exactly once', async t => {
  const mic = mockBrowser(t);
  mic.allow();
  await mic.ready;
  mic.recording.release();
  mic.recording.release();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(mic.replies.length, 1);
  assert.equal(mic.replies[0].type, 'audio/mp4');
  assert.equal(await mic.replies[0].text(), 'test audio');
  assert.equal(mic.track.stops, 1);
  assert.deepEqual(mic.errors, []);
});

test('cancelling a recording discards late audio events', async t => {
  const mic = mockBrowser(t);
  mic.allow();
  await mic.ready;
  mic.recording.cancel();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(mic.track.stops, 1);
  assert.deepEqual(mic.replies, []);
  assert.deepEqual(mic.errors, []);
});
