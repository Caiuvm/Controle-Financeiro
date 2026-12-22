import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

/** Verdadeiro quando outra tela pediu para abrir o cadastro (?nova=1). O parâmetro é removido em seguida. */
export function useAbrirNovo() {
  const [params, setParams] = useSearchParams();
  const [abrir] = useState(() => params.has('nova'));
  useEffect(() => { if (params.has('nova')) setParams({}, { replace: true }); }, [params, setParams]);
  return abrir;
}
