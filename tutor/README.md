# FujiVoice web app

Use Node.js 22 or newer. From this directory:

```sh
npm ci
npm run dev
```

Open <http://localhost:3000> and choose **Notebook**. Open the folder to create ruled pages, import a PDF, or choose a practice problem. Notebooks are saved in this browser using IndexedDB; export before clearing site data or switching devices.

## Try it without a key

- Turn on **Auto hints** on the starter algebra problem and write a step. After a pause, Fuji reads one prewritten example and displays the formatted math. This is a demonstration, not handwriting recognition. **Reveal sample hint** also works without a pen.
- Hold the mic and release it for a local recording you can play back. On tablets, open **Ask Fuji** to play it. It is not uploaded or saved with your notes.
- Draw with a mouse, finger, or pen. Pinch with two fingers to zoom. In **Writing settings**, disable **Draw with finger** to move the page with one finger while writing with a pen. Use the hand tool to drag with a mouse.
- The browser needs microphone permission and a secure context (localhost or HTTPS). The first tap unlocks audio; you can stop, dismiss, or replay the hint.

## Spoken feedback

Opening a notebook preloads Gradium’s [Phonon 31M English](https://huggingface.co/gradium/phonon-31m-en) Apache-2.0 model (64.5 MB for weights, plus runtime and voice files). The pinned official `phonon-tts` browser build runs in its own worker and caches the model files on the device. Speech text stays on the device for this path.

Phonon streams through Web Audio. If loading or playback fails before starting, or the first audio would take over 300 ms, Fuji uses browser speech synthesis. Muting, starting a new stroke, and switching pages stop playback immediately. Dictation is unchanged.

The browser console logs `[Fuji voice]` with the chosen voice and first-sound latency, without logging the spoken text. Phonon reports a Web Audio output-time estimate; browser speech uses its start event. Replay and sample audio are labeled separately from live AI replies.

Use **Notebook settings** to switch between Light and Dark or choose a voice from Gradium’s Apache-2.0 [voice catalog](https://huggingface.co/gradium/phonon-voices). Picking a voice plays a short sample through Phonon itself; **Preview voice** plays it again. The first sample may wait for a download rather than substituting a browser voice. Preferences are saved on this device. The dark display does not change the worksheet image sent to the tutor or exported to PDF.

**Speaking speed** defaults to **A little slower** and is saved on this device. It applies when FujiVoice is opened or refreshed, because Phonon takes its native `duration_delta` setting at model load. **Preview voice** uses the active speed. The app plays Phonon’s audio at its original sample rate; browser fallback speech uses its own rate control.

## Live tutor (optional for local development)

Copy [.env.example](.env.example) to `.env.local` and configure **one** provider:

| Provider | Set | Model |
| --- | --- | --- |
| OpenAI | `FUJI_TUTOR_PROVIDER=openai` and `OPENAI_API_KEY` | GPT-6 Luna |
| Alibaba QwenCloud (Virginia endpoint) | `FUJI_TUTOR_PROVIDER=qwen` and `QWEN_US_API_KEY` | Qwen3.8-Flash |
| OpenRouter (Alibaba US-East endpoint) | `FUJI_TUTOR_PROVIDER=openrouter` and `OPENROUTER_API_KEY` | Qwen3.8 Flash |

Keep the key in the ignored `.env.local` file, not in chat or browser code. Restart the server after changing the provider. No OCR or ElevenLabs key is needed.

- **Hold to ask:** release to submit the voice question with the selected region or the current annotated page. OpenAI mode uses a separate transcription call before the tutor request. QwenCloud and OpenRouter modes use browser speech recognition, which may send audio to the browser vendor. For unsupported browsers, type instead. Escape cancels a recording.
- **Automatic checks:** opt in with **Auto hints**. After about 1.4 seconds of inactivity following a drawing edit, Fuji sends the current page and the location of the edit. Requests are spaced by at least 6.5 seconds per page session. After 10 seconds without feedback (counting from when you start writing), Fuji can briefly affirm a verified correct step on your next writing pause. There’s no extra request just for encouragement. Incomplete or unrelated work still stays quiet. Unreadable work or a failed check doesn’t turn off Auto hints: Fuji can check the next edit, or you can select a region and ask directly. Muting stops playback and pauses automatic checks; manually requested answers still appear as text.
- **Typed questions:** the current annotated page is attached by default. Select a problem to send just that region, or uncheck **Include current page with typed questions** for a text-only question. Follow-ups use recent manual messages from the same context; old automatic feedback is not reused. Speech synthesis reads the spoken version of a hint; the accompanying bubble renders math and offers the spoken transcript.

Use synthetic examples for initial provider testing. In a production build, live AI is disabled unless you also set `FUJI_TUTOR_ACCESS_CODE`. This is for a private prototype, not a substitute for student accounts, per-user usage controls or the provider and school approvals needed for real student data. The configured provider is never changed automatically.

The OpenRouter path sends text and worksheet images directly to Qwen, does not send audio, and does not fall back to another model or endpoint. The selected US-East route is not EU in-region routing or a guarantee of data retention terms. Check deployment eligibility before using real student work.

## Checks

```sh
npm run lint
node --test tests/*.test.mjs ../benchmarks/providers.test.mjs
npm run build
```

The latency comparison lives in [../benchmarks](../benchmarks/README.md). The older FastAPI OCR and accounts services remain for reference, not as requirements for this app.
