import React, { createContext, useContext, useState, useCallback, useRef, useMemo } from 'react';
import { Icon } from './Icon';
import { usePrefs } from '../../i18n/prefs';
import { localized } from '../../i18n/translator';

const ToastContext = createContext({
  showToast: () => {}
});

export function ToastProvider({ children }) {
  const { lang } = usePrefs();
  const [toast, setToast] = useState({ open: false, message: '', icon: 'check' });
  const timerRef = useRef(null);

  // `message` may be a plain string or an { ar, en } pair; it is resolved
  // against the language current at display time, so switching language
  // while a toast is open re-renders it in the new language.
  const showToast = useCallback((message, icon = 'check') => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setToast({ open: true, message, icon });
    timerRef.current = setTimeout(() => {
      setToast(t => ({ ...t, open: false }));
    }, 3000);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast.open && (
        <div className="toast" id="toast" role="status">
          <i data-icon={toast.icon}>
            <Icon name={toast.icon} />
          </i>
          <span>{localized(toast.message, lang)}</span>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const { showToast } = useContext(ToastContext);
  return useMemo(() => {
    const fn = (...args) => showToast(...args);
    fn.showToast = showToast;
    return fn;
  }, [showToast]);
}

export default ToastProvider;
