import { useCallback, useState } from 'react';

/** Estado de formulário controlado simples. */
export function useForm(initial) {
  const [values, setValues] = useState(initial);
  const onChange = useCallback((e) => {
    const { name, value, type, checked } = e.target;
    setValues((v) => ({ ...v, [name]: type === 'checkbox' ? checked : value }));
  }, []);
  const set = useCallback((name, value) => setValues((v) => ({ ...v, [name]: value })), []);
  return { values, setValues, onChange, set, reset: () => setValues(initial) };
}
