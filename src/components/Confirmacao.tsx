import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Modal } from './Modal';

interface Props {
  titulo: string;
  children: ReactNode;
  textoConfirmar: string;
  /** Texto do botão enquanto a ação está em andamento. */
  textoAguarde?: string;
  /** Ação destrutiva (excluir): o botão de confirmar fica vermelho. */
  perigo?: boolean;
  /** Pode devolver uma Promise: os botões ficam desativados até ela terminar. */
  onConfirmar: () => unknown;
  onCancelar: () => void;
}

/** Pergunta de confirmação dentro da página, no lugar do window.confirm do navegador. */
export function Confirmacao({
  titulo,
  children,
  textoConfirmar,
  textoAguarde = 'Aguarde...',
  perigo = false,
  onConfirmar,
  onCancelar,
}: Props) {
  const [ocupado, setOcupado] = useState(false);
  const botaoCancelar = useRef<HTMLButtonElement>(null);

  // Foco começa em Cancelar: Enter por engano não confirma uma ação irreversível.
  // (Efeito em vez de autoFocus: roda antes do efeito do Modal, que então mantém o foco aqui.)
  useEffect(() => {
    botaoCancelar.current?.focus();
  }, []);

  // Não fecha (Esc, × ou Cancelar) enquanto a ação está em andamento.
  const fechar = useCallback(() => {
    if (!ocupado) onCancelar();
  }, [ocupado, onCancelar]);

  async function confirmar() {
    if (ocupado) return;
    setOcupado(true);
    try {
      await onConfirmar();
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Modal
      titulo={titulo}
      largura="pequena"
      onFechar={fechar}
      rodape={
        <>
          <button type="button" className="btn" onClick={fechar} disabled={ocupado} ref={botaoCancelar}>
            Cancelar
          </button>
          <button
            type="button"
            className={`btn ${perigo ? 'btn-perigo-cheio' : 'btn-primario'}`}
            onClick={() => void confirmar()}
            disabled={ocupado}
          >
            {ocupado ? textoAguarde : textoConfirmar}
          </button>
        </>
      }
    >
      <div className="confirmacao-corpo">{children}</div>
    </Modal>
  );
}
