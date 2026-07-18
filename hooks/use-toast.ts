import { useCallback, useEffect, useRef, useState } from 'react';

export type ToastAction = { label: string; onPress: () => void };

export function useToast(defaultDurationMs = 2200) {
  const [message, setMessage] = useState<string | null>(null);
  const [action, setAction] = useState<ToastAction | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (text: string, options?: { action?: ToastAction; durationMs?: number }) => {
      if (timer.current) clearTimeout(timer.current);
      setMessage(text);
      setAction(options?.action ?? null);
      timer.current = setTimeout(() => {
        setMessage(null);
        setAction(null);
      }, options?.durationMs ?? defaultDurationMs);
    },
    [defaultDurationMs]
  );

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return { message, action, showToast };
}
