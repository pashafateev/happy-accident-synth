import React, { useState, useRef, useCallback } from 'react';

interface KnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (val: number) => void;
  format?: (val: number) => string;
  size?: number;
  color?: string;
  'data-testid'?: string;
}

export const Knob: React.FC<KnobProps> = ({ label, value, min, max, onChange, format, size, color }) => {
  const [isDragging, setIsDragging] = useState(false);
  const knobRef = useRef<HTMLDivElement>(null);
  const startY = useRef(0);
  const startVal = useRef(0);
  const accumulatedDelta = useRef(0);
  
  const percentage = (value - min) / (max - min);
  const angle = percentage * 270 - 135;
  const range = max - min;

  const computeNewValue = useCallback((clientY: number) => {
    const deltaY = startY.current - clientY;
    accumulatedDelta.current = deltaY;
    const sensitivity = range * 0.004;
    let newVal = startVal.current + deltaY * sensitivity;
    return Math.max(min, Math.min(max, newVal));
  }, [min, max, range]);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
    startY.current = e.clientY;
    startVal.current = value;
    accumulatedDelta.current = 0;
    
    if (knobRef.current) {
      knobRef.current.setPointerCapture(e.pointerId);
    }
  }, [value]);
  
  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!isDragging) return;
    e.preventDefault();
    onChange(computeNewValue(e.clientY));
  }, [isDragging, onChange, computeNewValue]);
  
  const handlePointerUp = useCallback((e: React.PointerEvent) => {
    if (!isDragging) return;
    setIsDragging(false);
    if (knobRef.current) {
      knobRef.current.releasePointerCapture(e.pointerId);
    }
  }, [isDragging]);

  const handleDoubleClick = useCallback(() => {
    const defaultVal = (min + max) / 2;
    onChange(defaultVal);
  }, [min, max, onChange]);

  const formattedVal = format ? format(value) : value.toFixed(2);

  const knobSize = size || 56;
  const innerSize = Math.round(knobSize * 0.5);
  const indicatorH = Math.max(8, Math.round(knobSize * 0.22));
  const accentColor = color || '#e8a030';

  const tickCount = 11;
  const ticks = Array.from({ length: tickCount }, (_, i) => {
    const tickAngle = (i / (tickCount - 1)) * 270 - 135;
    const isActive = (i / (tickCount - 1)) <= percentage;
    return { angle: tickAngle, active: isActive };
  });

  return (
    <div className="flex flex-col items-center gap-1 group select-none">
      <div className="relative" style={{ width: knobSize + 16, height: knobSize + 16 }}>
        {ticks.map((tick, i) => (
          <div
            key={i}
            className="absolute left-1/2 top-1/2 pointer-events-none"
            style={{
              width: 2,
              height: 4,
              marginLeft: -1,
              marginTop: -(knobSize / 2 + 6),
              transformOrigin: `1px ${knobSize / 2 + 6}px`,
              transform: `rotate(${tick.angle}deg)`,
              backgroundColor: tick.active ? accentColor : '#4a3f35',
              borderRadius: 1,
              opacity: tick.active ? 0.8 : 0.4,
            }}
          />
        ))}
        <div
          ref={knobRef}
          className="absolute left-1/2 top-1/2 rounded-full border-2 flex items-center justify-center transition-colors touch-none"
          style={{
            width: knobSize,
            height: knobSize,
            marginLeft: -knobSize / 2,
            marginTop: -knobSize / 2,
            cursor: 'ns-resize',
            borderColor: isDragging ? accentColor : '#5a4e40',
            background: `radial-gradient(ellipse at 40% 35%, #4a3f35 0%, #2a2520 60%, #201c18 100%)`,
            boxShadow: isDragging
              ? `0 2px 8px rgba(0,0,0,0.6), 0 0 12px ${accentColor}40`
              : '0 2px 8px rgba(0,0,0,0.5), inset 0 1px 2px rgba(255,255,255,0.05)',
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onDoubleClick={handleDoubleClick}
        >
          <div 
            className="w-full h-full absolute rounded-full pointer-events-none"
            style={{ transform: `rotate(${angle}deg)` }}
          >
            <div
              className="mx-auto mt-1 rounded-sm"
              style={{
                width: 3,
                height: indicatorH,
                backgroundColor: accentColor,
                boxShadow: `0 0 ${isDragging ? 8 : 4}px ${accentColor}`,
              }}
            />
          </div>
          <div
            className="rounded-full pointer-events-none"
            style={{
              width: innerSize,
              height: innerSize,
              background: 'radial-gradient(ellipse at 45% 40%, #3a332c 0%, #1a1714 100%)',
              boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.6)',
            }}
          />
        </div>
      </div>
      <div className="text-center font-mono text-xs -mt-1">
        <div className="text-[#9a8e7e] font-semibold uppercase tracking-wider text-[10px]">{label}</div>
        <div className="mt-0.5 text-[10px]" style={{ color: accentColor }}>{formattedVal}</div>
      </div>
    </div>
  );
};
