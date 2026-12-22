import React, { useEffect, useId } from 'react';
import { ArrowLeft } from 'lucide-react';
import HomeBackdrop from './HomeBackdrop';
import { loadBoard3D, supportsWebGL } from './BoardViewSwitch';

/** The candlelit game table every pre-game screen sits on. */
export const TableScreen = ({ children, className = '' }) => {
  // The game's 3D table downloads while players choose their settings
  useEffect(() => {
    if (supportsWebGL()) loadBoard3D().catch(() => {}); // a failed download is tried again when the game starts
  }, []);
  return (
    <div className={`cc-table flex items-center justify-center px-4 py-10 ${className}`} role="main">
      <HomeBackdrop />
      {children}
    </div>
  );
};

/** A framed leather panel with a back control and a gold title. */
export const SetupPanel = ({ title, onBack, children, width = 'max-w-md' }) => (
  <section className={`cc-panel cc-enter ${width}`} aria-labelledby="cc-panel-title">
    {onBack && (
      <button type="button" onClick={onBack} className="cc-back">
        <ArrowLeft size={16} strokeWidth={2.5} aria-hidden="true" />
        Back
      </button>
    )}
    <h1 id="cc-panel-title" className="cc-panel__title">{title}</h1>
    <div className="cc-rule" aria-hidden="true"><span className="cc-rule__gem" /></div>
    {children}
  </section>
);

/** A labelled group of single-choice options. */
export const ChoiceGroup = ({ label, hint, options, value, onChange, columns }) => {
  const id = useId();
  return (
  <div className="cc-field">
    <div className="cc-label" id={id}>
      {label}
      {hint && <span className="cc-hint">{hint}</span>}
    </div>
    <div
      className="cc-choices"
      role="radiogroup"
      aria-labelledby={id}
      style={{ gridTemplateColumns: `repeat(${columns || options.length}, minmax(0, 1fr))` }}
    >
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={value === opt.value}
          onClick={() => onChange(opt.value)}
          className="cc-choice"
        >
          {opt.label}
        </button>
      ))}
    </div>
  </div>
  );
};
