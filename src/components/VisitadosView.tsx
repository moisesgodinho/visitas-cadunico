import { useMemo, useState } from 'react';
import type { Regiao, VisitaPriorizada } from '../types';
import { hojeISO, isoParaBR } from '../utils/date';
import { exportarPlanilha } from '../utils/exportarExcel';
import { SEM_REGIAO, correspondeRegiao, criarBusca } from '../utils/filtros';
import { CelulaBeneficio, CelulaEndereco, CelulaMotivo, CelulaPessoa } from './Celulas';
import { Icone } from './Icone';

interface Props {
  /** Solicitações com situação Visitado, já ordenadas (mais recentes primeiro). */
  visitados: VisitaPriorizada[];
  regioes: Regiao[];
  onVoltarParaFila: (v: VisitaPriorizada) => void;
  onVerRegistro: (v: VisitaPriorizada) => void;
  onExcluir: (v: VisitaPriorizada) => void;
  avisar: (msg: string, tipo?: 'ok' | 'erro') => void;
}

function dataVisita(v: VisitaPriorizada): string {
  return v.regularizacao ? isoParaBR(v.regularizacao.dataVisita) : '—';
}

export function VisitadosView({ visitados, regioes, onVoltarParaFila, onVerRegistro, onExcluir, avisar }: Props) {
  const [busca, setBusca] = useState('');
  const [regiao, setRegiao] = useState('');
  const [exportando, setExportando] = useState(false);

  const filtrada = useMemo(() => {
    const corresponde = criarBusca(busca);
    return visitados.filter((v) => correspondeRegiao(v.regiao, regiao) && corresponde(v));
  }, [visitados, busca, regiao]);

  const temFiltro = busca.trim() !== '' || regiao !== '';

  async function exportar() {
    if (filtrada.length === 0) {
      avisar('Não há registros para exportar com os filtros atuais.', 'erro');
      return;
    }
    setExportando(true);
    try {
      await exportarPlanilha({
        titulo: 'Visitas Realizadas - Cadastro Único',
        nomeAba: 'Visitados',
        nomeArquivo: `visitados-cadunico_${hojeISO()}.xlsx`,
        visitas: filtrada,
        incluirRegistroVisita: true,
      });
      avisar(`Planilha gerada com ${filtrada.length} registro(s).`);
    } catch (e) {
      console.error(e);
      avisar('Não foi possível gerar a planilha.', 'erro');
    } finally {
      setExportando(false);
    }
  }

  return (
    <section>
      <div className="barra-ferramentas">
        <div className="filtros">
          <label className="campo campo-busca">
            <span>Buscar</span>
            <input
              type="search"
              placeholder="Nome, CPF, bairro ou rua"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          </label>
          <label className="campo">
            <span>Região</span>
            <select value={regiao} onChange={(e) => setRegiao(e.target.value)}>
              <option value="">Todas</option>
              {regioes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nome}
                </option>
              ))}
              <option value={SEM_REGIAO}>Sem região</option>
            </select>
          </label>
          {temFiltro && (
            <button
              type="button"
              className="btn-link limpar"
              onClick={() => {
                setBusca('');
                setRegiao('');
              }}
            >
              Limpar filtros
            </button>
          )}
        </div>
      </div>

      <div className="linha-acoes">
        <p className="contagem">
          Exibindo <strong>{filtrada.length}</strong> de {visitados.length} visita(s) realizada(s), das mais recentes
          para as mais antigas.
        </p>
        <div className="acoes-principais">
          <button type="button" className="btn" onClick={exportar} disabled={exportando}>
            <Icone nome="download" /> {exportando ? 'Gerando...' : 'Exportar Visitados (.xlsx)'}
          </button>
        </div>
      </div>

      {filtrada.length === 0 ? (
        <div className="vazio">
          <p>
            {visitados.length === 0
              ? 'Nenhuma visita realizada ainda. Quando uma visita for marcada como "Visitado" na fila, ela aparecerá aqui.'
              : 'Nenhuma visita encontrada com os filtros atuais.'}
          </p>
        </div>
      ) : (
        <div className="tabela-container">
          <table className="tabela">
            <thead>
              <tr>
                <th>Visitado em</th>
                <th>Pessoa</th>
                <th>Endereço</th>
                <th>Motivo / Condições</th>
                <th>Benefício</th>
                <th>
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filtrada.map((v) => (
                <tr key={v.id}>
                  <td className="col-data">
                    <span className="selo-visitado" title="Data da visita">
                      <Icone nome="check" tamanho={14} /> {dataVisita(v)}
                    </span>
                    <div className="celula-linha">
                      <span className="texto-suave">Solicitado em</span>
                      <div>{isoParaBR(v.dataSolicitacao)}</div>
                    </div>
                  </td>
                  <CelulaPessoa v={v} />
                  <CelulaEndereco v={v} />
                  <CelulaMotivo v={v} />
                  <CelulaBeneficio v={v} />
                  <td className="col-acoes">
                    <div className="acoes-linha">
                      <button type="button" className="btn btn-pequeno" onClick={() => onVerRegistro(v)}>
                        <Icone nome="lista" tamanho={15} /> Ver registro
                      </button>
                      <button
                        type="button"
                        className="btn btn-pequeno btn-destaque"
                        onClick={() => onVoltarParaFila(v)}
                      >
                        <Icone nome="restaurar" tamanho={15} /> Voltar para a fila
                      </button>
                      <button type="button" className="btn btn-pequeno btn-perigo" onClick={() => onExcluir(v)}>
                        Excluir
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
