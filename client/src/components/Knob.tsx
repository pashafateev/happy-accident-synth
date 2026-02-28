import React, { useState, useRef } from 'react';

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
  const startY = useRef(0);
  const startVal = useRef(0);
  
  const percentage = (value - min) / (max - min);
  const angle = percentage * 270 - 135;

  const handlePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    setIsDragging(true);
    startY.current = e.clientY;
    startVal.current = value;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  
  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    const deltaY = startY.current - e.clientY;
    const range = max - min;
    const step = range * 0.005;
    let newVal = startVal.current + deltaY * step;
    newVal = Math.max(min, Math.min(max, newVal));
    onChange(newVal);
  };
  
  const handlePointerUp = (e: React.PointerEvent) => {
    setIsDragging(false);
    (e.target as HTMLElement).releasePointerCapture(e.pointerId);
  };

  const formattedVal = format ? format(value) : value.toFixed(2);

  return (
    <div className="flex flex-col items-center gap-2 group">
      <div 
        className="w-14 h-14 rounded-full bg-[#1e2128] border-2 border-[#272a30] relative cursor-ns-resize shadow-[inset_0_2px_10px_rgba(0,0,0,0.5)] flex items-center justify-center group-hover:border-primary/50 transition-colors"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        <div 
          className="w-full h-full absolute rounded-full"
          style={{ transform: `rotate(${angle}deg)` }}
        >
          <div className="w-1 h-3 bg-primary mx-auto mt-1 rounded-full shadow-[0_0_8px_var(--color-primary)]"></div>
        </div>
        <div className="w-8 h-8 rounded-full bg-[#15181e] shadow-[0_2px_5px_rgba(0,0,0,0.5)] pointer-events-none"></div>
      </div>
      <div className="text-center font-mono text-xs">
        <div className="text-muted-foreground font-semibold uppercase tracking-wider text-[10px]">{label}</div>
        <div className="text-primary mt-1 text-[10px]">{formattedVal}</div>
      </div>
    </div>
  );
};