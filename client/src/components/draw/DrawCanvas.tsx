import { CANVAS_H, CANVAS_W } from '@shared/types';
import { useEffect, useRef, useState } from 'react';
import { applyOp, renderAll } from '../../lib/drawing';
import { getDrawStore, onDrawOp, pushOp } from '../../lib/drawStore';
import { socket } from '../../lib/socket';

const COLORS = [
  '#000000', '#7f7f7f', '#ffffff', '#e53935', '#fb8c00', '#fdd835', '#43a047',
  '#1b5e20', '#29b6f6', '#1e40af', '#8e24aa', '#ec407a', '#795548', '#f5c6a0',
];
const SIZES = [4, 10, 22, 40];
type Tool = 'pen' | 'eraser' | 'fill';

const uid = () => Math.random().toString(36).slice(2, 10);

/** Canevas partagé : le dessinateur dessine, tout le monde voit le dessin en direct. */
export function DrawCanvas({ canDraw }: { canDraw: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [color, setColor] = useState('#000000');
  const [size, setSize] = useState(10);
  const [tool, setTool] = useState<Tool>('pen');

  // Rendu : tout le dessin au montage et à chaque remise à zéro, puis morceau par morceau.
  useEffect(() => {
    const ctx = canvas.current!.getContext('2d', { willReadFrequently: true })!;
    renderAll(ctx, getDrawStore().ops);
    return onDrawOp((op) => (op ? applyOp(ctx, op) : renderAll(ctx, getDrawStore().ops)));
  }, []);

  // --- Saisie du dessinateur ---
  const stroke = useRef<{ id: string; buffer: number[]; last: [number, number] | null; timer?: number } | null>(null);

  const toCanvas = (e: React.PointerEvent): [number, number] => {
    const r = canvas.current!.getBoundingClientRect();
    return [
      Math.round(((e.clientX - r.left) / r.width) * CANVAS_W),
      Math.round(((e.clientY - r.top) / r.height) * CANVAS_H),
    ];
  };

  /** Envoie la partie du trait pas encore envoyée (en répétant le dernier point pour la continuité). */
  const flush = () => {
    const s = stroke.current;
    if (!s || s.buffer.length === 0) return;
    const op = { kind: 'stroke' as const, id: s.id, color: tool === 'eraser' ? '#ffffff' : color, size, points: s.buffer };
    socket.emit('draw:op', op);
    s.buffer = s.last ? [...s.last] : [];
  };

  const down = (e: React.PointerEvent) => {
    if (!canDraw) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const [x, y] = toCanvas(e);
    if (tool === 'fill') {
      const op = { kind: 'fill' as const, id: uid(), color, x, y };
      pushOp(op);
      socket.emit('draw:op', op);
      return;
    }
    const op = { kind: 'stroke' as const, id: uid(), color: tool === 'eraser' ? '#ffffff' : color, size, points: [x, y] };
    pushOp(op);
    stroke.current = { id: op.id, buffer: [x, y], last: [x, y] };
    stroke.current.timer = window.setInterval(flush, 40);
  };

  const move = (e: React.PointerEvent) => {
    const s = stroke.current;
    if (!s || !canDraw) return;
    const [x, y] = toCanvas(e);
    if (s.last && Math.abs(s.last[0] - x) + Math.abs(s.last[1] - y) < 2) return;
    const chunk = [...(s.last ?? []), x, y];
    pushOp({ kind: 'stroke', id: s.id, color: tool === 'eraser' ? '#ffffff' : color, size, points: chunk });
    s.buffer.push(x, y);
    s.last = [x, y];
  };

  const up = () => {
    const s = stroke.current;
    if (!s) return;
    clearInterval(s.timer);
    flush();
    stroke.current = null;
  };

  const clear = () => {
    const op = { kind: 'clear' as const, id: uid() };
    pushOp(op);
    socket.emit('draw:op', op);
  };

  return (
    <div className="flex flex-col gap-2">
      <canvas
        ref={canvas}
        width={CANVAS_W}
        height={CANVAS_H}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        className={`aspect-[4/3] w-full touch-none rounded-2xl bg-white shadow-xl ring-1 ring-white/20 ${
          canDraw ? (tool === 'fill' ? 'cursor-cell' : 'cursor-crosshair') : 'cursor-default'
        }`}
      />
      {canDraw && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-slate-900/70 p-2">
          <div className="flex flex-wrap gap-1">
            {COLORS.map((c) => (
              <button
                key={c}
                aria-label={`Couleur ${c}`}
                onClick={() => {
                  setColor(c);
                  if (tool === 'eraser') setTool('pen');
                }}
                className={`h-7 w-7 rounded-full ring-2 transition ${color === c && tool !== 'eraser' ? 'scale-110 ring-violet-400' : 'ring-white/10'}`}
                style={{ background: c }}
              />
            ))}
          </div>
          <div className="flex items-center gap-1 border-l border-white/10 pl-2">
            {SIZES.map((s) => (
              <button
                key={s}
                aria-label={`Taille ${s}`}
                onClick={() => setSize(s)}
                className={`grid h-9 w-9 place-items-center rounded-lg ${size === s ? 'bg-violet-500/40' : 'bg-white/5 hover:bg-white/10'}`}
              >
                <span className="rounded-full bg-slate-100" style={{ width: Math.min(26, s / 1.4 + 3), height: Math.min(26, s / 1.4 + 3) }} />
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1 border-l border-white/10 pl-2">
            <ToolButton active={tool === 'pen'} onClick={() => setTool('pen')} label="Crayon">✏️</ToolButton>
            <ToolButton active={tool === 'eraser'} onClick={() => setTool('eraser')} label="Gomme">🧽</ToolButton>
            <ToolButton active={tool === 'fill'} onClick={() => setTool('fill')} label="Pot de peinture">🪣</ToolButton>
            <ToolButton onClick={() => socket.emit('draw:undo')} label="Annuler">↩️</ToolButton>
            <ToolButton onClick={clear} label="Tout effacer">🗑️</ToolButton>
          </div>
        </div>
      )}
    </div>
  );
}

function ToolButton(props: { active?: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button
      title={props.label}
      aria-label={props.label}
      onClick={props.onClick}
      className={`grid h-9 w-9 place-items-center rounded-lg text-lg ${props.active ? 'bg-violet-500/40' : 'bg-white/5 hover:bg-white/10'}`}
    >
      {props.children}
    </button>
  );
}
