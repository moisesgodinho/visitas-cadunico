import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { normalizarBairro } from '../utils/regioes';
import { digitado } from '../utils/texto';
import { Icone } from './Icone';

export interface Sugestao {
  value: string;
  /** Identifica a sugestão quando há mais de uma com o mesmo valor (ex.: ruas de mesmo nome em bairros diferentes). */
  id?: string;
  /** Texto mostrado (e também pesquisado) no lugar do valor, com o detalhe na linha de baixo. */
  rotulo?: string;
  /** Texto secundário mostrado à direita da sugestão (ex.: a região do bairro). */
  detalhe?: string;
}

interface Props {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  sugestoes: Sugestao[];
  placeholder?: string;
  /** Digitação em maiúsculas e sem acentos (padrão do Cadastro Único). */
  maiusculo?: boolean;
  /** Máximo de sugestões mostradas de uma vez. */
  limite?: number;
  /** Chamado ao escolher uma sugestão, no lugar de `onChange` (para preencher também outros campos). */
  onEscolher?: (sugestao: Sugestao) => void;
}

/** Sugestões que contêm o texto digitado (sem diferenciar acentos), com as que começam por ele primeiro. */
function filtrar(sugestoes: Sugestao[], texto: string): Sugestao[] {
  const alvo = normalizarBairro(texto);
  if (!alvo) return sugestoes;
  const comecam: Sugestao[] = [];
  const contem: Sugestao[] = [];
  for (const s of sugestoes) {
    const nome = normalizarBairro(s.value);
    const rotulo = s.rotulo ? normalizarBairro(s.rotulo) : nome;
    if (nome.startsWith(alvo) || rotulo.startsWith(alvo)) comecam.push(s);
    else if (nome.includes(alvo) || rotulo.includes(alvo)) contem.push(s);
  }
  return [...comecam, ...contem];
}

/**
 * Campo de texto com lista de sugestões no padrão visual gov.br (mesmo visual do Select).
 * Aceita qualquer texto: as sugestões só ajudam a escolher uma grafia já cadastrada.
 */
export function Autocompletar({
  id,
  value,
  onChange,
  sugestoes,
  placeholder,
  maiusculo = false,
  limite = Infinity,
  onEscolher,
}: Props) {
  const uid = useId();
  const idLista = `${uid}-lista`;
  const raiz = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(-1);
  const [paraCima, setParaCima] = useState(false);

  const filtradas = useMemo(
    () => (aberto ? filtrar(sugestoes, value).slice(0, limite) : []),
    [aberto, sugestoes, value, limite],
  );
  const visivel = filtradas.length > 0;

  function abrir() {
    setAtivo(-1);
    setAberto(true);
  }

  function escolher(i: number) {
    const s = filtradas[i];
    if (s) (onEscolher ?? ((x: Sugestao) => onChange(x.value)))(s);
    setAberto(false);
  }

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAberto(false);
    };
    document.addEventListener('pointerdown', fora);
    return () => document.removeEventListener('pointerdown', fora);
  }, [aberto]);

  useLayoutEffect(() => {
    if (!visivel || !raiz.current || !lista.current) return;
    const r = raiz.current.getBoundingClientRect();
    const altura = lista.current.offsetHeight;
    setParaCima(r.bottom + altura + 8 > window.innerHeight && r.top - altura - 8 > 0);
  }, [visivel]);

  useEffect(() => {
    if (!visivel || ativo < 0) return;
    lista.current?.children[ativo]?.scrollIntoView({ block: 'nearest' });
  }, [visivel, ativo]);

  function teclar(e: KeyboardEvent<HTMLInputElement>) {
    const ultimo = filtradas.length - 1;
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        e.preventDefault();
        if (!visivel) return abrir();
        const passo = e.key === 'ArrowDown' ? 1 : -1;
        setAtivo((a) => (a < 0 ? (passo > 0 ? 0 : ultimo) : Math.min(ultimo, Math.max(0, a + passo))));
        return;
      }
      case 'Enter':
        // Com uma sugestão destacada, escolhe-a em vez de enviar o formulário.
        if (visivel && ativo >= 0) {
          e.preventDefault();
          escolher(ativo);
        }
        return;
      case 'Escape':
        if (!visivel) return;
        e.preventDefault();
        e.stopPropagation();
        setAberto(false);
        return;
      case 'Tab':
        setAberto(false);
        return;
    }
  }

  return (
    <div ref={raiz} className={`select autocompletar${visivel ? ' aberto' : ''}${paraCima ? ' para-cima' : ''}`}>
      <input
        ref={campo}
        id={id}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={visivel}
        aria-controls={idLista}
        aria-activedescendant={visivel && ativo >= 0 ? `${uid}-${ativo}` : undefined}
        onChange={(e) => {
          onChange(maiusculo ? digitado(e) : e.target.value);
          abrir();
        }}
        onClick={() => !aberto && abrir()}
        onKeyDown={teclar}
      />
      <button
        type="button"
        className="autocompletar-seta"
        tabIndex={-1}
        aria-label={visivel ? 'Fechar sugestões' : 'Mostrar sugestões'}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          if (visivel) setAberto(false);
          else abrir();
          campo.current?.focus();
        }}
      >
        <Icone nome="baixo" tamanho={18} className="select-seta" />
      </button>
      {visivel && (
        <ul ref={lista} id={idLista} role="listbox" className="select-lista">
          {filtradas.map((s, i) => (
            <li
              key={s.id ?? s.value}
              id={`${uid}-${i}`}
              role="option"
              aria-selected={i === ativo}
              className={`select-opcao${s.rotulo ? ' duas-linhas' : ''}${i === ativo ? ' ativa' : ''}`}
              onMouseEnter={() => setAtivo(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.preventDefault();
                escolher(i);
              }}
            >
              <span className="select-opcao-texto">{s.rotulo ?? s.value}</span>
              {s.detalhe && <small className="select-opcao-detalhe">{s.detalhe}</small>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
