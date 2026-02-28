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
  const innerSize = Math.round(knobSize * 0.57);
  const indicatorH = Math.max(8, Math.round(knobSize * 0.2));
  const accentColor = color || 'var(--color-primary)';

  return (
    <div className="flex flex-col items-center gap-1.5 group select-none">
      <div 
        ref={knobRef}
        className="rounded-full bg-[#1e2128] border-2 relative shadow-[inset_0_2px_10px_rgba(0,0,0,0.5)] flex items-center justify-center transition-colors touch-none"
        style={{
          width: knobSize,
          height: knobSize,
          cursor: 'ns-resize',
          borderColor: isDragging ? `${accentColor}` : '#272a30',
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
            className="mx-auto mt-1 rounded-full"
            style={{
              width: 4,
              height: indicatorH,
              backgroundColor: accentColor,
              boxShadow: `0 0 ${isDragging ? 12 : 8}px ${accentColor}`,
            }}
          />
        </div>
        <div
          className="rounded-full bg-[#15181e] shadow-[0_2px_5px_rgba(0,0,0,0.5)] pointer-events-none"
          style={{ width: innerSize, height: innerSize }}
        />
      </div>
      <div className="text-center font-mono text-xs">
        <div className="text-muted-foreground font-semibold uppercase tracking-wider text-[10px]">{label}</div>
        <div className="mt-0.5 text-[10px]" style={{ color: accentColor }}>{formattedVal}</div>
      </div>
    </div>
  );
};