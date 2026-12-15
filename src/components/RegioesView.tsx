import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { Regiao, Visita } from '../types';
import { gerarId } from '../utils/id';
import { encontrarRegiao, mesmoBairro, normalizarBairro } from '../utils/regioes';

interface Props {
  regioes: Regiao[];
  visitas: Visita[];
  onAlterar: (regioes: Regiao[]) => void;
  avisar: (msg: string, tipo?: 'ok' | 'erro') => void;
}

/** Separa entradas como "Centro, Vila Nova; São José" em bairros individuais. */
function separarBairros(texto: string): string[] {
  return texto
    .split(/[,;\n]/)
    .map((b) => b.trim().replace(/\s+/g, ' '))
    .filter(Boolean);
}

export function RegioesView({ regioes, visitas, onAlterar, avisar }: Props) {
  const [novaRegiao, setNovaRegiao] = useState('');

  const pendentesPorRegiao = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const v of visitas) {
      if (v.status !== 'PENDENTE') continue;
      const r = encontrarRegiao(v.bairro, regioes);
      if (r) mapa.set(r.id, (mapa.get(r.id) ?? 0) + 1);
    }
    return mapa;
  }, [visitas, regioes]);

  /** Bairros usados em solicitações que ainda não pertencem a nenhuma região. */
  const bairrosSemRegiao = useMemo(() => {
    const mapa = new Map<string, { nome: string; total: number }>();
    for (const v of visitas) {
      if (encontrarRegiao(v.bairro, regioes)) continue;
      const chave = normalizarBairro(v.bairro);
      const atual = mapa.get(chave);
      mapa.set(chave, { nome: atual?.nome ?? v.bairro, total: (atual?.total ?? 0) + 1 });
    }
    return [...mapa.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [visitas, regioes]);

  function criarRegiao(e: FormEvent) {
    e.preventDefault();
    const nome = novaRegiao.trim();
    if (!nome) return;
    if (regioes.some((r) => r.nome.trim().toLowerCase() === nome.toLowerCase())) {
      avisar('Já existe uma região com esse nome.', 'erro');
      return;
    }
    onAlterar([...regioes, { id: gerarId(), nome, bairros: [] }]);
    setNovaRegiao('');
    avisar(`Região "${nome}" criada. Agora vincule os bairros.`);
  }

  function renomear(id: string, nome: string) {
    const limpo = nome.trim();
    if (!limpo) return false;
    if (regioes.some((r) => r.id !== id && r.nome.trim().toLowerCase() === limpo.toLowerCase())) {
      avisar('Já existe uma região com esse nome.', 'erro');
      return false;
    }
    onAlterar(regioes.map((r) => (r.id === id ? { ...r, nome: limpo } : r)));
    return true;
  }

  function excluir(regiao: Regiao) {
    const pend = pendentesPorRegiao.get(regiao.id) ?? 0;
    const msg =
      `Excluir a região "${regiao.nome}"?` +
      (pend > 0 ? `\n\n${pend} solicitação(ões) pendente(s) ficarão "Sem região".` : '');
    if (!window.confirm(msg)) return;
    onAlterar(regioes.filter((r) => r.id !== regiao.id));
  }

  /** Adiciona bairros a uma região, recusando os que já pertencem a outra. Retorna true se algo foi adicionado. */
  function adicionarBairros(regiaoId: string, entrada: string): boolean {
    const nomes = separarBairros(entrada);
    if (nomes.length === 0) return false;
    const alvo = regioes.find((r) => r.id === regiaoId);
    if (!alvo) return false;

    const adicionados: string[] = [];
    const conflitos: string[] = [];
    for (const nome of nomes) {
      const dono = regioes.find((r) => r.bairros.some((b) => mesmoBairro(b, nome)));
      if (dono && dono.id !== regiaoId) conflitos.push(`"${nome}" já pertence à ${dono.nome}`);
      else if (!dono && !adicionados.some((b) => mesmoBairro(b, nome))) adicionados.push(nome);
    }

    if (adicionados.length > 0) {
      onAlterar(
        regioes.map((r) =>
          r.id === regiaoId
            ? { ...r, bairros: [...r.bairros, ...adicionados].sort((a, b) => a.localeCompare(b, 'pt-BR')) }
            : r,
        ),
      );
    }
    if (conflitos.length > 0) avisar(`Não adicionado: ${conflitos.join('; ')}.`, 'erro');
    return adicionados.length > 0;
  }

  function removerBairro(regiaoId: string, bairro: string) {
    onAlterar(regioes.map((r) => (r.id === regiaoId ? { ...r, bairros: r.bairros.filter((b) => b !== bairro) } : r)));
  }

  return (
    <section className="regioes">
      <div className="regioes-intro">
        <div>
          <p className="texto-suave">
            Agrupe bairros próximos em regiões. A opção <em>Sugerir na Região</em> usa esse agrupamento para montar
            roteiros com visitas vizinhas. Cada bairro pode pertencer a apenas uma região.
          </p>
        </div>
        <form className="nova-regiao" onSubmit={criarRegiao}>
          <label className="campo">
            <span>Nova região</span>
            <input
              value={novaRegiao}
              onChange={(e) => setNovaRegiao(e.target.value)}
              placeholder='Ex.: "Região 4 - Setor Norte"'
            />
          </label>
          <button type="submit" className="btn btn-primario" disabled={!novaRegiao.trim()}>
            Criar região
          </button>
        </form>
      </div>

      {bairrosSemRegiao.length > 0 && (
        <div className="alerta alerta-aviso">
          <div>
            <strong>Bairros cadastrados em solicitações sem região:</strong>
            <div className="sem-regiao-lista">
              {bairrosSemRegiao.map((b) => (
                <span key={b.nome} className="sem-regiao-item">
                  {b.nome} <small>({b.total})</small>
                  {regioes.length > 0 && (
                    <select
                      value=""
                      aria-label={`Vincular ${b.nome} a uma região`}
                      onChange={(e) => {
                        if (e.target.value && adicionarBairros(e.target.value, b.nome)) {
                          avisar(`"${b.nome}" vinculado à região.`);
                        }
                      }}
                    >
                      <option value="">Vincular a...</option>
                      {regioes.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.nome}
                        </option>
                      ))}
                    </select>
                  )}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {regioes.length === 0 ? (
        <div className="vazio">
          <p>Nenhuma região cadastrada. Crie a primeira região acima.</p>
        </div>
      ) : (
        <div className="regioes-grade">
          {regioes.map((r) => (
            <CartaoRegiao
              key={r.id}
              regiao={r}
              pendentes={pendentesPorRegiao.get(r.id) ?? 0}
              onRenomear={(nome) => renomear(r.id, nome)}
              onExcluir={() => excluir(r)}
              onAdicionar={(texto) => adicionarBairros(r.id, texto)}
              onRemoverBairro={(b) => removerBairro(r.id, b)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

interface CartaoProps {
  regiao: Regiao;
  pendentes: number;
  onRenomear: (nome: string) => boolean;
  onExcluir: () => void;
  onAdicionar: (texto: string) => boolean;
  onRemoverBairro: (bairro: string) => void;
}

function CartaoRegiao({ regiao, pendentes, onRenomear, onExcluir, onAdicionar, onRemoverBairro }: CartaoProps) {
  const [nome, setNome] = useState(regiao.nome);
  const [novoBairro, setNovoBairro] = useState('');

  function confirmarNome() {
    if (nome.trim() === regiao.nome) return;
    if (!onRenomear(nome)) setNome(regiao.nome);
  }

  function adicionar(e: FormEvent) {
    e.preventDefault();
    if (onAdicionar(novoBairro)) setNovoBairro('');
  }

  return (
    <article className="cartao-regiao">
      <header>
        <input
          className="input-titulo"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          onBlur={confirmarNome}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') setNome(regiao.nome);
          }}
          aria-label="Nome da região"
          title="Clique para renomear"
        />
        <button type="button" className="btn btn-pequeno btn-perigo" onClick={onExcluir}>
          Excluir
        </button>
      </header>
      <p className="texto-suave">
        {regiao.bairros.length} bairro(s) · {pendentes} visita(s) pendente(s)
      </p>
      <div className="chips">
        {regiao.bairros.length === 0 && <span className="texto-suave">Nenhum bairro vinculado.</span>}
        {regiao.bairros.map((b) => (
          <span key={b} className="chip chip-removivel">
            {b}
            <button type="button" onClick={() => onRemoverBairro(b)} aria-label={`Remover bairro ${b}`}>
              ×
            </button>
          </span>
        ))}
      </div>
      <form className="adicionar-bairro" onSubmit={adicionar}>
        <input
          value={novoBairro}
          onChange={(e) => setNovoBairro(e.target.value)}
          placeholder="Ex.: Centro, Vila Nova"
          title="Digite um ou mais bairros separados por vírgula"
          aria-label={`Adicionar bairro à ${regiao.nome}`}
        />
        <button type="submit" className="btn btn-pequeno" disabled={!novoBairro.trim()}>
          Adicionar
        </button>
      </form>
    </article>
  );
}
