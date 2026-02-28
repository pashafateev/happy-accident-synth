import React, { useState, useCallback, useEffect } from 'react';
import { useSynthStore, MOD_TARGETS, MOD_SOURCES, type ModSource, type LFOShape, type EnvShape } from '../store/synthStore';
import { Dices, X } from 'lucide-react';
import { audioEngine } from '../engine/AudioEngine';
import { Knob } from './Knob';

const lfoShapes: { id: LFOShape; label: string }[] = [
  { id: 'sine', label: 'SIN' },
  { id: 'triangle', label: 'TRI' },
  { id: 'square', label: 'SQR' },
  { id: 'sawtooth', label: 'SAW' },
];

const envShapes: { id: EnvShape; label: string }[] = [
  { id: 'linear', label: 'LIN' },
  { id: 'exponential', label: 'EXP' },
  { id: 'logarithmic', label: 'LOG' },
];

const groups = Array.from(new Set(MOD_TARGETS.map(t => t.group)));

function getRoutingAmount(modMatrix: { source: string; target: string; amount: number }[], source: string, target: string): number {
  const r = modMatrix.find(r => r.source === source && r.target === target);
  return r ? r.amount : 0;
}

function amountToColor(amount: number): string {
  if (Math.abs(amount) < 0.01) return 'transparent';
  const intensity = Math.abs(amount);
  if (amount > 0) {
    return `rgba(232, 160, 48, ${0.15 + intensity * 0.85})`;
  }
  return `rgba(204, 102, 51, ${0.15 + intensity * 0.85})`;
}

function amountToGlow(amount: number): string {
  if (Math.abs(amount) < 0.01) return 'none';
  const intensity = Math.abs(amount);
  if (amount > 0) {
    return `0 0 ${4 + intensity * 8}px rgba(232, 160, 48, ${intensity * 0.4})`;
  }
  return `0 0 ${4 + intensity * 8}px rgba(204, 102, 51, ${intensity * 0.4})`;
}

function getTargetLabel(targetId: string): string {
  const t = MOD_TARGETS.find(t => t.id === targetId);
  if (!t) return targetId;
  return `${t.group} > ${t.label}`;
}

function getSourceLabel(sourceId: string): string {
  const s = MOD_SOURCES.find(s => s.id === sourceId);
  return s ? s.label : sourceId;
}

export const ModMatrix: React.FC = () => {
  const patch = useSynthStore(state => state.patch);
  const setParam = useSynthStore(state => state.setParam);
  const setModRouting = useSynthStore(state => state.setModRouting);
  const randomizeModMatrix = useSynthStore(state => state.randomizeModMatrix);

  const [editingCell, setEditingCell] = useState<{ source: ModSource; target: string } | null>(null);
  const [modActivity, setModActivity] = useState<Record<string, number>>({});

  useEffect(() => {
    audioEngine.onModUpdate = (values) => {
      setModActivity(values);
    };
    return () => { audioEngine.onModUpdate = null; };
  }, []);

  const handleCellClick = useCallback((source: ModSource, target: string) => {
    setEditingCell({ source, target });
  }, []);

  const handleAmountChange = useCallback((source: ModSource, target: string, amount: number) => {
    setModRouting(source, target, amount);
  }, [setModRouting]);

  const handleClearCell = useCallback((source: ModSource, target: string) => {
    setModRouting(source, target, 0);
    setEditingCell(null);
  }, [setModRouting]);

  const editingAmount = editingCell
    ? getRoutingAmount(patch.modMatrix, editingCell.source, editingCell.target)
    : 0;

  const modEnv = patch.modEnv || { attack: 0.01, decay: 0.4, sustain: 0.3, release: 0.8, shape: 'exponential' as EnvShape };
  const lfo2 = patch.lfo2 || { rate: 5, shape: 'sine' as LFOShape };
  const sampleHold = patch.sampleHold || { rate: 4 };

  return (
    <div className="flex flex-col gap-4 h-full">
      <div className="flex justify-between items-center">
        <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-[#e8a030]" data-testid="text-mod-matrix-title">
          Mod Matrix
        </h2>
        <button
          onClick={randomizeModMatrix}
          className="flex items-center gap-1.5 bg-[#1a1714] border border-[#3a332c] px-3 py-2 rounded-sm text-xs hover:border-[#e8a030]/50 transition-colors text-[#9a8e7e] hover:text-[#e8dcc8]"
          data-testid="button-randomize-mod-matrix"
        >
          <Dices size={14} />
          RANDOMIZE
        </button>
      </div>

      <div className="flex gap-3 flex-wrap">
        <div className="bg-[#2a2520] border border-[#3a332c] rounded-sm p-3 flex-1 min-w-[200px] panel-groove relative">
          <div className="absolute top-0 left-0 w-full h-[2px] bg-[#e8a030]/30"></div>
          <div className="flex justify-between items-center mb-2">
            <span className="text-[10px] font-mono text-[#e8a030] uppercase tracking-wider">LFO 1</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex flex-col gap-1 flex-1">
              <span className="text-[9px] font-mono text-[#9a8e7e]">RATE</span>
              <input
                type="range"
                min={0.1}
                max={20}
                step={0.1}
                value={patch.lfo1.rate}
                onChange={(e) => setParam('lfo1', 'rate' as any, parseFloat(e.target.value))}
                className="w-full h-2 appearance-none bg-[#1a1714] rounded-sm cursor-pointer touch-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#e8a030] [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[#cc8833] [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-[#e8a030] [&::-moz-range-thumb]:border-0"
                data-testid="slider-lfo1-rate"
              />
              <span className="text-[9px] font-mono text-[#e8a030] text-center">{patch.lfo1.rate.toFixed(1)} Hz</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[9px] font-mono text-[#9a8e7e]">SHAPE</span>
              <div className="flex gap-1">
                {lfoShapes.map(s => (
                  <button
                    key={s.id}
                    onClick={() => setParam('lfo1', 'shape' as any, s.id)}
                    className={`px-2 py-1.5 text-[9px] font-mono rounded-sm border transition-all ${
                      patch.lfo1.shape === s.id
                        ? 'bg-[#e8a030]/20 border-[#e8a030] text-[#e8a030]'
                        : 'bg-[#1a1714] border-[#3a332c] text-[#9a8e7e] hover:border-[#5a4e40]'
                    }`}
                    data-testid={`button-lfo1-shape-${s.id}`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="bg-[#2a2520] border border-[#3a332c] rounded-sm p-3 flex-1 min-w-[200px] panel-groove relative">
          <div className="absolute top-0 left-0 w-full h-[2px] bg-[#cc6633]/30"></div>
          <div className="flex justify-between items-center mb-2">
            <span className="text-[10px] font-mono text-[#cc6633] uppercase tracking-wider">LFO 2</span>
            <span className="text-[8px] font-mono text-[#9a8e7e]/60">AUDIO-RATE FM</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex flex-col gap-1 flex-1">
              <span className="text-[9px] font-mono text-[#9a8e7e]">RATE</span>
              <input
                type="range"
                min={0.1}
                max={200}
                step={0.1}
                value={lfo2.rate}
                onChange={(e) => setParam('lfo2', 'rate' as any, parseFloat(e.target.value))}
                className="w-full h-2 appearance-none bg-[#1a1714] rounded-sm cursor-pointer touch-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#cc6633] [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[#dd7744] [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-[#cc6633] [&::-moz-range-thumb]:border-0"
                data-testid="slider-lfo2-rate"
              />
              <span className="text-[9px] font-mono text-[#cc6633] text-center">{lfo2.rate >= 20 ? `${Math.round(lfo2.rate)} Hz` : `${lfo2.rate.toFixed(1)} Hz`}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[9px] font-mono text-[#9a8e7e]">SHAPE</span>
              <div className="flex gap-1">
                {lfoShapes.map(s => (
                  <button
                    key={s.id}
                    onClick={() => setParam('lfo2', 'shape' as any, s.id)}
                    className={`px-2 py-1.5 text-[9px] font-mono rounded-sm border transition-all ${
                      lfo2.shape === s.id
                        ? 'bg-[#cc6633]/20 border-[#cc6633] text-[#cc6633]'
                        : 'bg-[#1a1714] border-[#3a332c] text-[#9a8e7e] hover:border-[#5a4e40]'
                    }`}
                    data-testid={`button-lfo2-shape-${s.id}`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="flex gap-3 flex-wrap">
        <div className="bg-[#2a2520] border border-[#3a332c] rounded-sm p-3 flex-1 min-w-[260px] panel-groove relative">
          <div className="absolute top-0 left-0 w-full h-[2px] bg-[#b44dff]/30"></div>
          <div className="flex justify-between items-center mb-2">
            <span className="text-[10px] font-mono text-[#b44dff] uppercase tracking-wider">ENV 1</span>
            <div className="flex gap-1">
              {envShapes.map(s => (
                <button
                  key={s.id}
                  onClick={() => setParam('modEnv', 'shape' as any, s.id)}
                  className={`px-1.5 py-0.5 text-[8px] font-mono rounded-sm border transition-all ${
                    modEnv.shape === s.id
                      ? 'bg-[#b44dff]/20 border-[#b44dff] text-[#b44dff]'
                      : 'bg-[#1a1714] border-[#3a332c] text-[#9a8e7e] hover:border-[#b44dff]/30'
                  }`}
                  data-testid={`button-env-shape-${s.id}`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-end justify-around gap-2">
            <Knob
              label="A"
              value={modEnv.attack}
              min={0}
              max={2}
              onChange={(v) => setParam('modEnv', 'attack' as any, v)}
              size={40}
              color="#b44dff"
              data-testid="knob-modenv-attack"
            />
            <Knob
              label="D"
              value={modEnv.decay}
              min={0}
              max={2}
              onChange={(v) => setParam('modEnv', 'decay' as any, v)}
              size={40}
              color="#b44dff"
              data-testid="knob-modenv-decay"
            />
            <Knob
              label="S"
              value={modEnv.sustain}
              min={0}
              max={1}
              onChange={(v) => setParam('modEnv', 'sustain' as any, v)}
              size={40}
              color="#b44dff"
              data-testid="knob-modenv-sustain"
            />
            <Knob
              label="R"
              value={modEnv.release}
              min={0}
              max={3}
              onChange={(v) => setParam('modEnv', 'release' as any, v)}
              size={40}
              color="#b44dff"
              data-testid="knob-modenv-release"
            />
          </div>
        </div>

        <div className="bg-[#2a2520] border border-[#3a332c] rounded-sm p-3 flex-1 min-w-[140px] max-w-[200px] panel-groove relative">
          <div className="absolute top-0 left-0 w-full h-[2px] bg-[#6cba6c]/30"></div>
          <div className="flex justify-between items-center mb-2">
            <span className="text-[10px] font-mono text-[#6cba6c] uppercase tracking-wider">S&H</span>
            <span className="text-[8px] font-mono text-[#9a8e7e]/60">RANDOM</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <Knob
              label="Rate"
              value={sampleHold.rate}
              min={0.5}
              max={50}
              onChange={(v) => setParam('sampleHold', 'rate' as any, v)}
              format={(v) => `${v.toFixed(1)} Hz`}
              size={48}
              color="#6cba6c"
              data-testid="knob-sh-rate"
            />
          </div>
        </div>
      </div>

      <div className="bg-[#2a2520] border border-[#3a332c] rounded-sm p-3 overflow-x-auto flex-1 panel-groove">
        <table className="w-full border-collapse min-w-[600px]">
          <thead>
            <tr>
              <th className="text-[10px] font-mono text-[#9a8e7e] uppercase tracking-wider p-1.5 text-left w-16"></th>
              {groups.map(group => (
                <th
                  key={group}
                  colSpan={MOD_TARGETS.filter(t => t.group === group).length}
                  className="text-[10px] font-mono text-[#e8a030] uppercase tracking-wider p-1.5 text-center border-b border-[#3a332c]/50"
                >
                  {group}
                </th>
              ))}
            </tr>
            <tr>
              <th className="text-[10px] font-mono text-[#9a8e7e] uppercase tracking-wider p-1.5 text-left border-b border-[#3a332c]/30"></th>
              {MOD_TARGETS.map(t => (
                <th key={t.id} className="text-[9px] font-mono text-[#9a8e7e]/60 uppercase p-1.5 text-center border-b border-[#3a332c]/30 min-w-[48px]">
                  {t.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {MOD_SOURCES.map(source => (
              <tr key={source.id}>
                <td className="text-[10px] font-mono text-[#e8a030] uppercase tracking-wider p-1.5 pr-3 whitespace-nowrap border-r border-[#3a332c]/30">
                  {source.label}
                </td>
                {MOD_TARGETS.map(target => {
                  const amount = getRoutingAmount(patch.modMatrix, source.id, target.id);
                  const isActive = Math.abs(amount) > 0.01;
                  const hasModActivity = modActivity[target.id] !== undefined && isActive;

                  return (
                    <td key={target.id} className="p-1 text-center">
                      <button
                        onClick={() => handleCellClick(source.id, target.id)}
                        className={`w-full aspect-square min-w-[44px] min-h-[44px] rounded-sm border transition-all duration-150 flex items-center justify-center ${
                          isActive
                            ? 'border-[#e8a030]/40'
                            : 'border-[#3a332c]/30 hover:border-[#e8a030]/20'
                        }`}
                        style={{
                          backgroundColor: amountToColor(amount),
                          boxShadow: hasModActivity ? amountToGlow(amount) : 'none',
                        }}
                        data-testid={`mod-cell-${source.id}-${target.id.replace('.', '-')}`}
                      >
                        {isActive && (
                          <span className="text-[9px] font-mono font-bold" style={{ color: amount > 0 ? '#e8a030' : '#cc6633' }}>
                            {amount > 0 ? '+' : ''}{(amount * 100).toFixed(0)}
                          </span>
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex gap-4 text-[9px] font-mono text-[#9a8e7e]/50 justify-center">
        <span><span className="inline-block w-3 h-3 rounded-sm bg-[rgba(232,160,48,0.5)] mr-1 align-middle"></span> Positive</span>
        <span><span className="inline-block w-3 h-3 rounded-sm bg-[rgba(204,102,51,0.5)] mr-1 align-middle"></span> Negative</span>
        <span>Tap cell to edit</span>
      </div>

      {editingCell && (
        <div
          className="fixed inset-0 bg-black/70 flex items-center justify-center z-[100]"
          onClick={() => setEditingCell(null)}
          data-testid="modal-cell-editor"
        >
          <div
            className="bg-[#2a2520] border border-[#e8a030]/40 rounded-sm p-6 w-[320px] max-w-[90vw] panel-groove"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-5">
              <div>
                <div className="text-xs font-mono text-[#e8a030] uppercase tracking-widest">{getSourceLabel(editingCell.source)}</div>
                <div className="text-[10px] font-mono text-[#9a8e7e] mt-0.5">{getTargetLabel(editingCell.target)}</div>
              </div>
              <button
                onClick={() => setEditingCell(null)}
                className="text-[#9a8e7e] hover:text-[#e8dcc8] p-1"
                data-testid="button-close-cell-editor"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mb-6">
              <div className="flex justify-between items-center mb-2">
                <span className="text-[10px] font-mono text-[#9a8e7e] uppercase">Amount</span>
                <span
                  className="text-sm font-mono font-bold"
                  style={{ color: editingAmount > 0 ? '#e8a030' : editingAmount < 0 ? '#cc6633' : '#9a8e7e' }}
                >
                  {editingAmount > 0 ? '+' : ''}{editingAmount.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={-1}
                max={1}
                step={0.01}
                value={editingAmount}
                onChange={(e) => handleAmountChange(editingCell.source, editingCell.target, parseFloat(e.target.value))}
                className="w-full h-3 appearance-none bg-[#1a1714] rounded-sm cursor-pointer touch-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-7 [&::-webkit-slider-thumb]:h-7 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#e8a030] [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[#cc8833] [&::-moz-range-thumb]:w-7 [&::-moz-range-thumb]:h-7 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-[#e8a030] [&::-moz-range-thumb]:border-0"
                data-testid="slider-cell-amount"
              />
              <div className="flex justify-between text-[9px] font-mono text-[#9a8e7e]/50 mt-1">
                <span>-100%</span>
                <span>0</span>
                <span>+100%</span>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => handleClearCell(editingCell.source, editingCell.target)}
                className="flex-1 py-2.5 rounded-sm border border-[#cc3333]/30 text-[#cc3333] hover:bg-[#cc3333]/10 text-xs font-mono uppercase tracking-wider transition-colors"
                data-testid="button-clear-routing"
              >
                Clear
              </button>
              <button
                onClick={() => setEditingCell(null)}
                className="flex-1 py-2.5 rounded-sm bg-[#e8a030]/20 border border-[#e8a030]/40 text-[#e8a030] hover:bg-[#e8a030]/30 text-xs font-mono uppercase tracking-wider transition-colors"
                data-testid="button-done-routing"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
