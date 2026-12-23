import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FocusEvent, KeyboardEvent } from 'react';
import { adicionarDias, brParaISO, dateParaISO, hojeISO, isoParaBR, mascaraData, parseISOLocal } from '../utils/date';
import { Icone } from './Icone';

const MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];
const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const ANO_MINIMO = 1900;

interface Props {
  id: string;
  /** DD/MM/AAAA (pode estar incompleta enquanto a pessoa digita). */
  value: string;
  onChange: (valor: string) => void;
  /** Primeira e última datas que podem ser escolhidas no calendário (AAAA-MM-DD). */
  minimo?: string;
  maximo?: string;
}

const porExtenso = (iso: string) => {
  const d = parseISOLocal(iso);
  return `${d.getDate()} de ${MESES[d.getMonth()].toLowerCase()} de ${d.getFullYear()}`;
};

/** As 6 semanas mostradas no mês, de domingo a sábado, com os dias vizinhos que completam a primeira e a última. */
function diasDoMes(ano: number, mes: number): string[] {
  const primeiro = new Date(ano, mes, 1);
  return Array.from({ length: 42 }, (_, i) => dateParaISO(adicionarDias(primeiro, i - primeiro.getDay())));
}

/**
 * Campo de data com calendário no padrão visual gov.br. A data pode ser digitada (DD/MM/AAAA) ou escolhida: o
 * calendário abre ao clicar no campo ou no ícone, ou com a seta para baixo.
 */
export function CampoData({ id, value, onChange, minimo, maximo }: Props) {
  const raiz = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const [aberto, setAberto] = useState(false);
  /** Mês em exibição (mes: 0 a 11). */
  const [visao, setVisao] = useState({ ano: 2000, mes: 0 });
  const [anoDigitado, setAnoDigitado] = useState('2000');
  /** Dia que recebe o foco do teclado; `focar` só quando a navegação é pelas setas. */
  const [diaFoco, setDiaFoco] = useState('');
  const focar = useRef(false);
  const [posicao, setPosicao] = useState({ paraCima: false, aDireita: false });

  const hoje = hojeISO();
  const escolhida = brParaISO(value);
  const limitar = (iso: string) => (maximo && iso > maximo ? maximo : minimo && iso < minimo ? minimo : iso);
  const foraDoLimite = (iso: string) => limitar(iso) !== iso;

  function mostrarMes(ano: number, mes: number) {
    const d = new Date(ano, mes, 1);
    setVisao({ ano: d.getFullYear(), mes: d.getMonth() });
    setAnoDigitado(String(d.getFullYear()));
  }

  function irPara(iso: string) {
    const destino = limitar(iso);
    const d = parseISOLocal(destino);
    mostrarMes(d.getFullYear(), d.getMonth());
    setDiaFoco(destino);
  }

  function abrir() {
    irPara(escolhida ?? hoje);
    setAberto(true);
  }

  function fechar() {
    setAberto(false);
    campo.current?.focus();
  }

  function escolher(iso: string) {
    onChange(isoParaBR(iso));
    fechar();
  }

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAberto(false);
    };
    document.addEventListener('pointerdown', fora);
    return () => document.removeEventListener('pointerdown', fora);
  }, [aberto]);

  // Abre para cima ou alinhado à direita quando não cabe no espaço normal (a parte visível do formulário).
  useLayoutEffect(() => {
    if (!aberto || !raiz.current || !caixa.current) return;
    const r = raiz.current.getBoundingClientRect();
    const { offsetHeight: altura, offsetWidth: largura } = caixa.current;
    const limite = (raiz.current.closest('fieldset') ?? document.documentElement).getBoundingClientRect().right;
    const area = raiz.current.closest('.modal-corpo')?.getBoundingClientRect() ?? { top: 0, bottom: window.innerHeight };
    setPosicao({
      paraCima: r.bottom + altura + 8 > area.bottom && r.top - altura - 8 > area.top,
      aDireita: r.left + largura > limite && r.right - largura > 0,
    });
  }, [aberto]);

  // Sem espaço para nenhum dos lados (telas pequenas): rola o formulário até o calendário aparecer inteiro.
  useEffect(() => {
    if (aberto) caixa.current?.scrollIntoView({ block: 'nearest' });
  }, [aberto, posicao]);

  useEffect(() => {
    if (!aberto || !focar.current) return;
    focar.current = false;
    caixa.current?.querySelector<HTMLElement>(`[data-dia="${diaFoco}"]`)?.focus();
  }, [aberto, diaFoco]);

  function teclarCampo(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'ArrowDown') return;
    e.preventDefault();
    if (aberto) {
      caixa.current?.querySelector<HTMLElement>('.calendario-dia[tabindex="0"]')?.focus();
    } else {
      focar.current = true;
      abrir();
    }
  }

  function teclarDia(e: KeyboardEvent<HTMLButtonElement>, iso: string) {
    const d = parseISOLocal(iso);
    const passos: Record<string, () => Date> = {
      ArrowLeft: () => adicionarDias(d, -1),
      ArrowRight: () => adicionarDias(d, 1),
      ArrowUp: () => adicionarDias(d, -7),
      ArrowDown: () => adicionarDias(d, 7),
      // Dia 31 num mês mais curto: fica no último dia dele.
      PageUp: () => new Date(d.getFullYear(), d.getMonth() - 1, Math.min(d.getDate(), new Date(d.getFullYear(), d.getMonth(), 0).getDate())),
      PageDown: () =>
        new Date(d.getFullYear(), d.getMonth() + 1, Math.min(d.getDate(), new Date(d.getFullYear(), d.getMonth() + 2, 0).getDate())),
    };
    const passo = passos[e.key];
    if (!passo) return;
    e.preventDefault();
    focar.current = true;
    irPara(dateParaISO(passo()));
  }

  /** Esc fecha só o calendário (não o formulário); sair dele com Tab também fecha. */
  function teclarRaiz(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'Escape' || !aberto) return;
    e.preventDefault();
    e.stopPropagation();
    fechar();
  }

  function aoSair(e: FocusEvent<HTMLDivElement>) {
    if (e.relatedTarget && !raiz.current?.contains(e.relatedTarget)) setAberto(false);
  }

  const dias = aberto ? diasDoMes(visao.ano, visao.mes) : [];
  const mesDe = (iso: string) => Number(iso.slice(5, 7)) - 1;
  const primeiroMes =
    (visao.ano <= ANO_MINIMO && visao.mes === 0) || (!!minimo && dateParaISO(new Date(visao.ano, visao.mes, 0)) < minimo);
  const ultimoMes = !!maximo && dateParaISO(new Date(visao.ano, visao.mes + 1, 1)) > maximo;
  // O dia alcançado pelo Tab: o do foco, se está à mostra; senão, o primeiro do mês que pode ser escolhido.
  const diaTab = dias.includes(diaFoco) ? diaFoco : dias.find((d) => mesDe(d) === visao.mes && !foraDoLimite(d));

  return (
    <div
      ref={raiz}
      className={`entrada-data${aberto ? ' aberto' : ''}${posicao.paraCima ? ' para-cima' : ''}${posicao.aDireita ? ' a-direita' : ''}`}
      onKeyDown={teclarRaiz}
      onBlur={aoSair}
    >
      <input
        ref={campo}
        id={id}
        inputMode="numeric"
        autoComplete="off"
        placeholder="dd/mm/aaaa"
        value={value}
        maxLength={10}
        onChange={(e) => {
          const novo = mascaraData(e.target.value);
          onChange(novo);
          const iso = brParaISO(novo);
          if (aberto && iso) irPara(iso);
        }}
        onClick={() => !aberto && abrir()}
        onKeyDown={teclarCampo}
      />
      <button
        type="button"
        className="entrada-data-icone"
        tabIndex={-1}
        aria-label={aberto ? 'Fechar calendário' : 'Abrir calendário'}
        aria-expanded={aberto}
        onClick={() => (aberto ? fechar() : (abrir(), campo.current?.focus()))}
      >
        <Icone nome="calendario" tamanho={20} />
      </button>
      {aberto && (
        <div ref={caixa} className="calendario" role="dialog" aria-label="Escolher data">
          <div className="calendario-cabecalho">
            <button
              type="button"
              className="calendario-seta"
              aria-label="Mês anterior"
              disabled={primeiroMes}
              onClick={() => mostrarMes(visao.ano, visao.mes - 1)}
            >
              <Icone nome="esquerda" tamanho={20} />
            </button>
            <span className="calendario-mes">
              <select aria-label="Mês" value={visao.mes} onChange={(e) => mostrarMes(visao.ano, Number(e.target.value))}>
                {MESES.map((m, i) => (
                  <option key={m} value={i}>
                    {m}
                  </option>
                ))}
              </select>
              <Icone nome="baixo" tamanho={16} />
            </span>
            <input
              className="calendario-ano"
              inputMode="numeric"
              aria-label="Ano"
              value={anoDigitado}
              maxLength={4}
              onChange={(e) => {
                const texto = e.target.value.replace(/\D/g, '').slice(0, 4);
                setAnoDigitado(texto);
                if (texto.length === 4 && Number(texto) >= ANO_MINIMO) setVisao((v) => ({ ...v, ano: Number(texto) }));
              }}
              // Enter aqui não envia o formulário.
              onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
              onBlur={() => setAnoDigitado(String(visao.ano))}
            />
            <button
              type="button"
              className="calendario-seta"
              aria-label="Próximo mês"
              disabled={ultimoMes}
              onClick={() => mostrarMes(visao.ano, visao.mes + 1)}
            >
              <Icone nome="direita" tamanho={20} />
            </button>
          </div>
          <div className="calendario-dias">
            {DIAS_SEMANA.map((d) => (
              <span key={d} className="calendario-semana" aria-hidden="true">
                {d}
              </span>
            ))}
            {dias.map((iso) => (
              <button
                key={iso}
                type="button"
                data-dia={iso}
                className={`calendario-dia${mesDe(iso) !== visao.mes ? ' vizinho' : ''}${iso === hoje ? ' hoje' : ''}${
                  iso === escolhida ? ' escolhido' : ''
                }`}
                aria-label={porExtenso(iso)}
                aria-current={iso === hoje ? 'date' : undefined}
                aria-pressed={iso === escolhida}
                tabIndex={iso === diaTab ? 0 : -1}
                disabled={foraDoLimite(iso)}
                onClick={() => escolher(iso)}
                onKeyDown={(e) => teclarDia(e, iso)}
              >
                {Number(iso.slice(8))}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
