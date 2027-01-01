'use client';

import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { ArrowUp, AudioLines, Check, ChevronDown, ChevronUp, Lightbulb, Mic, PanelRightClose, RotateCcw,
  Send, Sparkles, Square, Volume2, VolumeX, X } from 'lucide-react';
import MathText from './MathText';
import { recordQuestion } from '@/lib/voice.mjs';
import { phononVoices, preloadPhonon, readSavedSpeechRate, speakFeedback, unlockFeedbackAudio } from '@/lib/feedback-audio.mjs';

const pauseMs = 1400;
const minimumCheckInterval = 6500;
const encouragementInterval = 10000;

function preference(key, fallback) {
  try { return JSON.parse(localStorage.getItem('fuji-' + key)) ?? fallback; }
  catch { return fallback; }
}

export function savePreference(key, value) {
  try { localStorage.setItem('fuji-' + key, JSON.stringify(value)); } catch { /* Session only. */ }
}

async function fetchResult(path, options) {
  const response = await fetch(path, options);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Fuji could not reply.');
  return result;
}

export default function TutorPanel({ ref, example, selection, capture, clearSelection, pageReady = true,
  preferences, setPreferences, status, passcode = '', setPasscode, collapsed = false, togglePanel }) {
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState('');
  const [attachPage, setAttachPage] = useState(true);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [recording, setRecording] = useState('');
  const [clip, setClip] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const [bubble, setBubble] = useState(null);
  const [localPreferences, setLocalPreferences] = useState({ voice: true, auto: false });
  const [standaloneStatus, setStandaloneStatus] = useState(null);
  const [standaloneCode, setStandaloneCode] = useState('');
  const feed = useRef(null);
  const press = useRef(null);
  const speech = useRef(null);
  const editVersion = useRef(0);
  const request = useRef(null);
  const timer = useRef(null);
  const lastAuto = useRef(0);
  const feedbackSince = useRef(null);
  const pendingMark = useRef(null);
  const lastAutoHint = useRef('');
  const sampled = useRef(false);
  const latest = useRef(null);
  const settings = preferences ?? localPreferences;
  const update = setPreferences ?? setLocalPreferences;
  const config = status ?? standaloneStatus;
  const code = (setPasscode ? passcode : standaloneCode).trim();
  const live = Boolean(config?.ready);
  const unlocked = live && (!config.accessCodeRequired || Boolean(code));
  const locked = live && !unlocked;
  const inNotebook = Boolean(capture);

  useEffect(() => {
    if (inNotebook) return;
    const probe = new AbortController();
    fetchResult('/api/tutor', { signal: probe.signal, cache: 'no-store' })
      .then(config => { if (!probe.signal.aborted) { setStandaloneStatus(config); setLocalPreferences(readPreferences()); } })
      .catch(() => { if (!probe.signal.aborted) setStandaloneStatus({ ready: false }); });
    return () => probe.abort();
  }, [inNotebook]);

  useEffect(() => {
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight;
  }, [messages, busy, notice]);

  useEffect(() => {
    if (inNotebook) void preloadPhonon();
    const gestures = ['pointerup', 'touchend', 'click', 'keydown'];
    for (const type of gestures) document.addEventListener(type, unlockFeedbackAudio, true);
    return () => {
      for (const type of gestures) document.removeEventListener(type, unlockFeedbackAudio, true);
    };
  }, [inNotebook]);

  useEffect(() => () => {
    clearTimeout(timer.current);
    request.current?.controller.abort();
    press.current?.handle.cancel();
    press.current = null;
    speech.current?.stop();
    speech.current = null;
  }, []);

  useEffect(() => () => { if (clip) URL.revokeObjectURL(clip); }, [clip]);

  function silence() {
    speech.current?.stop();
    speech.current = null;
    setSpeaking(false);
    latest.current?.schedule();
  }

  function play(item, timing) {
    silence();
    const preview = timing?.trigger === 'voice-preview';
    setBubble(preview ? null : item);
    setSpeaking(!preview);
    const playback = speakFeedback(item.speech, {
      voice: settings.phononVoice,
      ...timing,
      onEnd(error) {
        if (speech.current !== playback) return;
        speech.current = null;
        setSpeaking(false);
        if (error) setNotice(error);
        latest.current?.schedule();
      },
    });
    speech.current = playback;
  }

  function clearCheck() {
    clearTimeout(timer.current);
    pendingMark.current = null;
  }

  function cancelPending() {
    clearCheck();
    request.current?.controller.abort();
    request.current = null;
    setBusy('');
  }

  function toggleVoice() {
    const voice = !settings.voice;
    if (!voice) {
      clearCheck();
      feedbackSince.current = null;
      if (request.current?.mode === 'automatic') cancelPending();
      silence();
      setBubble(null);
    }
    update(previous => ({ ...previous, voice }));
    savePreference('voice', voice);
  }

  function toggleAutomatic() {
    const auto = !settings.auto;
    clearCheck();
    feedbackSince.current = null;
    if (!auto && request.current?.mode === 'automatic') cancelPending();
    update(previous => ({ ...previous, auto }));
    if (live) savePreference('auto', auto);
    if (auto) setNotice(live ? 'After a pause, Fuji sends this page for a step check.' :
      'Practice preview: after you write, Fuji will play the example hint once. No handwriting is analyzed.');
    else setNotice('');
  }

  function deliver(item, userText, { from, trigger = 'sample', canSpeak = true } = {}) {
    feedbackSince.current = Date.now();
    setMessages(items => [...items, ...(userText ? [{ role: 'user', text: userText, context: item.context }] : []), item].slice(-30));
    if (canSpeak && latest.current.voice && !document.hidden) play(item, { from, trigger });
    else if (collapsed) setBubble(item);
  }

  function showExample() {
    if (!example) return;
    sampled.current = true;
    setNotice('');
    deliver({ role: 'assistant', text: example.visual ?? example.hint, speech: example.spoken ?? example.hint,
      reading: example.math, sample: true });
  }

  async function ask(text, mode, { audio, allowEncouragement = false } = {}) {
    cancelPending();
    setNotice('');
    const automatic = mode === 'automatic';
    const selectedRegion = automatic ? null : selection;
    const imageScope = selectedRegion ? 'selection' : inNotebook && (mode !== 'typed' || attachPage) ? 'page' : undefined;
    const context = selectedRegion ?? imageScope ?? 'text';
    const controller = new AbortController();
    const active = { controller, mode };
    const version = editVersion.current;
    const headers = code ? { 'x-fuji-access': code } : {};
    let prompt = text;
    try {
      const image = imageScope ? capture(automatic) : undefined;
      if (imageScope && !image) {
        setNotice(automatic ? 'Fuji couldn’t capture this step. Auto hints will check again after your next edit.' :
          'Fuji couldn’t attach the worksheet. Try selecting the problem, or type it with the page attachment off.');
        return;
      }
      request.current = active;
      setBusy(audio ? 'transcribing' : mode);
      if (audio) {
        const transcript = await fetchResult('/api/transcribe', {
          method: 'POST', signal: controller.signal, body: audio, headers,
        });
        if (controller.signal.aborted) return;
        prompt = transcript.text;
        setBusy(mode);
      }
      const result = await fetchResult('/api/tutor', {
        method: 'POST', signal: controller.signal, headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: prompt, automatic, image, imageScope, allowEncouragement,
          history: automatic ? [] : messages.filter(item => !item.automatic && item.context === context)
            .slice(-6).map(({ role, text }) => ({ role, text })),
        }),
      });
      const receivedAt = performance.now();
      if (controller.signal.aborted) return;
      const encouragement = automatic && allowEncouragement && result.status === 'encourage';
      if (automatic) {
        if (result.status !== 'hint' && !encouragement) {
          lastAutoHint.current = '';
          if (result.status === 'clarify') {
            setNotice('Fuji couldn’t read this step clearly. Keep writing, or select it and ask Fuji.');
          }
          return;
        }
        if (!encouragement && lastAutoHint.current === result.hint) return;
        lastAutoHint.current = encouragement ? '' : result.hint;
      }
      if (mode === 'typed') setQuestion('');
      if (document.hidden) { setNotice('The page was hidden. Ask again when you’re ready.'); return; }
      deliver({ role: 'assistant', text: result.hint, speech: result.speech ?? result.hint,
        reading: result.reading, clarify: result.status === 'clarify', automatic, encouragement, context }, automatic ? null : prompt,
      { from: receivedAt, trigger: 'ai-response', canSpeak: version === editVersion.current });
    } catch (error) {
      if (controller.signal.aborted) return;
      if (mode === 'voice' && prompt) setQuestion(prompt);
      const message = error.message || 'Fuji could not connect. Try again.';
      if (automatic) lastAutoHint.current = '';
      setNotice(automatic ? message + ' Auto hints will check again after your next edit.' : message);
    } finally {
      if (request.current === active) {
        request.current = null;
        setBusy('');
        latest.current?.schedule();
      }
    }
  }

  function checkAfterPause() {
    clearTimeout(timer.current);
    const mark = pendingMark.current;
    if (!mark || !settings.auto || !settings.voice || !pageReady || locked || document.hidden ||
      press.current || request.current || speech.current) return;
    if (!live && (!example || sampled.current)) return;
    const now = Date.now();
    const wait = Math.max(0, pauseMs - (now - mark.at), minimumCheckInterval - (now - lastAuto.current));
    timer.current = setTimeout(() => {
      if (document.hidden || press.current || request.current || speech.current) return;
      pendingMark.current = null;
      latest.current.check(mark);
    }, wait);
  }

  useEffect(() => {
    latest.current = {
      voice: settings.voice,
      schedule: checkAfterPause,
      check: ({ point, wroteInk }) => {
        if (!settings.auto || !settings.voice || !pageReady || locked) return;
        if (!live) {
          if (!sampled.current && example) showExample();
          return;
        }
        lastAuto.current = Date.now();
        const allowEncouragement = wroteInk && feedbackSince.current !== null &&
          lastAuto.current - feedbackSince.current >= encouragementInterval;
        const location = point
          ? ' My latest mark is near ' + Math.round(point.x * 100) + '% across and ' +
            Math.round(point.y * 100) + '% down from the top left.'
          : '';
        ask('Check my latest handwritten step.' + location +
          ' Check the latest edit in context. Don’t guess missing labels or assume a triangle is drawn to scale.',
        'automatic', { allowEncouragement });
      },
    };
  });

  useImperativeHandle(ref, () => ({
    previewVoice(voice) {
      setNotice('');
      play({ speech: 'Hi, I’m Fuji. Let’s work through the next step together.' },
        { voice, trigger: 'voice-preview' });
    },
    startMark() {
      editVersion.current++;
      clearCheck();
      if (request.current?.mode === 'automatic') cancelPending();
      if (speech.current) silence();
      if (bubble?.automatic) setBubble(null);
    },
    finishMark(point, wroteInk = false) {
      const at = Date.now();
      if (wroteInk && settings.auto && settings.voice) feedbackSince.current ??= at;
      pendingMark.current = { point, at, wroteInk };
      checkAfterPause();
    },
    resetDrawing() {
      cancelPending();
      lastAutoHint.current = '';
      silence();
      setBubble(null);
    },
  }));

  function cancelRecording() {
    const session = press.current;
    press.current = null;
    session?.handle.cancel();
    setRecording('');
  }

  useEffect(() => {
    function hide() {
      if (!document.hidden) return;
      clearCheck();
      cancelRecording();
      silence();
    }
    function escape(event) {
      if (event.key === 'Escape') { cancelRecording(); silence(); setBubble(null); }
    }
    window.addEventListener('blur', cancelRecording);
    document.addEventListener('visibilitychange', hide);
    document.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('blur', cancelRecording);
      document.removeEventListener('visibilitychange', hide);
      document.removeEventListener('keydown', escape);
    };
  }, []);

  function beginPress(id) {
    if (press.current || locked || !pageReady || !config) return;
    cancelPending();
    silence();
    setClip('');
    setBubble(null);
    setNotice('');
    setRecording('Starting mic…');
    const session = { id };
    press.current = session;
    session.handle = recordQuestion({
      useDictation: live && !config.audioInput,
      onReady() {
        if (press.current === session) setRecording('Release to send');
      },
      onResult(value) {
        if (press.current !== session) return;
        press.current = null;
        setRecording('');
        if (!live) {
          setClip(URL.createObjectURL(value));
          setNotice('Mic test only. Play it back here. Nothing was sent.');
        } else if (typeof value === 'string') ask(value, 'voice');
        else ask('', 'voice', { audio: value });
      },
      onError(message) {
        if (press.current !== session) return;
        press.current = null;
        setRecording('');
        setNotice(message);
      },
    });
  }

  function release(id) {
    if (!press.current || press.current.id !== id || press.current.released) return;
    press.current.released = true;
    setRecording('Finishing…');
    press.current.handle.release();
  }

  function reset() {
    cancelPending();
    cancelRecording();
    silence();
    setClip('');
    setMessages([]);
    setQuestion('');
    setNotice('');
    setBubble(null);
    lastAutoHint.current = '';
    feedbackSince.current = null;
    sampled.current = false;
  }

  const holdLabel = recording === 'Release to send' && !live ? 'Release to preview' : recording;
  const busyLabel = busy === 'transcribing' ? 'Transcribing…' : busy ? 'Checking your step…' : '';
  const mic = <button type="button" className={'hold-mic' + (recording ? ' recording' : '')}
    aria-label={live ? 'Hold to ask Fuji' : 'Hold to test microphone'} disabled={!config || locked || !pageReady}
    onContextMenu={event => event.preventDefault()}
    onPointerDown={event => {
      if (event.button !== 0 || !event.isPrimary) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      beginPress(event.pointerId);
    }}
    onPointerUp={event => release(event.pointerId)}
    onPointerCancel={cancelRecording}
    onLostPointerCapture={event => {
      if (press.current?.id === event.pointerId && !press.current.released) cancelRecording();
    }}
    onKeyDown={event => {
      if (![' ', 'Enter'].includes(event.key)) return;
      event.preventDefault();
      if (!event.repeat) beginPress('keyboard');
    }}
    onKeyUp={event => { if ([' ', 'Enter'].includes(event.key)) release('keyboard'); }}
    onBlur={() => { if (press.current?.id === 'keyboard') cancelRecording(); }}>
    <Mic size={19} /><span>{holdLabel || (live ? 'Hold to ask' : 'Hold to test mic')}</span>
  </button>;

  const switches = <>
    <button type="button" className="sound-toggle" aria-label={settings.voice ? 'Mute voice feedback' : 'Enable voice feedback'}
      title={settings.voice ? 'Mute voice and pause automatic checks' : 'Enable voice feedback'}
      aria-pressed={settings.voice} onClick={toggleVoice}>
      {settings.voice ? <Volume2 size={18} /> : <VolumeX size={18} />}<span>Voice {settings.voice ? 'on' : 'off'}</span>
    </button>
    {inNotebook && <button type="button" role="switch" aria-checked={settings.auto && settings.voice}
      disabled={!settings.voice || !config || locked || (!live && !example)}
      title="Check handwritten steps after a pause. Mute to pause all automatic checks."
      className="auto-toggle" onClick={toggleAutomatic}>
      <span>Auto hints</span><i aria-hidden="true" />
    </button>}
  </>;

  const feedback = bubble && <aside className="spoken-hint" aria-live="polite" aria-label="Voice feedback transcript">
      <header><Sparkles size={16} /><strong>{bubble.encouragement ? 'On the right track' :
        speaking ? 'Speaking' : bubble.sample ? 'Sample hint' : 'Fuji’s hint'}</strong>
        {settings.voice && <button type="button" className="fuji-icon" aria-label={speaking ? 'Stop speaking' : 'Replay feedback'}
          onClick={() => speaking ? silence() : play(bubble)}>{speaking ? <Square size={14} /> : <Volume2 size={17} />}</button>}
        <button type="button" className="fuji-icon" aria-label="Dismiss feedback" onClick={() => { silence(); setBubble(null); }}><X size={16} /></button>
      </header>
      <div><MathText text={bubble.text} /></div>
      {bubble.speech !== bubble.text && <details><summary>Spoken transcript</summary><p>{bubble.speech}</p></details>}
    </aside>;

  const inputReady = unlocked && (!busy || busy === 'automatic') && !recording && (pageReady || !attachPage);
  return <>
    <section className={'fuji-tutor' + (collapsed ? ' tucked' : '')} aria-label="Fuji tutor">
      <header className="fuji-tutor-header">
        <div className="fuji-tutor-mark"><Sparkles size={20} /></div>
        <h2>Ask Fuji</h2>
        <button type="button" className="fuji-icon" title="Clear conversation" aria-label="Clear conversation"
          onClick={reset} disabled={!messages.length && !busy && !clip && !notice}><RotateCcw size={17} /></button>
        {inNotebook && <button type="button" className="fuji-icon" aria-label="Hide tutor" onClick={togglePanel}><PanelRightClose size={18} /></button>}
      </header>
      <div className="voice-options">{switches}</div>
      <div className="fuji-tutor-body" ref={feed} aria-live="polite">
        {!messages.length && <div className="fuji-tutor-intro">
          <div className="lesson-mark"><Lightbulb size={18} /></div>
          <h3>{example ? example.question : 'Where are you stuck?'}</h3>
          {example && <div className="lesson-equation"><MathText text={example.math ?? example.problem} /></div>}
          {live ? <p>{inNotebook ? 'Ask about this page, or select one problem to focus on.' : 'Ask about a concept or type the step you want checked.'}</p>
            : <p>{example ? 'Try the problem on paper, then hear a guided hint.' : 'Live questions need a tutor connection. Open a practice example in your notebook to hear a sample hint.'}</p>}
          {example && <button type="button" className="fuji-secondary" onClick={showExample}>
            <Lightbulb size={16} /> Reveal sample hint
          </button>}
        </div>}
        {messages.map((item, index) => item === bubble && !collapsed ? <div key={index} className="in-feed">{feedback}</div> : <article className={'fuji-message ' + item.role} key={index}>
          {item.role === 'assistant' && <strong>{item.sample ? 'Sample hint' : item.clarify ? 'Can you clarify?' :
            item.encouragement ? 'On the right track' : item.automatic ? 'Step feedback' : 'Fuji'}</strong>}
          {item.reading && <div className="fuji-reading"><MathText text={item.reading} /></div>}
          <p><MathText text={item.text} /></p>
          {item.role === 'assistant' && <button type="button" className="fuji-icon fuji-read"
            disabled={!settings.voice} onClick={() => play(item)} aria-label="Read hint aloud"><AudioLines size={16} /></button>}
        </article>)}
        {busy && <p className="fuji-thinking">{busyLabel}</p>}
        {config?.accessCodeRequired && <label className="fuji-pilot-code">Tutor access code
          <input type="password" value={setPasscode ? passcode : standaloneCode}
            onChange={event => (setPasscode ?? setStandaloneCode)(event.target.value)} autoComplete="off" />
        </label>}
      </div>
      <div className="voice-dock">
        {clip && <audio controls src={clip} aria-label="Play microphone test" />}
        {notice && <p className="fuji-notice" role="status">{notice}</p>}
        {selection && <div className="fuji-attachment"><span><Check size={14} /> Selection attached</span>
          <button type="button" className="fuji-icon" onClick={clearSelection} aria-label="Remove worksheet selection"><X size={15} /></button></div>}
        {live && inNotebook && !selection && <label className="fuji-page-attachment">
          <input type="checkbox" checked={attachPage} onChange={event => setAttachPage(event.target.checked)} />
          Include current page with typed questions
        </label>}
        {live && <form className="fuji-compose-field" onSubmit={event => {
          event.preventDefault();
          if (!inputReady || (!question.trim() && !selection)) return;
          ask(question.trim() || 'Check my selected step and give one hint.', 'typed');
        }}>
          <textarea aria-label="Math question" placeholder={selection ? 'Check this step…' : 'Type a question…'}
            value={question} maxLength={1500} disabled={Boolean(busy && busy !== 'automatic')}
            onChange={event => setQuestion(event.target.value)} rows={2}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.currentTarget.form.requestSubmit();
              }
            }} />
          <button className="fuji-send" type="submit" aria-label="Send question" disabled={!inputReady || (!question.trim() && !selection)}>
            {selection ? <Send size={17} /> : <ArrowUp size={19} />}
          </button>
        </form>}
        {!live && config && <p className="practice-mode">Practice mode · Live AI not connected</p>}
        {!collapsed && mic}
        {live && inNotebook && <small>{selection ? 'Voice uses the selected area.' : 'Voice and auto hints use the current page.'}</small>}
      </div>
    </section>
    {inNotebook && collapsed && <div className="tutor-rail">
      {switches}{mic}
      <button className="rail-open" type="button" aria-label="Open tutor" onClick={togglePanel}><Sparkles size={18} /> Ask Fuji <ChevronUp size={16} /></button>
      {(busyLabel || notice || clip) && <div className="rail-notice" role="status">
        <button type="button" className="fuji-icon" onClick={togglePanel}>{busyLabel || notice || 'Mic test'} <ChevronDown size={14} /></button>
      </div>}
    </div>}
    {collapsed && feedback}
  </>;
}

export function readPreferences() {
  const phononVoice = preference('phonon-voice', 'default');
  return {
    voice: preference('voice', true), auto: preference('auto', false),
    phononVoice: Object.hasOwn(phononVoices, phononVoice) ? phononVoice : 'default',
    speechRate: readSavedSpeechRate(),
    theme: preference('theme', 'light') === 'dark' ? 'dark' : 'light',
  };
}
