import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent } from 'react';
import { Icone } from './Icone';

export interface OpcaoSelect {
  value: string;
  label: string;
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  opcoes: OpcaoSelect[];
  /** Texto exibido quando nenhuma opção está selecionada (value vazio). */
  placeholder?: string;
  disabled?: boolean;
  compacto?: boolean;
  'aria-label'?: string;
}

/**
 * Lista suspensa no padrão visual gov.br: campo com seta, lista com divisórias entre as opções
 * e a opção escolhida em destaque. Acessível por teclado (padrão combobox + listbox).
 */
export function Select({ value, onChange, opcoes, placeholder = 'Selecione...', disabled, compacto, ...aria }: Props) {
  const id = useId();
  const raiz = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(-1);
  const [paraCima, setParaCima] = useState(false);
  const busca = useRef({ texto: '', ate: 0 });

  const indiceAtual = opcoes.findIndex((o) => o.value === value);
  const selecionada = indiceAtual >= 0 ? opcoes[indiceAtual] : null;

  function abrir() {
    if (disabled || opcoes.length === 0) return;
    setAtivo(indiceAtual >= 0 ? indiceAtual : 0);
    setAberto(true);
  }

  function escolher(i: number) {
    const o = opcoes[i];
    if (o && o.value !== value) onChange(o.value);
    setAberto(false);
  }

  // Fecha ao clicar fora.
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAberto(false);
    };
    document.addEventListener('pointerdown', fora);
    return () => document.removeEventListener('pointerdown', fora);
  }, [aberto]);

  // Abre para cima quando não há espaço abaixo do campo.
  useLayoutEffect(() => {
    if (!aberto || !raiz.current || !lista.current) return;
    const campo = raiz.current.getBoundingClientRect();
    const altura = lista.current.offsetHeight;
    setParaCima(campo.bottom + altura + 8 > window.innerHeight && campo.top - altura - 8 > 0);
  }, [aberto]);

  // Mantém a opção ativa visível ao navegar pelo teclado.
  useEffect(() => {
    if (!aberto || ativo < 0) return;
    lista.current?.children[ativo]?.scrollIntoView({ block: 'nearest' });
  }, [aberto, ativo]);

  function digitar(tecla: string) {
    const agora = Date.now();
    const b = busca.current;
    b.texto = (agora < b.ate ? b.texto : '') + tecla.toLowerCase();
    b.ate = agora + 700;
    const inicio = aberto ? ativo : indiceAtual;
    const ordem = [...opcoes.slice(inicio + 1), ...opcoes.slice(0, inicio + 1)];
    const achada = ordem.find((o) => o.label.toLowerCase().startsWith(b.texto));
    if (!achada) return;
    const i = opcoes.indexOf(achada);
    if (aberto) setAtivo(i);
    else onChange(achada.value);
  }

  function teclar(e: KeyboardEvent<HTMLButtonElement>) {
    const ultimo = opcoes.length - 1;
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        e.preventDefault();
        if (!aberto) return abrir();
        const passo = e.key === 'ArrowDown' ? 1 : -1;
        setAtivo((a) => Math.min(ultimo, Math.max(0, a + passo)));
        return;
      }
      case 'Home':
      case 'End':
        if (!aberto) return;
        e.preventDefault();
        setAtivo(e.key === 'Home' ? 0 : ultimo);
        return;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (aberto) escolher(ativo);
        else abrir();
        return;
      case 'Escape':
        if (!aberto) return;
        // Fecha só a lista, sem fechar o modal em volta.
        e.preventDefault();
        e.stopPropagation();
        setAberto(false);
        return;
      case 'Tab':
        if (aberto) escolher(ativo);
        return;
      default:
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) digitar(e.key);
    }
  }

  function clicarOpcao(e: MouseEvent, i: number) {
    // Evita que o <label> em volta repasse o clique ao botão e reabra a lista.
    e.preventDefault();
    escolher(i);
    raiz.current?.querySelector('button')?.focus();
  }

  return (
    <div
      ref={raiz}
      className={`select${aberto ? ' aberto' : ''}${compacto ? ' select-compacto' : ''}${paraCima ? ' para-cima' : ''}`}
    >
      <button
        type="button"
        className="select-gatilho"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={aberto}
        aria-controls={`${id}-lista`}
        aria-activedescendant={aberto && ativo >= 0 ? `${id}-${ativo}` : undefined}
        aria-label={aria['aria-label']}
        disabled={disabled}
        onClick={() => (aberto ? setAberto(false) : abrir())}
        onKeyDown={teclar}
      >
        <span className={`select-valor${selecionada ? '' : ' select-placeholder'}`}>
          {selecionada?.label ?? placeholder}
        </span>
        <Icone nome="baixo" tamanho={18} className="select-seta" />
      </button>
      {aberto && (
        <ul ref={lista} id={`${id}-lista`} role="listbox" className="select-lista" tabIndex={-1}>
          {opcoes.map((o, i) => (
            <li
              key={o.value}
              id={`${id}-${i}`}
              role="option"
              aria-selected={o.value === value}
              className={`select-opcao${i === ativo ? ' ativa' : ''}${o.value === value ? ' selecionada' : ''}`}
              onMouseEnter={() => setAtivo(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => clicarOpcao(e, i)}
            >
              {o.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
