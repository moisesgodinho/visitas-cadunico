import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { Regiao, Visita } from '../types';
import { gerarId } from '../utils/id';
import { encontrarRegiao, mesmoBairro, normalizarBairro } from '../utils/regioes';
import { digitado } from '../utils/texto';
import { BairrosCecad } from './BairrosCecad';
import { Confirmacao } from './Confirmacao';
import { Select } from './Select';

interface Props {
  regioes: Regiao[];
  visitas: Visita[];
  /** Grava a lista inteira (administrador). Sem ela, a tela fica só para consulta. */
  onAlterar?: (regioes: Regiao[]) => Promise<boolean>;
  /** Vincula um ou vários bairros sem região (qualquer perfil). */
  onIncluirBairro: (regiaoId: string, bairro: string | string[]) => Promise<boolean>;
  avisar: (msg: string, tipo?: 'ok' | 'erro') => void;
}

/** Separa entradas como "Centro, Vila Nova; São José" em bairros individuais. */
function separarBairros(texto: string): string[] {
  return texto
    .split(/[,;\n]/)
    .map((b) => b.trim().replace(/\s+/g, ' '))
    .filter(Boolean);
}

export function RegioesView({ regioes, visitas, onAlterar, onIncluirBairro, avisar }: Props) {
  const podeEditar = !!onAlterar;
  const alterar = (lista: Regiao[]) => void onAlterar?.(lista);
  const [novaRegiao, setNovaRegiao] = useState('');
  const [excluindo, setExcluindo] = useState<Regiao | null>(null);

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
    alterar([...regioes, { id: gerarId(), nome, bairros: [] }]);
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
    alterar(regioes.map((r) => (r.id === id ? { ...r, nome: limpo } : r)));
    return true;
  }

  async function excluir(regiao: Regiao) {
    await onAlterar?.(regioes.filter((r) => r.id !== regiao.id));
    setExcluindo(null);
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
      alterar(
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
    alterar(regioes.map((r) => (r.id === regiaoId ? { ...r, bairros: r.bairros.filter((b) => b !== bairro) } : r)));
  }

  return (
    <section className="regioes">
      <div className="regioes-intro">
        <div>
          <p className="texto-suave">
            Agrupe bairros próximos em regiões. A opção <em>Sugerir na Região</em> usa esse agrupamento para montar
            roteiros com visitas vizinhas. Cada bairro pode pertencer a apenas uma região.
          </p>
          {!podeEditar && (
            <p className="dica-campo aviso-somente-admin">
              Somente o administrador cria, renomeia e exclui regiões. Bairros novos podem ser vinculados abaixo ou no
              cadastro da solicitação.
            </p>
          )}
        </div>
        {podeEditar && (
        <form className="nova-regiao" onSubmit={criarRegiao}>
          <label className="campo">
            <span>Nova região</span>
            <input
              value={novaRegiao}
              onChange={(e) => setNovaRegiao(digitado(e))}
              placeholder='Ex.: "Região 4 - Setor Norte"'
            />
          </label>
          <button type="submit" className="btn btn-primario" disabled={!novaRegiao.trim()}>
            Criar região
          </button>
        </form>
        )}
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
                    <Select
                      compacto
                      value=""
                      placeholder="Vincular a..."
                      aria-label={`Vincular ${b.nome} a uma região`}
                      opcoes={regioes.map((r) => ({ value: r.id, label: r.nome }))}
                      onChange={(v) => {
                        if (!v) return;
                        void onIncluirBairro(v, b.nome).then((ok) => ok && avisar(`"${b.nome}" vinculado à região.`));
                      }}
                    />
                  )}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {regioes.length === 0 ? (
        <div className="vazio">
          <p>
            Nenhuma região cadastrada.{' '}
            {podeEditar ? 'Crie a primeira região acima.' : 'Peça ao administrador para criar as regiões.'}
          </p>
        </div>
      ) : (
        <div className="regioes-grade">
          {regioes.map((r) => (
            <CartaoRegiao
              key={r.id}
              regiao={r}
              pendentes={pendentesPorRegiao.get(r.id) ?? 0}
              podeEditar={podeEditar}
              onRenomear={(nome) => renomear(r.id, nome)}
              onExcluir={() => setExcluindo(r)}
              onAdicionar={(texto) => adicionarBairros(r.id, texto)}
              onRemoverBairro={(b) => removerBairro(r.id, b)}
            />
          ))}
        </div>
      )}

      {excluindo && (
        <Confirmacao
          titulo="Excluir a região?"
          textoConfirmar="Excluir região"
          textoAguarde="Excluindo..."
          perigo
          onConfirmar={() => excluir(excluindo)}
          onCancelar={() => setExcluindo(null)}
        >
          <p>
            Excluir a região <strong>{excluindo.nome}</strong> e desvincular os {excluindo.bairros.length} bairro(s) dela?
          </p>
          {(pendentesPorRegiao.get(excluindo.id) ?? 0) > 0 && (
            <p className="confirmacao-detalhes">
              {pendentesPorRegiao.get(excluindo.id)} solicitação(ões) pendente(s) ficarão "Sem região".
            </p>
          )}
        </Confirmacao>
      )}

      <BairrosCecad
        regioes={regioes}
        podeCriarRegioes={podeEditar}
        onIncluirBairro={(regiaoId, bairros) => onIncluirBairro(regiaoId, bairros)}
        avisar={avisar}
      />
    </section>
  );
}

interface CartaoProps {
  regiao: Regiao;
  pendentes: number;
  podeEditar: boolean;
  onRenomear: (nome: string) => boolean;
  onExcluir: () => void;
  onAdicionar: (texto: string) => boolean;
  onRemoverBairro: (bairro: string) => void;
}

function CartaoRegiao({ regiao, pendentes, podeEditar, onRenomear, onExcluir, onAdicionar, onRemoverBairro }: CartaoProps) {
  const [nome, setNome] = useState(regiao.nome);
  const [novoBairro, setNovoBairro] = useState('');
  // Acompanha renomeações feitas por outra pessoa (ou desfeitas por erro ao salvar).
  const [nomeOriginal, setNomeOriginal] = useState(regiao.nome);
  if (nomeOriginal !== regiao.nome) {
    setNomeOriginal(regiao.nome);
    setNome(regiao.nome);
  }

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
        {podeEditar ? (
        <input
          className="input-titulo"
          value={nome}
          onChange={(e) => setNome(digitado(e))}
          onBlur={confirmarNome}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') setNome(regiao.nome);
          }}
          aria-label="Nome da região"
          title="Clique para renomear"
        />
        ) : (
          <h3 className="titulo-regiao">{regiao.nome}</h3>
        )}
        {podeEditar && (
          <button type="button" className="btn btn-pequeno btn-perigo" onClick={onExcluir}>
            Excluir
          </button>
        )}
      </header>
      <p className="texto-suave">
        {regiao.bairros.length} bairro(s) · {pendentes} visita(s) pendente(s)
      </p>
      <div className="chips">
        {regiao.bairros.length === 0 && <span className="texto-suave">Nenhum bairro vinculado.</span>}
        {regiao.bairros.map((b) => (
          <span key={b} className={`chip${podeEditar ? ' chip-removivel' : ''}`}>
            {b}
            {podeEditar && (
              <button type="button" onClick={() => onRemoverBairro(b)} aria-label={`Remover bairro ${b}`}>
                ×
              </button>
            )}
          </span>
        ))}
      </div>
      {podeEditar && (
      <form className="adicionar-bairro" onSubmit={adicionar}>
        <input
          value={novoBairro}
          onChange={(e) => setNovoBairro(digitado(e))}
          placeholder="Ex.: Centro, Vila Nova"
          title="Digite um ou mais bairros separados por vírgula"
          aria-label={`Adicionar bairro à ${regiao.nome}`}
        />
        <button type="submit" className="btn btn-pequeno" disabled={!novoBairro.trim()}>
          Adicionar
        </button>
      </form>
      )}
    </article>
  );
}
