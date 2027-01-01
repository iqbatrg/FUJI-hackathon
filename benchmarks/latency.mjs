import { readFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { createProviders } from './providers.mjs';

const routes = [
  { id: 'luna-vision', tutor: 'luna' },
  { id: 'qwen-vision', tutor: 'qwen' },
  { id: 'openrouter-qwen-vision', tutor: 'openrouter' },
  { id: 'mathpix-then-luna', tutor: 'luna', ocr: 'mathpix' },
  { id: 'mathpix-prefetch-luna', tutor: 'luna', ocr: 'mathpix', prefetch: true },
  { id: 'deepseek-then-luna', tutor: 'luna', ocr: 'deepseek' },
  { id: 'deepseek-prefetch-luna', tutor: 'luna', ocr: 'deepseek', prefetch: true },
];

function integer(value, option, min, max) {
  const number = Number(value);
  if (!/^\d+$/.test(value) || !Number.isInteger(number) || number < min || number > max) {
    throw new Error(option + ' must be an integer between ' + min + ' and ' + max);
  }
  return number;
}

function timing(rows, field) {
  const values = rows.map(row => row[field]).filter(Number.isFinite).sort((a, b) => a - b);
  if (!values.length) return null;
  const nearest = percentile => values[Math.ceil(values.length * percentile) - 1];
  return { n: values.length, p50: nearest(0.50), p95: nearest(0.95) };
}

async function trial({ item, image, route, providers, prefetchMs, repeat }) {
  const row = { route: route.id, caseId: item.id, repeat, imageBytes: image.length };
  const start = performance.now();
  let checkAt = start;
  let phase = 'ocr';
  let work;
  try {
    if (route.ocr) {
      // Capture a rejection immediately, including one that happens before the simulated click.
      const ocr = providers.recognize(route.ocr, image).then(
        result => ({ result, completedAt: performance.now() }),
        error => ({ error, completedAt: performance.now() }),
      );
      if (route.prefetch) {
        await delay(prefetchMs);
        checkAt = performance.now();
        row.prefetchLeadMs = Math.round(checkAt - start);
      }
      const { result, error, completedAt } = await ocr;
      row.ocrMs = Math.round(completedAt - start);
      row.ocrWaitAfterCheckMs = Math.round(Math.max(0, completedAt - checkAt));
      row.ocrReadyAtCheck = !error && completedAt <= checkAt;
      if (error) throw error;
      row.ocrUnits = result.units;
      work = result.text;
    }
    phase = 'tutor';
    const tutorStart = performance.now();
    const hint = await providers.tutor(route.tutor, {
      question: item.question, work, image: route.ocr ? undefined : image,
    }, () => { row.firstTextMs = Math.round(performance.now() - checkAt); });
    row.tutorMs = Math.round(performance.now() - tutorStart);
    row.completeHintMs = Math.round(performance.now() - checkAt);
    row.result = 'completed';
    row.hint = hint.text;
    row.usage = hint.usage;
  } catch (error) {
    row.result = 'failed';
    row.failurePhase = phase;
    row.failureMs = Math.round(performance.now() - checkAt);
    // Do not include upstream response content, credentials or OCR transcripts in failure logs.
    const known = /^(luna|qwen|openrouter|deepseek|mathpix) (returned|did not complete)/.test(error.message);
    row.error = known ? error.message : error.name === 'TimeoutError' ? 'request timed out' : 'request failed';
  }
  return row;
}

async function main() {
  const { values } = parseArgs({ options: {
    live: { type: 'boolean', default: false },
    route: { type: 'string', multiple: true },
    'prefetch-ms': { type: 'string', default: '500' },
    'timeout-ms': { type: 'string', default: '20000' },
    repeats: { type: 'string', default: '1' },
    cases: { type: 'string' },
    help: { type: 'boolean' },
  } });
  if (values.help) {
    console.log('node benchmarks/latency.mjs [--live --route NAME] [--route NAME] [--cases COUNT] [--repeats COUNT] [--prefetch-ms N] [--timeout-ms N]');
    console.log('Mock by default. Live mode requires explicit routes and provider credentials.');
    console.log('Routes: ' + routes.map(route => route.id).join(', '));
    return;
  }
  if (values.live && !values.route?.length) throw new Error('Live mode requires at least one explicit --route.');
  const prefetchMs = integer(values['prefetch-ms'], '--prefetch-ms', 0, 5000);
  const timeoutMs = integer(values['timeout-ms'], '--timeout-ms', 100, 120000);
  const repeats = integer(values.repeats, '--repeats', 1, 10);
  const cases = JSON.parse(await readFile(new URL('./fixtures/cases.json', import.meta.url), 'utf8'));
  const count = values.cases ? integer(values.cases, '--cases', 1, cases.length) : cases.length;
  for (const id of values.route ?? []) {
    if (!routes.some(route => route.id === id)) throw new Error('Unknown route: ' + id);
  }
  const selected = routes.filter(route => !values.route || values.route.includes(route.id));
  const providers = createProviders({ live: values.live, timeoutMs });
  for (const route of selected) {
    if (!providers.available(route.tutor) || (route.ocr && !providers.available(route.ocr))) {
      throw new Error('Provider credentials are missing for ' + route.id + '. See benchmarks/README.md.');
    }
  }

  const fixtures = cases.slice(0, count);
  const rows = [];
  for (let index = 0; index < fixtures.length; index++) {
    const item = fixtures[index];
    const image = await readFile(new URL('./fixtures/' + item.id + '.png', import.meta.url));
    for (let repeat = 0; repeat < repeats; repeat++) {
      // Rotate starting order so availability or warm connections do not always favor one route.
      for (let offset = 0; offset < selected.length; offset++) {
        const route = selected[(index + repeat + offset) % selected.length];
        rows.push(await trial({ item, image, route, providers, prefetchMs, repeat: repeat + 1 }));
      }
    }
  }
  const summary = selected.map(route => {
    const attempts = rows.filter(row => row.route === route.id);
    const completed = attempts.filter(row => row.result === 'completed');
    return {
      route: route.id, attempts: attempts.length, failures: attempts.length - completed.length,
      firstTextMs: timing(completed, 'firstTextMs'),
      completeHintMs: timing(completed, 'completeHintMs'),
      reportedTutorCostUsd: completed.some(row => Number.isFinite(row.usage?.costUsd))
        ? completed.reduce((total, row) => total + (row.usage?.costUsd ?? 0), 0) : null,
      ocrWaitAfterCheckMs: timing(completed, 'ocrWaitAfterCheckMs'),
      ocrReadyAtCheckCount: route.prefetch ? attempts.filter(row => row.ocrReadyAtCheck).length : null,
    };
  });
  console.log(JSON.stringify({
    mode: values.live ? 'live on synthetic inputs' : 'mock timing only; not provider measurements',
    prefetchMs, timeoutMs, repeats, summary,
    fixtures: fixtures.map(({ id, question, expectation }) => ({ id, question, expectation })),
    rows,
  }, null, 2));
  if (rows.some(row => row.result === 'failed')) process.exitCode = 1;
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 2;
});
