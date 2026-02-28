import React, { useState, useCallback, useEffect } from 'react';
import { useSynthStore, MOD_TARGETS, MOD_SOURCES, type ModSource, type LFOShape, type EnvShape } from '../store/synthStore';
import { Dices } from 'lucide-react';
import { audioEngine } from '../engine/AudioEngine';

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
    return `rgba(0, 240, 255, ${0.15 + intensity * 0.85})`;
  }
  return `rgba(255, 107, 53, ${0.15 + intensity * 0.85})`;
}

function amountToGlow(amount: number): string {
  if (Math.abs(amount) < 0.01) return 'none';
  const intensity = Math.abs(amount);
  if (amount > 0) {
    return `0 0 ${4 + intensity * 8}px rgba(0, 240, 255, ${intensity * 0.6})`;
  }
  return `0 0 ${4 + intensity * 8}px rgba(255, 107, 53, ${intensity * 0.6})`;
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

  return (
    <div className="flex flex-col gap-4 h-full">
      <div className="flex justify-between items-center">
        <h2 className="text-sm font-bold uppercase tracking-widest text-primary drop-shadow-[0_0_10px_rgba(0,240,255,0.5)]" data-testid="text-mod-matrix-title">
          Mod Matrix
        </h2>
        <button
          onClick={randomizeModMatrix}
          className="flex items-center gap-1.5 bg-card border border-border px-3 py-2 rounded text-xs hover:border-primary/50 transition-colors text-muted-foreground hover:text-foreground"
          data-testid="button-randomize-mod-matrix"
        >
          <Dices size={14} />
          RANDOMIZE
        </button>
      </div>

      <div className="flex gap-3 flex-wrap">
        <div className="bg-card border border-border rounded-lg p-3 flex-1 min-w-[200px]">
          <div className="flex justify-between items-center mb-2">
            <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">LFO 1</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex flex-col gap-1 flex-1">
              <span className="text-[9px] font-mono text-muted-foreground">RATE</span>
              <input
                type="range"
                min={0.1}
                max={20}
                step={0.1}
                value={patch.lfo1.rate}
                onChange={(e) => setParam('lfo1', 'rate' as any, parseFloat(e.target.value))}
                className="w-full h-2 appearance-none bg-[#1e2128] rounded-full cursor-pointer touch-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-primary [&::-webkit-slider-thumb]:shadow-[0_0_8px_rgba(0,240,255,0.5)] [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-primary [&::-moz-range-thumb]:border-0"
                data-testid="slider-lfo1-rate"
              />
              <span className="text-[9px] font-mono text-primary text-center">{patch.lfo1.rate.toFixed(1)} Hz</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[9px] font-mono text-muted-foreground">SHAPE</span>
              <div className="flex gap-1">
                {lfoShapes.map(s => (
                  <button
                    key={s.id}
                    onClick={() => setParam('lfo1', 'shape' as any, s.id)}
                    className={`px-2 py-1.5 text-[9px] font-mono rounded border transition-all ${
                      patch.lfo1.shape === s.id
                        ? 'bg-primary/20 border-primary text-primary shadow-[0_0_8px_rgba(0,240,255,0.3)]'
                        : 'bg-background border-border text-muted-foreground hover:border-primary/30'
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

        <div className="bg-card border border-[#b44dff]/30 rounded-lg p-3 min-w-[160px]">
          <div className="flex justify-between items-center mb-2">
            <span className="text-[10px] font-mono text-[#b44dff] uppercase tracking-wider">ENV 1 CURVE</span>
          </div>
          <div className="flex gap-1">
            {envShapes.map(s => (
              <button
                key={s.id}
                onClick={() => setParam('modEnv', 'shape' as any, s.id)}
                className={`px-3 py-1.5 text-[9px] font-mono rounded border transition-all ${
                  (patch.modEnv?.shape || 'exponential') === s.id
                    ? 'bg-[#b44dff]/20 border-[#b44dff] text-[#b44dff] shadow-[0_0_8px_rgba(180,77,255,0.3)]'
                    : 'bg-background border-border text-muted-foreground hover:border-[#b44dff]/30'
                }`}
                data-testid={`button-env-shape-${s.id}`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <span className="text-[8px] font-mono text-muted-foreground/50 mt-1.5 block">Affects mod envelope response</span>
        </div>
      </div>

      <div className="bg-card border border-border rounded-lg p-3 overflow-x-auto flex-1">
        <table className="w-full border-collapse min-w-[600px]">
          <thead>
            <tr>
              <th className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider p-1.5 text-left w-16"></th>
              {groups.map(group => (
                <th
                  key={group}
                  colSpan={MOD_TARGETS.filter(t => t.group === group).length}
                  className="text-[10px] font-mono text-primary uppercase tracking-wider p-1.5 text-center border-b border-border/50"
                >
                  {group}
                </th>
              ))}
            </tr>
            <tr>
              <th className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider p-1.5 text-left border-b border-border/30"></th>
              {MOD_TARGETS.map(t => (
                <th key={t.id} className="text-[9px] font-mono text-muted-foreground/60 uppercase p-1.5 text-center border-b border-border/30 min-w-[48px]">
                  {t.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {MOD_SOURCES.map(source => (
              <tr key={source.id}>
                <td className="text-[10px] font-mono text-primary uppercase tracking-wider p-1.5 pr-3 whitespace-nowrap border-r border-border/30">
                  {source.label}
                </td>
                {MOD_TARGETS.map(target => {
                  const amount = getRoutingAmount(patch.modMatrix, source.id, target.id);
                  const isEditing = editingCell?.source === source.id && editingCell?.target === target.id;
                  const isActive = Math.abs(amount) > 0.01;
                  const hasModActivity = modActivity[target.id] !== undefined && isActive;

                  return (
                    <td key={target.id} className="p-1 text-center">
                      {isEditing ? (
                        <div className="flex flex-col items-center gap-1 p-2 bg-background rounded border border-primary/50 min-w-[80px]">
                          <input
                            type="range"
                            min={-1}
                            max={1}
                            step={0.05}
                            value={amount}
                            onChange={(e) => handleAmountChange(source.id, target.id, parseFloat(e.target.value))}
                            className="w-full h-2 appearance-none bg-[#1e2128] rounded-full cursor-pointer touch-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-primary [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-primary [&::-moz-range-thumb]:border-0"
                            autoFocus
                          />
                          <div className="flex gap-2 items-center">
                            <span className="text-[9px] font-mono text-primary">{amount > 0 ? '+' : ''}{amount.toFixed(2)}</span>
                            <button onClick={() => handleClearCell(source.id, target.id)} className="text-[9px] font-mono text-red-400 hover:text-red-300 px-1">CLR</button>
                            <button onClick={() => setEditingCell(null)} className="text-[9px] font-mono text-muted-foreground hover:text-foreground px-1">OK</button>
                          </div>
                        </div>
                      ) : (
                        <button
                          onClick={() => handleCellClick(source.id, target.id)}
                          className={`w-full aspect-square min-w-[44px] min-h-[44px] rounded border transition-all duration-150 flex items-center justify-center ${
                            isActive
                              ? 'border-primary/40'
                              : 'border-border/30 hover:border-primary/20'
                          }`}
                          style={{
                            backgroundColor: amountToColor(amount),
                            boxShadow: hasModActivity ? amountToGlow(amount) : 'none',
                          }}
                          data-testid={`mod-cell-${source.id}-${target.id.replace('.', '-')}`}
                        >
                          {isActive && (
                            <span className="text-[9px] font-mono font-bold" style={{ color: amount > 0 ? '#00f0ff' : '#ff6b35' }}>
                              {amount > 0 ? '+' : ''}{(amount * 100).toFixed(0)}
                            </span>
                          )}
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex gap-4 text-[9px] font-mono text-muted-foreground/50 justify-center">
        <span><span className="inline-block w-3 h-3 rounded-sm bg-[rgba(0,240,255,0.5)] mr-1 align-middle"></span> Positive</span>
        <span><span className="inline-block w-3 h-3 rounded-sm bg-[rgba(255,107,53,0.5)] mr-1 align-middle"></span> Negative</span>
        <span>Tap cell to edit amount</span>
      </div>
    </div>
  );
};
