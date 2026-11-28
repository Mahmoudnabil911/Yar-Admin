import React from 'react';

export function LoadingState({ label = 'جاري التحميل...', compact = false }) {
  return (
    <div className={`yar-loading${compact ? ' yar-loading--compact' : ''}`} role="status" aria-live="polite">
      <div className="yar-spinner" aria-hidden="true" />
      {label ? <span>{label}</span> : null}
    </div>
  );
}

export default LoadingState;

