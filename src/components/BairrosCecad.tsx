import { useEffect, useMemo, useState } from 'react';
import { api, mensagemDeErro } from '../api/cliente';
import type { BairrosCecad as RespostaBairros } from '../api/tipos';
import type { Regiao } from '../types';
import { mesReferencia } from '../utils/cecad';
import { encontrarRegiao, nomeDeBairro, normalizarBairro } from '../utils/regioes';
import { Icone } from './Icone';
import { Select } from './Select';

interface Props {
  regioes: Regiao[];
  podeCriarRegioes: boolean;
  onIncluirBairro: (regiaoId: string, bairros: string[]) => Promise<boolean>;
  avisar: (msg: string, tipo?: 'ok' | 'erro') => void;
}

const numero = (n: number) => n.toLocaleString('pt-BR');

/** Aba Regiões: bairros das famílias da base do CECAD, para escolher a região de cada um. */
export function BairrosCecad({ regioes, podeCriarRegioes, onIncluirBairro, avisar }: Props) {
  const [resposta, setResposta] = useState<RespostaBairros | null>(null);
  const [filtro, setFiltro] = useState('');
  const [mostrarTodos, setMostrarTodos] = useState(false);
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let ativo = true;
    api<RespostaBairros>('GET', '/api/cecad/bairros')
      .then((r) => ativo && setResposta(r))
      .catch((e: unknown) => ativo && avisar(mensagemDeErro(e, 'Não foi possível ver os bairros da base do CECAD.'), 'erro'));
    return () => {
      ativo = false;
    };
  }, [avisar]);

  const bairros = useMemo(
    () =>
      (resposta?.bairros ?? []).map((b) => {
        const chave = normalizarBairro(b.nome);
        const regiao = encontrarRegiao(b.nome, regioes);
        // Já vinculado: mostra a grafia da região (que pode ter acentos que o CECAD não tem).
        const naRegiao = regiao?.bairros.find((n) => normalizarBairro(n) === chave);
        return { ...b, chave, regiao, exibido: naRegiao ?? nomeDeBairro(b.nome) };
      }),
    [resposta, regioes],
  );
  const semRegiao = bairros.filter((b) => !b.regiao);
  const busca = normalizarBairro(filtro);
  const visiveis = bairros.filter((b) => (mostrarTodos || !b.regiao) && (!busca || b.chave.includes(busca)));
  // Bairros vinculados depois de marcados (aqui ou por um colega) saem da seleção.
  const marcados = semRegiao.filter((b) => selecionados.has(b.chave));
  const marcaveisVisiveis = visiveis.filter((b) => !b.regiao);
  const todosVisiveisMarcados = marcaveisVisiveis.length > 0 && marcaveisVisiveis.every((b) => selecionados.has(b.chave));

  if (!resposta) return null;

  if (!resposta.situacao) {
    return (
      <section className="bairros-cecad">
        <h3>
          <Icone nome="pessoas" /> Bairros da base do CECAD
        </h3>
        <p className="texto-suave">
          Depois que o administrador carregar as planilhas do CECAD (aba Administração), os bairros das famílias aparecem
          aqui para você escolher a região de cada um.
        </p>
      </section>
    );
  }

  function alternar(chave: string) {
    setSelecionados((atual) => {
      const novo = new Set(atual);
      if (novo.has(chave)) novo.delete(chave);
      else novo.add(chave);
      return novo;
    });
  }

  function alternarTodos() {
    setSelecionados((atual) => {
      const novo = new Set(atual);
      for (const b of marcaveisVisiveis) {
        if (todosVisiveisMarcados) novo.delete(b.chave);
        else novo.add(b.chave);
      }
      return novo;
    });
  }

  async function vincular(regiaoId: string, lista: typeof bairros) {
    const regiao = regioes.find((r) => r.id === regiaoId);
    if (!regiao || lista.length === 0 || ocupado) return;
    setOcupado(true);
    try {
      if (await onIncluirBairro(regiaoId, lista.map((b) => b.exibido))) {
        avisar(
          lista.length === 1
            ? `"${lista[0].exibido}" vinculado à ${regiao.nome}.`
            : `${numero(lista.length)} bairros vinculados à ${regiao.nome}.`,
        );
        setSelecionados((atual) => {
          const novo = new Set(atual);
          for (const b of lista) novo.delete(b.chave);
          return novo;
        });
      }
    } finally {
      setOcupado(false);
    }
  }

  const opcoesRegiao = regioes.map((r) => ({ value: r.id, label: r.nome }));
  const totalFamilias = bairros.reduce((s, b) => s + b.familias, 0);

  return (
    <section className="bairros-cecad">
      <h3>
        <Icone nome="pessoas" /> Bairros da base do CECAD
      </h3>
      <p className="texto-suave">
        {numero(bairros.length)} bairro(s) nas planilhas carregadas
        {resposta.situacao.referencia && <> (referência {mesReferencia(resposta.situacao.referencia)})</>}, com{' '}
        {numero(totalFamilias)} família(s).{' '}
        {semRegiao.length > 0 ? (
          <strong>{numero(semRegiao.length)} ainda sem região.</strong>
        ) : (
          'Todos já estão em regiões.'
        )}
        {resposta.semBairro > 0 && <> {numero(resposta.semBairro)} família(s) estão com o bairro em branco.</>}
      </p>
      {regioes.length === 0 && (
        <p className="dica-campo">
          {podeCriarRegioes
            ? 'Crie as regiões acima para poder vincular os bairros.'
            : 'Peça ao administrador para criar as regiões; depois os bairros podem ser vinculados aqui.'}
        </p>
      )}

      <div className="bairros-cecad-filtros">
        <label className="campo">
          <span>Filtrar</span>
          <input type="search" value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Nome do bairro" />
        </label>
        <label className="bairros-cecad-todos">
          <input type="checkbox" checked={mostrarTodos} onChange={(e) => setMostrarTodos(e.target.checked)} />
          Mostrar também os que já têm região
        </label>
      </div>

      {marcados.length > 0 && regioes.length > 0 && (
        <div className="bairros-cecad-acao">
          <strong>{numero(marcados.length)} bairro(s) marcado(s)</strong>
          <Select
            compacto
            value=""
            placeholder="Vincular à região..."
            aria-label="Vincular os bairros marcados a uma região"
            opcoes={opcoesRegiao}
            disabled={ocupado}
            onChange={(id) => void vincular(id, marcados)}
          />
          <button type="button" className="btn btn-pequeno" onClick={() => setSelecionados(new Set())} disabled={ocupado}>
            Desmarcar
          </button>
        </div>
      )}

      {visiveis.length === 0 ? (
        <p className="texto-suave">
          {busca ? 'Nenhum bairro com esse nome.' : 'Todos os bairros da base já estão em regiões.'}
        </p>
      ) : (
        <table className="tabela tabela-bairros">
          <thead>
            <tr>
              <th className="col-marcar">
                {regioes.length > 0 && marcaveisVisiveis.length > 0 && (
                  <input
                    type="checkbox"
                    checked={todosVisiveisMarcados}
                    onChange={alternarTodos}
                    aria-label="Marcar todos os bairros sem região da lista"
                  />
                )}
              </th>
              <th>Bairro</th>
              <th className="col-numero">Famílias</th>
              <th>Região</th>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((b) => (
              <tr key={b.chave} className={selecionados.has(b.chave) && !b.regiao ? 'marcado' : undefined}>
                <td className="col-marcar">
                  {!b.regiao && regioes.length > 0 && (
                    <input
                      type="checkbox"
                      checked={selecionados.has(b.chave)}
                      onChange={() => alternar(b.chave)}
                      aria-label={`Marcar ${b.exibido}`}
                    />
                  )}
                </td>
                <td>{b.exibido}</td>
                <td className="col-numero">{numero(b.familias)}</td>
                <td className="col-regiao">
                  {b.regiao ? (
                    <span className="regiao-atual">{b.regiao.nome}</span>
                  ) : regioes.length > 0 ? (
                    <Select
                      compacto
                      value=""
                      placeholder="Vincular a..."
                      aria-label={`Vincular ${b.exibido} a uma região`}
                      opcoes={opcoesRegiao}
                      disabled={ocupado}
                      onChange={(id) => void vincular(id, [b])}
                    />
                  ) : (
                    <span className="texto-suave">Sem região</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
