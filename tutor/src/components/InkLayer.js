'use client';

import { useEffect, useRef } from 'react';
import { drawInk } from '@/lib/paper';

const empty = [];
const clamp = value => Math.min(1, Math.max(0, value));

function point(event, box) {
  return { x: clamp((event.clientX - box.left) / box.width), y: clamp((event.clientY - box.top) / box.height) };
}

function bounds(a, b) {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
}

export default function InkLayer({ canvasRef, board, size, ready, strokes = empty, commit, select, selection,
  tool, color, thickness, finger, zoom, changeZoom, onStart }) {
  const active = useRef(null);
  const touches = useRef(new Map());
  const navigation = useRef(null);
  const frame = useRef(null);
  const snapshot = useRef(null);
  const previewed = useRef(null);
  const penUp = useRef(-Infinity);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (previewed.current && strokes.at(-1) === previewed.current &&
      canvas.width === size.width && canvas.height === size.height) {
      previewed.current = null;
      return () => cancelAnimationFrame(frame.current);
    }
    previewed.current = null;
    canvas.width = size.width;
    canvas.height = size.height;
    drawInk(canvas, strokes);
    return () => cancelAnimationFrame(frame.current);
  }, [size, strokes, canvasRef]);

  function drawPreview(stroke) {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(snapshot.current, 0, 0);
    drawInk(canvas, [stroke], false);
  }

  function cancelMark() {
    if (!active.current) return;
    cancelAnimationFrame(frame.current);
    if (active.current.selecting) select(null);
    drawInk(canvasRef.current, strokes);
    active.current = null;
  }

  function startNavigation() {
    cancelMark();
    const [a, b = a] = touches.current.values();
    const box = canvasRef.current.getBoundingClientRect();
    const x = (a.x + b.x) / 2;
    const y = (a.y + b.y) / 2;
    navigation.current = {
      distance: Math.hypot(a.x - b.x, a.y - b.y), zoom,
      x: (x - box.left) / box.width, y: (y - box.top) / box.height,
    };
  }

  function down(event) {
    if (!ready || (event.button !== 0 && event.button !== 5)) return;
    const canvas = event.currentTarget;
    const touch = event.pointerType === 'touch';
    if (touch && (active.current?.pen || performance.now() - penUp.current < 250)) return;
    const pen = event.pointerType === 'pen';
    if (pen) {
      touches.current.clear();
      navigation.current = null;
      cancelMark();
    }
    canvas.setPointerCapture(event.pointerId);
    if (touch || tool === 'pan') {
      touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touches.current.size > 1 || tool === 'pan' || (touch && !finger)) {
        startNavigation();
        return;
      }
    }
    if (active.current || navigation.current || !event.isPrimary) return;
    const box = canvas.getBoundingClientRect();
    const origin = point(event, box);
    const action = pen && event.button === 5 ? 'erase' : tool;
    const selecting = action === 'select';
    const width = { pen: thickness, highlight: 16, erase: 22 }[action] / 720;
    const stroke = { tool: action, color, width, points: [origin] };
    active.current = { pointer: event.pointerId, pen, box, origin, selecting, stroke };
    onStart();
    select(null);
    if (!selecting) {
      // Copy the existing page once, not its entire stroke history on every pointermove.
      const saved = snapshot.current ??= document.createElement('canvas');
      if (saved.width !== canvas.width || saved.height !== canvas.height) {
        saved.width = canvas.width;
        saved.height = canvas.height;
      } else {
        saved.getContext('2d').clearRect(0, 0, saved.width, saved.height);
      }
      saved.getContext('2d').drawImage(canvas, 0, 0);
      drawPreview(stroke);
    }
  }

  function move(event) {
    if (touches.current.has(event.pointerId)) {
      touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (navigation.current) {
        const [a, b = a] = touches.current.values();
        const start = navigation.current;
        const x = (a.x + b.x) / 2;
        const y = (a.y + b.y) / 2;
        if (start.distance > 0) changeZoom(start.zoom * Math.hypot(a.x - b.x, a.y - b.y) / start.distance);
        cancelAnimationFrame(frame.current);
        frame.current = requestAnimationFrame(() => {
          if (!canvasRef.current || !board.current) return;
          const box = canvasRef.current.getBoundingClientRect();
          board.current.scrollBy(box.left + start.x * box.width - x, box.top + start.y * box.height - y);
        });
        return;
      }
    }
    const mark = active.current;
    if (!mark || mark.pointer !== event.pointerId) return;
    if (mark.selecting) {
      select(bounds(mark.origin, point(event, mark.box)));
      return;
    }
    const coalesced = event.nativeEvent.getCoalescedEvents?.();
    for (const sample of coalesced?.length ? coalesced : [event]) {
      const next = point(sample, mark.box);
      const last = mark.stroke.points.at(-1);
      if (Math.hypot(next.x - last.x, next.y - last.y) > .0004) mark.stroke.points.push(next);
    }
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => drawPreview(mark.stroke));
  }

  function finish(event, cancelled = false) {
    if (touches.current.delete(event.pointerId) && navigation.current) {
      if (touches.current.size) startNavigation();
      else navigation.current = null;
      return;
    }
    const mark = active.current;
    if (!mark || mark.pointer !== event.pointerId) return;
    if (mark.pen) penUp.current = performance.now();
    if (cancelled) { cancelMark(); return; }
    active.current = null;
    cancelAnimationFrame(frame.current);
    const end = point(event, mark.box);
    if (mark.selecting) {
      const region = bounds(mark.origin, end);
      select(region.width * mark.box.width >= 10 && region.height * mark.box.height >= 10 ? region : null);
    } else {
      const last = mark.stroke.points.at(-1);
      if (last.x !== end.x || last.y !== end.y) mark.stroke.points.push(end);
      drawPreview(mark.stroke);
      previewed.current = mark.stroke;
      commit(mark.stroke);
    }
  }

  return <>
    <canvas ref={canvasRef} className={'fuji-ink ' + tool} aria-label="Draw or select a worksheet step"
      onContextMenu={event => event.preventDefault()}
      onPointerDown={down} onPointerMove={move} onPointerUp={event => finish(event)}
      onPointerCancel={event => finish(event, true)} onLostPointerCapture={event => finish(event, true)} />
    {selection && <div className="fuji-selection" style={{
      left: selection.x * 100 + '%', top: selection.y * 100 + '%',
      width: selection.width * 100 + '%', height: selection.height * 100 + '%',
    }} />}
  </>;
}
