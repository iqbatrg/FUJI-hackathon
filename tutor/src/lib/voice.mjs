// A permission prompt can resolve after the student has released the button.
export function recordQuestion({ useDictation, onReady, onResult, onError }) {
  let active = true;
  let released = false;
  let recognizer;
  let recorder;
  let stream;
  let deadline;
  let finishing;
  let transcript = '';
  const chunks = [];

  function closeMicrophone() {
    const current = stream;
    stream = undefined;
    current?.getTracks().forEach(track => track.stop());
  }

  function cleanup() {
    active = false;
    clearTimeout(deadline);
    clearTimeout(finishing);
    if (recorder?.state === 'recording') recorder.stop();
    closeMicrophone();
    if (recognizer) {
      recognizer.onend = null;
      recognizer.onerror = null;
      recognizer.abort();
    }
  }

  function fail(message) {
    if (!active) return;
    cleanup();
    onError(message);
  }

  function complete(value) {
    if (!active || !released) return;
    cleanup();
    onResult(value);
  }

  function release() {
    if (released || !active) return;
    released = true;
    clearTimeout(deadline);
    finishing = setTimeout(() => fail('No speech detected. Try again or type your question.'), 4000);
    if (recorder?.state === 'recording') {
      recorder.stop();
      closeMicrophone();
    } else if (recognizer) {
      try { recognizer.stop(); } catch { fail('Dictation stopped. Try again or type your question.'); }
    } else fail('Allow microphone access, then hold again while speaking.');
  }

  async function begin() {
    try {
      const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (useDictation) {
        if (!Speech) return fail('Dictation isn’t available here. Use your keyboard microphone or type instead.');
        recognizer = new Speech();
        recognizer.lang = 'en-US';
        recognizer.continuous = true;
        recognizer.interimResults = true;
        recognizer.onresult = event => {
          transcript = Array.from(event.results, result => result[0].transcript).join(' ').trim();
        };
        recognizer.onerror = () => fail('Couldn’t hear your question. Check microphone permissions or type it.');
        recognizer.onend = () => {
          if (!released) return fail('Dictation ended early. Hold again or type your question.');
          if (transcript) complete(transcript);
          else fail('No speech detected. Try again or type your question.');
        };
        recognizer.onstart = () => { if (active) onReady(); };
        recognizer.start();
      } else {
        if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
          return fail('Microphone recording needs a supported browser over HTTPS or localhost. You can still type.');
        }
        const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus']
          .find(mime => MediaRecorder.isTypeSupported(mime));
        if (!type) return fail('This browser can’t record a supported format. Type your question instead.');
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!active || released) {
          closeMicrophone();
          return;
        }
        recorder = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 64000 });
        recorder.ondataavailable = event => { if (active && event.data.size) chunks.push(event.data); };
        recorder.onerror = () => fail('Recording failed. Hold again or type instead.');
        recorder.onstop = () => {
          if (!active) return;
          if (!released || !chunks.length) return fail('No recording received. Hold the microphone while speaking.');
          complete(new Blob(chunks, { type: type.split(';')[0] }));
        };
        recorder.start();
        onReady();
      }
    } catch (error) {
      fail(error.name === 'NotAllowedError' ? 'Microphone access denied. Allow it in your browser or type instead.'
        : 'Couldn’t start the microphone. Try again or type your question.');
    }
  }

  deadline = setTimeout(() => fail('Questions are limited to 30 seconds. Hold again for a shorter question.'), 30000);
  // Let callers retain the cancel handle before an unsupported browser can synchronously fail.
  queueMicrotask(() => { if (active) begin(); });
  return { release, cancel: cleanup };
}
