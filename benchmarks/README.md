# FujiVoice latency benchmark

Compare one worksheet crop sent directly to a vision tutor against the same crop sent to OCR and then to the same text tutor. The prefetch arms start recognition a configurable time before the simulated click, then wait for recognition only if it has not finished. They do not prefetch the tutor response.

## Run without credentials

From the repository root with Node 22 or later:

```powershell
node benchmarks/latency.mjs --prefetch-ms 60
```

The default mode makes no network requests. Its delays and replies are simulated and verify instrumentation only. The included PNGs are original handwriting-style fixtures covering school math, a simple geometry diagram, college algebra, calculus, and differential equations. They are rendered from [the case definitions](fixtures/cases.json), not real student samples. To regenerate on Windows: `powershell -NoProfile -ExecutionPolicy RemoteSigned -File benchmarks/fixtures/render.ps1`.

## Run a live comparison

Each live run must explicitly select the routes to exercise. Use the environment variables below or put only the required keys in the ignored `benchmarks/.env.local`; do not upload real student work, use the demo deployment, or paste secrets into chat.

| Route | Credentials |
| --- | --- |
| `luna-vision` | `OPENAI_API_KEY` |
| `qwen-vision` | `QWEN_US_API_KEY` for the QwenCloud Virginia endpoint; verify the deployment scope separately |
| `openrouter-qwen-vision` | `OPENROUTER_API_KEY`; same pinned Alibaba US-East route as the notebook |
| `deepseek-then-luna`, `deepseek-prefetch-luna` | `DEEPSEEK_API_KEY`, `OPENAI_API_KEY` |
| `mathpix-then-luna`, `mathpix-prefetch-luna` | `MATHPIX_ID`, `MATHPIX_KEY`, `OPENAI_API_KEY` |

```powershell
node --env-file=benchmarks/.env.local benchmarks/latency.mjs --live --cases 3 --route luna-vision --route deepseek-then-luna --route deepseek-prefetch-luna
```

If you already configured the notebook for OpenRouter, use that same local file for a small smoke test:

```powershell
node --env-file=tutor/.env.local benchmarks/latency.mjs --live --cases 3 --route openrouter-qwen-vision
```

Live mode can incur charges. A direct route uses one tutor call per case per repeat; each OCR route uses one OCR call and one tutor call. Start small, then use the full set and multiple repeats (`--repeats`) in the intended deployment region if the initial results are promising. Only add the Mathpix baseline if there is already access or paying for it is worthwhile. The default timeout is 20 seconds **per upstream call**, configurable with `--timeout-ms`. Calls are sequential across attempts, starting order rotates, and failures are counted rather than retried.

## What the numbers mean

- **First text** is the first visible non-whitespace token, not the first useful hint. **Complete hint** is the click-to-completion time for the short answer. The CLI reports p50 and p95 among successful runs plus the number of failures; p95 from a few cases is exploratory. When provided, OpenRouter's usage cost is reported in USD for completed tutor calls.
- **OCR after the click** is the remaining user wait for recognition. For prefetch, also compare how often transcription was ready and how much OCR work occurred before the click. Repeat with `--prefetch-ms 0`, `500`, and a realistic lead time; a result with a head start isn't faster inference.
- The command starts with an already prepared crop. Timings include upstream request/response time from the machine running the benchmark, but **not** pen inactivity, browser crop generation, frontend-to-backend transfer, rendering, or voice. The existing automatic workflow waits five seconds before starting the capture. Compare the eventual browser experience separately on real target hardware.
- Blind-grade the hints against the JSON expectations: useful and correct, needs clarification, or incorrect. Track false corrections on valid work and spurious certainty on unreadable work. Compare correctness and time together. Use provider usage and OCR units from the report to calculate **total cost including failed/billed work divided by useful hints**; the runner records usage on completed responses, so reconcile unsuccessful attempts against provider metering instead of treating them as free.

Before comparing schools' production options, verify contracts and endpoint eligibility. Prefetching synthetic data here is not a reason to upload student ink in the background by default.
