import phononPackage from 'phonon-tts/package.json' with { type: 'json' };

const firstAudioBudgetMs = 300;
export const speechRates = [
  { value: 0.75, label: 'Slower', durationDelta: 0.32 },
  { value: 0.9, label: 'A little slower (default)', durationDelta: 0.15 },
  { value: 1, label: 'Normal', durationDelta: 0 },
  { value: 1.15, label: 'A little faster', durationDelta: -0.15 },
  { value: 1.3, label: 'Faster', durationDelta: -0.3 },
];
export const defaultSpeechRate = 0.9;
export const phononVoices = {
  default: { name: 'Fuji (default)' },
  zoey: { name: 'Zoey (US)', id: 'NbpkqMVS3CJeq2j8' },
  easton: { name: 'Easton (US)', id: 'LMDIYE0Oa377Qh6Z' },
  freya: { name: 'Freya (UK)', id: 'GgfEkEJtxZR7gnpy' },
  alfie: { name: 'Alfie (UK)', id: 'X6NceqF285Gr04gb' },
};
const voiceCatalog = 'https://huggingface.co/gradium/phonon-voices/resolve/0ee17205f254b5abc43b266c8a0f215565c352f7/voices/';
// The official browser build's pinned Apache-2.0 checkpoint. Using its file
// URLs also lets the package open a warm cache without a Hub metadata request.
const checkpoint = 'https://huggingface.co/gradium/phonon-31m-en/resolve/92741c5b07d085ff840e26fea8ce43110b87852f/';
let modelLoad;
let sessionRate;
let audioContext;
let activation;

export function readSavedSpeechRate() {
  try {
    const saved = JSON.parse(localStorage.getItem('fuji-speech-rate'));
    if (speechRates.some(({ value }) => value === saved)) return saved;
  } catch { /* Use the default when storage is unavailable. */ }
  return defaultSpeechRate;
}

export function preloadPhonon() {
  if (!globalThis.Worker || !globalThis.WebAssembly || !globalThis.AudioContext) return Promise.resolve(null);
  // Its browser build owns the worker and caches the model, tokenizer, and voice.
  sessionRate ??= readSavedSpeechRate();
  const durationDelta = speechRates.find(({ value }) => value === sessionRate).durationDelta;
  const runtime = '/phonon/' + phononPackage.version + '/index.js';
  modelLoad ??= import(/* webpackIgnore: true */ runtime).then(({ PhononTTS }) => PhononTTS.load({
    model: {
      config: checkpoint + 'config.json',
      tokenizer: checkpoint + 'tokenizer.json',
      weights: { q8: checkpoint + 'model.q8.gguf' },
      voices: Object.fromEntries(Object.entries(phononVoices).map(([key, voice]) => [
        key, voice.id ? voiceCatalog + voice.id + '.safetensors' : checkpoint + 'default-voice.safetensors',
      ])),
      defaultVoice: 'default',
    },
    lang: 'en', quant: 'q8', cache: true, device: 'cpu', conditions: { duration_delta: durationDelta },
  })).catch(() => null);
  return modelLoad;
}

export function unlockFeedbackAudio(event) {
  if (!event.isTrusted || !globalThis.AudioContext) return;
  try {
    audioContext ??= new AudioContext();
    if (audioContext.state !== 'running') activation = audioContext.resume().catch(() => {});
  } catch { /* Browser speech can still be available. */ }
}

function estimatedOutputTime(context, when) {
  const stamp = context.getOutputTimestamp?.();
  if (stamp?.performanceTime > 0) {
    return Math.max(performance.now(), stamp.performanceTime + (when - stamp.contextTime) * 1000);
  }
  const latency = (context.baseLatency || 0) + (context.outputLatency || 0);
  return performance.now() + (Math.max(0, when - context.currentTime) + latency) * 1000;
}

export function speakFeedback(text, { from = performance.now(), trigger = 'replay', voice = 'default', onEnd }) {
  sessionRate ??= readSavedSpeechRate();
  const preview = trigger === 'voice-preview';
  const budget = preview ? 20000 : firstAudioBudgetMs;
  const controller = new AbortController();
  const scheduled = new Set();
  let live = true;
  let utterance;
  let watchdog;
  let firstAudioLog;
  let firstAudioAt;
  let fallbackReason;
  let streamComplete = false;

  function logVoice(voice, time, clock) {
    console.info('[Fuji voice]', {
      voice, ratePreference: sessionRate, trigger, firstSoundMs: Math.max(0, Math.round(time - from)), clock,
      ...(fallbackReason ? { fallback: fallbackReason } : {}),
    });
  }

  function stopPhonon() {
    clearTimeout(watchdog);
    clearTimeout(firstAudioLog);
    controller.abort();
    for (const source of scheduled) {
      source.onended = null;
      source.stop();
      source.disconnect();
    }
    scheduled.clear();
  }

  function finish(error) {
    if (!live) return;
    live = false;
    onEnd(error);
  }

  function fallback(reason) {
    if (!live || fallbackReason) return;
    fallbackReason = reason;
    stopPhonon();
    if (preview) {
      finish('This voice preview is unavailable. Try Preview again after the voice has loaded.');
      return;
    }
    if (!globalThis.speechSynthesis || !globalThis.SpeechSynthesisUtterance) {
      finish('Audio is unavailable here. Read the hint instead.');
      return;
    }
    try {
      utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.rate = sessionRate;
      const englishVoices = speechSynthesis.getVoices?.().filter(voice => voice.lang.toLowerCase() === 'en-us') ?? [];
      const voice = englishVoices.find(candidate => candidate.default) ?? englishVoices[0];
      if (voice) utterance.voice = voice;
      utterance.onstart = () => {
        if (live) logVoice(utterance.voice?.name ?? 'browser default (en-US)', performance.now(), 'speechSynthesis.onstart');
      };
      utterance.onend = () => finish();
      utterance.onerror = () => finish('Playback was blocked. Tap the speaker to replay this hint.');
      speechSynthesis.speak(utterance);
    } catch {
      finish('Audio is unavailable here. Read the hint instead.');
    }
  }

  async function streamPhonon() {
    const context = audioContext;
    if (!context) { fallback('audio-not-unlocked'); return; }
    const remaining = budget - (performance.now() - from);
    if (remaining <= 0) { fallback('first-audio-timeout'); return; }
    watchdog = setTimeout(() => fallback('first-audio-timeout'), remaining);
    try {
      if (context.state !== 'running') await activation;
      if (controller.signal.aborted) return;
      if (context.state !== 'running') { fallback('audio-not-unlocked'); return; }
      const model = await preloadPhonon();
      if (controller.signal.aborted) return;
      if (!model) { fallback('model-unavailable'); return; }
      let nextTime = context.currentTime;
      for await (const chunk of model.stream(text, { voice, signal: controller.signal })) {
        if (controller.signal.aborted) return;
        // Ignore only leading near-silence, so the deadline measures the first audible chunk.
        const offset = firstAudioAt === undefined ? chunk.findIndex(sample => Math.abs(sample) > .001) : 0;
        if (offset < 0 || !chunk.length) continue;
        const when = Math.max(nextTime, context.currentTime);
        if (firstAudioAt === undefined) {
          const at = estimatedOutputTime(context, when);
          if (context.state !== 'running' || at - from > budget || performance.now() - from >= budget) {
            fallback('first-audio-timeout');
            return;
          }
          firstAudioAt = at;
          clearTimeout(watchdog);
          firstAudioLog = setTimeout(() => {
            if (live && !controller.signal.aborted) logVoice('phonon-31m-en/' + voice, at, 'Web Audio output estimate');
          }, Math.max(0, at - performance.now()));
        }
        const samples = chunk.subarray(offset);
        const buffer = context.createBuffer(1, samples.length, model.sampleRate);
        buffer.copyToChannel(samples, 0);
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(context.destination);
        source.onended = () => {
          source.disconnect();
          scheduled.delete(source);
          if (streamComplete && !scheduled.size) finish();
        };
        source.start(when);
        scheduled.add(source);
        nextTime = when + buffer.duration;
      }
      if (controller.signal.aborted) return;
      streamComplete = true;
      if (firstAudioAt === undefined) fallback('empty-stream');
      else if (!scheduled.size) finish();
    } catch {
      if (controller.signal.aborted) return;
      if (firstAudioAt === undefined || performance.now() < firstAudioAt) fallback('stream-failed');
      else {
        stopPhonon();
        finish('Audio was interrupted. Tap the speaker to replay this hint.');
      }
    }
  }

  // Let the caller register the stop handle before fallback or its events complete.
  queueMicrotask(() => { if (live) void streamPhonon(); });
  return {
    stop() {
      if (!live) return;
      live = false;
      stopPhonon();
      if (utterance) {
        utterance.onstart = utterance.onend = utterance.onerror = null;
        speechSynthesis.cancel();
      }
    },
  };
}
