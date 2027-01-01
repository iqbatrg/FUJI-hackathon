'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { BookOpen, Check, ChevronDown, ChevronLeft, ChevronRight, CloudOff, Download, Eraser, FilePlus2, FileText,
  FolderOpen, Hand, Highlighter, Minus, PenLine, Plus, Redo2, ScanLine, SlidersHorizontal, Sparkles, Trash2,
  Undo2, Upload, X } from 'lucide-react';
import { createNotebook, deleteNotebook, listNotebooks, saveNotebook } from '@/lib/notebooks';
import { captureSelection, drawPaper, exportNotebook, loadPdfLibrary, paperHeight, paperWidth } from '@/lib/paper';
import { practice } from '@/lib/practice';
import InkLayer from './InkLayer';
import TutorPanel, { readPreferences, savePreference } from './TutorPanel';
import { defaultSpeechRate, phononVoices, speechRates } from '@/lib/feedback-audio.mjs';

const tools = [
  { id: 'pen', label: 'Pen', Icon: PenLine },
  { id: 'highlight', label: 'Highlighter', Icon: Highlighter },
  { id: 'erase', label: 'Eraser', Icon: Eraser },
  { id: 'select', label: 'Select work', Icon: ScanLine },
  { id: 'pan', label: 'Move page', Icon: Hand },
];
const colors = { Ink: '#1a3144', Blue: '#3767c8', Rose: '#cd4e57', Green: '#197962', Violet: '#8057bc' };
const blankSize = { width: paperWidth * 2, height: paperHeight * 2 };
const wholePage = { x: 0, y: 0, width: 1, height: 1 };

function NotebookPage({ notebook, example, pdf, pdfError, save, notice, library, storageStatus, settings, setSettings,
  preferences, setPreferences, status, passcode, setPasscode, collapsed, togglePanel }) {
  const [size, setSize] = useState(blankSize);
  const [ready, setReady] = useState(false);
  const [pageError, setPageError] = useState('');
  const [selection, setSelection] = useState(null);
  const [redoStack, setRedoStack] = useState([]);
  const [exporting, setExporting] = useState(false);
  const [menu, setMenu] = useState('');
  const paper = useRef(null);
  const ink = useRef(null);
  const board = useRef(null);
  const tutor = useRef(null);
  const strokes = notebook.ink[notebook.page] ?? [];
  const currentExample = notebook.page === 1 ? example : null;
  const pageNumber = notebook.page;
  const { tool, color, zoom, thickness, finger } = settings;
  const pageReady = !notebook.pdf || ready;
  const error = pdfError || pageError;
  const savingFailed = /unavailable|could not/i.test(storageStatus);

  useEffect(() => {
    if (!menu) return;
    function outside(event) {
      if (!event.target.closest?.('.tool-menu')) setMenu('');
    }
    function escape(event) { if (event.key === 'Escape') setMenu(''); }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [menu]);
  useEffect(() => {
    const target = paper.current;
    if (!notebook.pdf) {
      target.width = blankSize.width;
      target.height = blankSize.height;
      drawPaper(target, currentExample);
      return;
    }
    if (!pdf) return;
    let disposed = false;
    let render;
    (async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        if (disposed) return;
        const original = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 1600 / Math.max(original.width, original.height) });
        const dimensions = { width: Math.ceil(viewport.width), height: Math.ceil(viewport.height) };
        target.width = dimensions.width;
        target.height = dimensions.height;
        render = page.render({ canvas: target, viewport });
        await render.promise;
        if (!disposed) {
          setSize(dimensions);
          setReady(true);
        }
      } catch {
        if (!disposed) setPageError('This PDF page could not be displayed.');
      }
    })();
    return () => { disposed = true; render?.cancel(); };
  }, [currentExample, notebook.pdf, pageNumber, pdf]);


  function update(change) {
    setSettings(previous => ({ ...previous, ...change }));
  }

  function changeZoom(value) {
    update({ zoom: Math.max(50, Math.min(300, Math.round(value))) });
  }

  function replaceInk(next) {
    save({ ...notebook, ink: { ...notebook.ink, [pageNumber]: next } });
  }

  function commit(stroke) {
    replaceInk([...strokes, stroke]);
    setRedoStack([]);
    if (stroke.tool === 'pen' || stroke.tool === 'erase') {
      tutor.current?.finishMark(stroke.points.at(-1), stroke.tool === 'pen');
    }
  }

  function undo() {
    if (!strokes.length) return;
    const removed = strokes.at(-1);
    const remaining = strokes.slice(0, -1);
    tutor.current?.resetDrawing();
    setSelection(null);
    setRedoStack(previous => [...previous, removed]);
    replaceInk(remaining);
    if (removed.tool !== 'highlight' && (notebook.pdf || remaining.some(stroke => stroke.tool === 'pen'))) {
      tutor.current?.finishMark(removed.points.at(-1));
    }
  }

  function redo() {
    if (!redoStack.length) return;
    const restored = redoStack.at(-1);
    tutor.current?.resetDrawing();
    setSelection(null);
    replaceInk([...strokes, restored]);
    setRedoStack(previous => previous.slice(0, -1));
    if (restored.tool !== 'highlight') tutor.current?.finishMark(restored.points.at(-1));
  }

  function command(event) {
    if (event.target.closest('input,textarea,select') || !(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    if (!['y', 'z'].includes(key)) return;
    event.preventDefault();
    if (event.shiftKey || key === 'y') redo();
    else undo();
  }

  async function download(pageOnly) {
    setMenu('');
    setExporting(true);
    try { await exportNotebook(notebook, example, pageOnly); }
    catch { notice('Could not export the notebook. The original PDF may restrict editing.'); }
    finally { setExporting(false); }
  }

  const selected = selection?.width && selection?.height ? selection : null;
  return <>
    <header className="notebook-header">
      <Link className="fuji-brand" href="/" aria-label="FujiVoice home"><span><BookOpen size={21} /></span><b>FujiVoice</b></Link>
      <div className="notebook-path">
        <button type="button" title="Notebooks and practice" aria-label="Open notebooks" onClick={library}>
          <FolderOpen size={18} /><span>Notebooks</span>
        </button><ChevronRight size={15} />
        <input aria-label="Notebook title" key={notebook.title} defaultValue={notebook.title} maxLength={90}
          onBlur={event => {
            const title = event.target.value.trim();
            if (title && title !== notebook.title) save({ ...notebook, title });
            else event.target.value = notebook.title;
          }}
          onKeyDown={event => {
            if (event.key === 'Escape') event.currentTarget.value = notebook.title;
            if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur();
          }} />
      </div>
      <span role="status" className={'saved-label' + (savingFailed ? ' failed' : '')} title={storageStatus}>
        {savingFailed ? <CloudOff size={16} /> : <Check size={15} />}<span>{storageStatus}</span>
      </span>
      <div className="tool-menu">
        <button className="fuji-secondary export-toggle" aria-label="Export PDF" aria-expanded={menu === 'export'}
          disabled={!pageReady || Boolean(error) || exporting} onClick={() => setMenu(menu === 'export' ? '' : 'export')}>
          <Download size={16} /><span>{exporting ? 'Exporting…' : 'Export'}</span><ChevronDown size={14} />
        </button>
        {menu === 'export' && <div className="tool-pop export-menu">
          <button onClick={() => download(true)}>Current page PDF</button>
          <button onClick={() => download(false)}>All pages PDF</button>
        </div>}
      </div>
    </header>
    <div className="fuji-desk" onKeyDown={command}>
      <div className="fuji-toolbar" aria-label="Notebook tools">
        <div className="toolbar-group">
          <button type="button" className="fuji-icon" aria-label="Undo last stroke" title="Undo" disabled={!strokes.length} onClick={undo}><Undo2 size={19} /></button>
          <button type="button" className="fuji-icon" aria-label="Redo last stroke" title="Redo" disabled={!redoStack.length} onClick={redo}><Redo2 size={19} /></button>
        </div>
        <div className="toolbar-group">
          {tools.map(({ id, label, Icon }) => <button type="button" key={id} title={label} aria-label={label}
            aria-pressed={tool === id} className="fuji-tool" onClick={() => update({ tool: id })}>
            <Icon size={19} /><span>{label}</span>
          </button>)}
        </div>
        <div className="fuji-ink-colors" aria-label="Pen colors">
          {Object.entries(colors).map(([name, value]) => <button key={name} type="button" title={name}
            aria-label={name} aria-pressed={value === color} style={{ '--ink': value }}
            onClick={() => update({ color: value, tool: 'pen' })} />)}
        </div>
        <div className="tool-menu">
          <button className="fuji-icon" aria-label="Notebook settings" title="Notebook settings" aria-expanded={menu === 'ink'}
            onClick={() => setMenu(menu === 'ink' ? '' : 'ink')}><SlidersHorizontal size={18} /></button>
          {menu === 'ink' && <div className="tool-pop ink-menu">
            <label>Pen width <output>{thickness} pt</output>
              <input type="range" aria-label="Pen width" min="1" max="8" step=".5" value={thickness}
                onChange={event => update({ thickness: Number(event.target.value) })} />
            </label>
            <label><input type="checkbox" checked={finger} onChange={event => update({ finger: event.target.checked })} /> Draw with finger</label>
            <p>{finger ? 'Use two fingers to move or zoom.' : 'Use a stylus or mouse for ink. One finger moves the page.'}</p>
            <div className="notebook-personalization">
              <label>Appearance
                <select value={preferences.theme} onChange={event => {
                  const theme = event.target.value;
                  setPreferences(previous => ({ ...previous, theme }));
                  savePreference('theme', theme);
                }}>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
              </label>
              <label>Phonon voice
                <select value={preferences.phononVoice} onChange={event => {
                  const phononVoice = event.target.value;
                  setPreferences(previous => ({ ...previous, phononVoice }));
                  savePreference('phonon-voice', phononVoice);
                  tutor.current?.previewVoice(phononVoice);
                }}>
                  {Object.entries(phononVoices).map(([key, voice]) => <option key={key} value={key}>{voice.name}</option>)}
                </select>
              </label>
              <label>Speaking speed
                <select value={preferences.speechRate} onChange={event => {
                  const speechRate = Number(event.target.value);
                  setPreferences(previous => ({ ...previous, speechRate }));
                  savePreference('speech-rate', speechRate);
                }}>
                  {speechRates.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <p>Reload FujiVoice to apply a new speed. Preview uses the current speed.</p>
              <button type="button" className="fuji-secondary" onClick={() => tutor.current?.previewVoice(preferences.phononVoice)}>
                Preview voice
              </button>
            </div>
          </div>}
        </div>
      </div>
      <div className="fuji-board" ref={board} tabIndex={0} aria-label="Worksheet viewport">
        {error ? <p className="fuji-empty" role="alert">{error}</p> : !pageReady && <p className="fuji-empty" role="status">Opening page…</p>}
        <div className={'fuji-paper ' + (pageReady && !error ? '' : 'fuji-paper-hidden')}
          style={{ '--page-ratio': size.width + ' / ' + size.height, '--page-zoom': zoom + '%', '--page-max': 8.1 * zoom + 'px' }}>
          <canvas ref={paper} aria-label="Worksheet page">{currentExample?.problem}</canvas>
          <InkLayer canvasRef={ink} board={board} size={size} ready={pageReady && !error}
            strokes={notebook.ink[pageNumber]} commit={commit} selection={selection} select={setSelection}
            tool={tool} color={color} thickness={thickness} finger={finger} zoom={zoom} changeZoom={changeZoom}
            onStart={() => tutor.current?.startMark()} />
        </div>
      </div>
      <footer className="fuji-pagebar">
        <div className="fuji-page-controls">
          <button className="fuji-icon" aria-label="Previous page" disabled={pageNumber <= 1}
            onClick={() => save({ ...notebook, page: pageNumber - 1 })}><ChevronLeft size={18} /></button>
          <span>{pageNumber} / {notebook.pageCount}</span>
          <button className="fuji-icon" aria-label="Next page" disabled={pageNumber >= notebook.pageCount}
            onClick={() => save({ ...notebook, page: pageNumber + 1 })}><ChevronRight size={18} /></button>
          {!notebook.pdf && <button className="fuji-icon" aria-label="Add page" title="Add page"
            onClick={() => save({ ...notebook, page: notebook.pageCount + 1, pageCount: notebook.pageCount + 1 })}><FilePlus2 size={18} /></button>}
        </div>
        <div className="fuji-page-controls">
          <button className="fuji-icon" aria-label="Zoom out" disabled={zoom <= 50} onClick={() => changeZoom(zoom - 15)}><Minus size={17} /></button>
          <button className="zoom-readout" aria-label="Reset zoom" onClick={() => changeZoom(100)}>{zoom}%</button>
          <button className="fuji-icon" aria-label="Zoom in" disabled={zoom >= 300} onClick={() => changeZoom(zoom + 15)}><Plus size={17} /></button>
        </div>
      </footer>
      {selected && <div className="selection-actions">
        {collapsed ? <button onClick={togglePanel}><Sparkles size={15} /> Ask about selection</button>
          : <span>Selection attached</span>}
        <button aria-label="Clear selection" onClick={() => setSelection(null)}><X size={16} /></button>
      </div>}
    </div>
    <TutorPanel ref={tutor} example={currentExample} selection={selected}
      capture={automatic => pageReady && !error && captureSelection(paper.current, ink.current, automatic ? wholePage : selected ?? wholePage)}
      clearSelection={() => setSelection(null)} preferences={preferences} setPreferences={setPreferences}
      status={status} passcode={passcode} setPasscode={setPasscode} pageReady={pageReady && !error}
      collapsed={collapsed} togglePanel={togglePanel} />
  </>;
}
export default function Notebook() {
  const [notebooks, setNotebooks] = useState([]);
  const [active, setActive] = useState(null);
  const [pdfState, setPdfState] = useState(null);
  const [topic, setTopic] = useState('');
  const [loading, setLoading] = useState(true);
  const [storageStatus, setStorageStatus] = useState('');
  const [notice, setNotice] = useState('');
  const dialog = useRef(null);
  const [settings, setSettings] = useState({ tool: 'pen', color: colors.Ink, zoom: 100, thickness: 2.5, finger: true });
  const [preferences, setPreferences] = useState({
    voice: true, auto: false, phononVoice: 'default', speechRate: defaultSpeechRate, theme: 'light',
  });
  const [status, setStatus] = useState(null);
  const [passcode, setPasscode] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const input = useRef(null);
  const latest = useRef([]);
  const pending = useRef(Promise.resolve());
  const saveVersion = useRef(0);
  const deleting = useRef(new Set());

  useEffect(() => {
    const probe = new AbortController();
    const media = window.matchMedia('(max-width: 999px)');
    const adjust = () => setCollapsed(media.matches);
    adjust();
    media.addEventListener('change', adjust);
    const saved = readPreferences();
    fetch('/api/tutor', { signal: probe.signal, cache: 'no-store' })
      .then(response => response.ok ? response.json() : Promise.reject())
      .then(config => {
        if (probe.signal.aborted) return;
        setStatus(config);
        setPreferences(previous => ({ ...previous, auto: config.ready && saved.auto }));
      })
      .catch(() => { if (!probe.signal.aborted) setStatus({ ready: false }); });
    return () => { probe.abort(); media.removeEventListener('change', adjust); };
  }, []);

  useEffect(() => {
    let activeEffect = true;
    (async () => {
      try {
        const records = await listNotebooks();
        if (!activeEffect) return;
        const sorted = records.sort((a, b) => b.updatedAt - a.updatedAt);
        if (!sorted.length) {
          const initial = createNotebook('Balance an equation', { exampleId: 'balance' });
          sorted.push(initial);
          await saveNotebook(initial);
        }
        if (!activeEffect) return;
        latest.current = sorted;
        setNotebooks(sorted);
        setActive(sorted[0].id);
        setStorageStatus('Saved on this device');
      } catch {
        if (!activeEffect) return;
        const initial = createNotebook('Balance an equation', { exampleId: 'balance' });
        latest.current = [initial];
        setNotebooks([initial]);
        setActive(initial.id);
        setStorageStatus('Storage unavailable — export to keep your work');
      } finally {
        if (activeEffect) {
          setPreferences(previous => ({ ...readPreferences(), auto: previous.auto }));
          setLoading(false);
        }
      }
    })();
    return () => { activeEffect = false; };
  }, []);

  const notebook = notebooks.find(record => record.id === active);
  const pdfBlob = notebook?.pdf;
  const example = practice.find(item => item.id === notebook?.exampleId);
  const visiblePdf = pdfState?.id === active ? pdfState : null;

  function save(record) {
    if (deleting.current.has(record.id)) return;
    const updated = { ...record, updatedAt: Date.now() };
    const updatedList = [updated, ...latest.current.filter(item => item.id !== updated.id)];
    latest.current = updatedList;
    setNotebooks(updatedList);
    setStorageStatus('Saving…');
    const current = ++saveVersion.current;
    pending.current = pending.current.catch(() => {}).then(() => saveNotebook(updated))
      .then(() => { if (current === saveVersion.current) setStorageStatus('Saved on this device'); })
      .catch(() => { if (current === saveVersion.current) setStorageStatus('Could not save — export to keep your work'); });
  }

  useEffect(() => {
    if (!pdfBlob) return;
    let disposed = false;
    let task;
    (async () => {
      try {
        const [library, buffer] = await Promise.all([loadPdfLibrary(), pdfBlob.arrayBuffer()]);
        if (disposed) return;
        task = library.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false });
        const pdf = await task.promise;
        if (disposed) return;
        setPdfState({ id: active, document: pdf });
        const record = latest.current.find(item => item.id === active);
        if (record && (record.pageCount !== pdf.numPages || record.page > pdf.numPages)) {
          save({ ...record, pageCount: pdf.numPages, page: Math.min(record.page, pdf.numPages) });
        }
      } catch {
        if (!disposed) setPdfState({ id: active, error: 'This PDF could not be opened. Try an unprotected PDF.' });
      }
    })();
    return () => {
      disposed = true;
      task?.destroy().catch(() => {});
    };
  }, [active, pdfBlob]);

  function open(record) {
    setNotice('');
    if (record.id !== active) setPdfState(null);
    setActive(record.id);
    dialog.current?.close();
  }

  async function remove(record) {
    if (deleting.current.has(record.id) ||
      !window.confirm('Delete "' + record.title + '" from this browser? Export a PDF first if you want to keep it.')) return;
    deleting.current.add(record.id);
    setNotice('');
    const removing = pending.current.catch(() => {}).then(() => deleteNotebook(record.id));
    pending.current = removing;
    try {
      await removing;
      const remaining = latest.current.filter(item => item.id !== record.id);
      latest.current = remaining;
      setNotebooks(remaining);
      setActive(current => current === record.id ? remaining[0]?.id ?? null : current);
      if (!remaining.length && !dialog.current.open) dialog.current.showModal();
    } catch {
      setNotice('Could not delete the saved notebook. No work was removed.');
    } finally {
      deleting.current.delete(record.id);
    }
  }

  function add(exampleId) {
    const sample = practice.find(item => item.id === exampleId);
    const existing = sample && notebooks.find(record => record.exampleId === sample.id);
    if (existing) { open(existing); return; }
    const created = createNotebook(sample?.title ?? 'Untitled notebook', { exampleId });
    save(created);
    open(created);
  }

  async function importPdf(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf') || !file.size || file.size > 25 * 1024 * 1024) {
      dialog.current?.close();
      setNotice('Choose a non-empty PDF of 25 MB or less.');
      return;
    }
    const signature = await file.slice(0, 1024).text().catch(() => '');
    if (!signature.includes('%PDF-')) {
      dialog.current?.close();
      setNotice('This file is not a PDF.');
      return;
    }
    const created = createNotebook(file.name.slice(0, -4).slice(0, 90) || 'Worksheet', { pdf: file });
    save(created);
    open(created);
  }

  return (
    <main className={'fuji-workspace' + (collapsed ? ' focus-mode' : '')} data-theme={preferences.theme}>
      <dialog className="library-dialog" aria-label="Notebook library" ref={dialog}
        onClick={event => { if (event.target === dialog.current) dialog.current.close(); }}>
        <aside className="fuji-library">
          <header><h1>Notebooks</h1><button type="button" aria-label="Close notebooks" className="fuji-icon" onClick={() => dialog.current.close()}><X size={20} /></button></header>
          <div className="library-actions">
            <button className="fuji-primary" type="button" disabled={loading} onClick={() => add()}><Plus size={17} /> New notebook</button>
            <button className="fuji-secondary" type="button" disabled={loading} onClick={() => input.current?.click()}><Upload size={16} /> Import PDF</button>
            <input ref={input} type="file" hidden accept="application/pdf,.pdf" onChange={importPdf} aria-label="Import a PDF" />
          </div>
        <ul className="fuji-library-list">
          {notebooks.map(record => <li key={record.id}><button type="button" aria-current={record.id === active ? 'page' : undefined}
            onClick={() => open(record)}><FileText size={16} /><span>{record.title}</span></button>
            <button type="button" className="fuji-delete" aria-label={'Delete ' + record.title} onClick={() => remove(record)}>
              <Trash2 size={14} />
            </button></li>)}
        </ul>
        <div className="fuji-practice-list">
          <label htmlFor="fuji-practice-topic">Practice examples</label>
          <select id="fuji-practice-topic" value={topic} onChange={event => setTopic(event.target.value)}>
            <option value="">All topics</option>
            {[...new Set(practice.map(item => item.topic))].map(item => <option key={item}>{item}</option>)}
          </select>
          <ul>{practice.filter(item => !topic || item.topic === topic).map(item => <li key={item.id}>
            <button type="button" disabled={loading} onClick={() => add(item.id)}>{item.title}</button>
          </li>)}</ul>
        </div>
        </aside>
      </dialog>
      {notice && <div className="fuji-work-notice" role="alert">{notice}
        <button className="fuji-icon" aria-label="Dismiss notice" onClick={() => setNotice('')}><X size={16} /></button>
      </div>}
      {!notebook && <div className="empty-library">{loading ? 'Opening your workspace…' : <>
        <h1>Your notebook is ready to begin.</h1>
        <button className="fuji-primary" onClick={() => dialog.current.showModal()}>Open notebooks</button>
      </>}</div>}
      {notebook && <NotebookPage key={notebook.id + ':' + notebook.page}
        notebook={notebook} example={example} pdf={visiblePdf?.document} pdfError={visiblePdf?.error}
        save={save} notice={setNotice} library={() => dialog.current.showModal()} storageStatus={storageStatus}
        settings={settings} setSettings={setSettings} preferences={preferences} setPreferences={setPreferences}
        status={status} passcode={passcode} setPasscode={setPasscode} collapsed={collapsed}
        togglePanel={() => setCollapsed(previous => !previous)} />}
    </main>
  );
}
