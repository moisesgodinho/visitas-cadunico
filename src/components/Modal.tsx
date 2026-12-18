import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';

interface Props {
  titulo: string;
  subtitulo?: ReactNode;
  onFechar: () => void;
  children: ReactNode;
  rodape?: ReactNode;
  largura?: 'pequena' | 'media' | 'grande';
}

export function Modal({ titulo, subtitulo, onFechar, children, rodape, largura = 'media' }: Props) {
  const idTitulo = useId();
  const caixa = useRef<HTMLDivElement>(null);

  // Elemento focado antes de o modal abrir (lido na primeira renderização, antes do autoFocus dos campos).
  const [anterior] = useState(() => document.activeElement as HTMLElement | null);

  useEffect(() => {
    // Respeita o autoFocus de um campo do formulário; senão, foca a caixa do modal.
    if (!caixa.current?.contains(document.activeElement)) caixa.current?.focus();
    return () => anterior?.focus();
  }, [anterior]);

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFechar();
    };
    document.addEventListener('keydown', aoTeclar);
    document.body.classList.add('sem-rolagem');
    return () => {
      document.removeEventListener('keydown', aoTeclar);
      document.body.classList.remove('sem-rolagem');
    };
  }, [onFechar]);

  return (
    <div className="modal-fundo">
      <div
        className={`modal modal-${largura}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        tabIndex={-1}
        ref={caixa}
      >
        <header className="modal-cabecalho">
          <div>
            <h2 id={idTitulo}>{titulo}</h2>
            {subtitulo && <div className="modal-subtitulo">{subtitulo}</div>}
          </div>
          <button type="button" className="btn-icone" onClick={onFechar} aria-label="Fechar">
            ×
          </button>
        </header>
        <div className="modal-corpo">{children}</div>
        {rodape && <footer className="modal-rodape">{rodape}</footer>}
      </div>
    </div>
  );
}
