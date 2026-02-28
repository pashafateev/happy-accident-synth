import React, { useState, useRef, useCallback } from 'react';

interface KnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (val: number) => void;
  format?: (val: number) => string;
}

export const Knob: React.FC<KnobProps> = ({ label, value, min, max, onChange, format }) => {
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

  return (
    <div className="flex flex-col items-center gap-1.5 group select-none">
      <div 
        ref={knobRef}
        className={`w-14 h-14 rounded-full bg-[#1e2128] border-2 relative shadow-[inset_0_2px_10px_rgba(0,0,0,0.5)] flex items-center justify-center transition-colors touch-none ${isDragging ? 'border-primary/70' : 'border-[#272a30] group-hover:border-primary/50'}`}
        style={{ cursor: 'ns-resize' }}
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
          <div className={`w-1 h-3 mx-auto mt-1 rounded-full ${isDragging ? 'bg-primary shadow-[0_0_12px_var(--color-primary)]' : 'bg-primary shadow-[0_0_8px_var(--color-primary)]'}`}></div>
        </div>
        <div className="w-8 h-8 rounded-full bg-[#15181e] shadow-[0_2px_5px_rgba(0,0,0,0.5)] pointer-events-none"></div>
      </div>
      <div className="text-center font-mono text-xs">
        <div className="text-muted-foreground font-semibold uppercase tracking-wider text-[10px]">{label}</div>
        <div className="text-primary mt-0.5 text-[10px]">{formattedVal}</div>
      </div>
    </div>
  );
};