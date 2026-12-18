import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { api, mensagemDeErro } from '../api/cliente';
import type { CargaCecad, SituacaoCecad } from '../api/tipos';
import type { LeituraCecad } from '../utils/cecad';
import { lerPlanilhasCecad, mesReferencia } from '../utils/cecad';
import { dataHoraBR } from '../utils/date';
import { ErroPlanilha } from '../utils/leitorXlsx';
import { Confirmacao } from './Confirmacao';
import { Icone } from './Icone';

interface Props {
  avisar: (msg: string, tipo?: 'ok' | 'erro') => void;
  /** Depois de carregar ou remover (atualiza o registro de atividades). */
  onAlterada: () => void;
  /** A carga atualizou solicitações da fila: recarrega os dados da tela. */
  onFilaAtualizada: () => void;
}

const numero = (n: number) => n.toLocaleString('pt-BR');

/** Administração: planilhas do CECAD usadas para preencher as solicitações novas pelo CPF. */
export function BaseCecad({ avisar, onAlterada, onFilaAtualizada }: Props) {
  const [situacao, setSituacao] = useState<SituacaoCecad | null | undefined>(undefined);
  const [lendo, setLendo] = useState(false);
  const [lida, setLida] = useState<LeituraCecad | null>(null);
  const [removendo, setRemovendo] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);

  const carregar = useCallback(async () => {
    try {
      setSituacao(await api<SituacaoCecad | null>('GET', '/api/cecad'));
    } catch (e) {
      avisar(mensagemDeErro(e, 'Não foi possível ver a base do CECAD.'), 'erro');
    }
  }, [avisar]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function escolher(ev: ChangeEvent<HTMLInputElement>) {
    const arquivos = [...(ev.target.files ?? [])];
    ev.target.value = ''; // permite escolher os mesmos arquivos de novo
    if (arquivos.length === 0) return;
    setLendo(true);
    try {
      setLida(await lerPlanilhasCecad(arquivos));
    } catch (e) {
      avisar(e instanceof ErroPlanilha ? e.message : mensagemDeErro(e, 'Não foi possível ler as planilhas.'), 'erro');
    } finally {
      setLendo(false);
    }
  }

  async function enviar(l: LeituraCecad) {
    try {
      const { filaAtualizada, ...nova } = await api<CargaCecad>('PUT', '/api/cecad', l.base);
      setSituacao(nova);
      setLida(null);
      avisar(
        `Base do CECAD carregada: ${numero(nova.pessoas)} pessoa(s) com CPF.` +
          (filaAtualizada > 0 ? ` ${numero(filaAtualizada)} solicitação(ões) da fila atualizada(s).` : ''),
      );
      onAlterada();
      if (filaAtualizada > 0) onFilaAtualizada();
    } catch (e) {
      avisar(mensagemDeErro(e, 'Não foi possível carregar a base do CECAD.'), 'erro');
    }
  }

  async function remover() {
    try {
      await api('DELETE', '/api/cecad');
      setSituacao(null);
      setRemovendo(false);
      avisar('Base do CECAD removida.');
      onAlterada();
    } catch (e) {
      avisar(mensagemDeErro(e, 'Não foi possível remover a base do CECAD.'), 'erro');
    }
  }

  return (
    <section className="painel-admin">
      <h3>
        <Icone nome="pessoas" /> Base do CECAD
      </h3>
      <p>
        Com as planilhas extraídas do CECAD carregadas, ao digitar o CPF numa <strong>solicitação nova</strong> o sistema
        preenche nome, código familiar, telefones, endereço com CEP, data da última atualização, Bolsa Família e as
        condições prioritárias (pessoa idosa, PcD e zona rural). Ao carregar, as solicitações pendentes e em rota recebem
        a data da última atualização cadastral (quando a do CECAD é mais recente) e o código familiar e o CEP que estiverem
        em branco; a fila passa a avisar quem atualizou o cadastro depois do pedido e quem não está na base. Use <strong>TUDO.xlsx</strong>, ou{' '}
        <strong>PESSOA.xlsx</strong> junto com <strong>FAMILIA.xlsx</strong> (escolha os dois de uma vez).
      </p>
      {situacao === undefined ? null : situacao ? (
        <p className="status-backup">
          Base atual: <strong>{numero(situacao.pessoas)} pessoa(s)</strong> com CPF, de {numero(situacao.familias)}{' '}
          família(s)
          {situacao.referencia && <> · referência {mesReferencia(situacao.referencia)}</>} · carregada em{' '}
          {dataHoraBR(new Date(situacao.carregadaEm))} por {situacao.carregadaPor}
        </p>
      ) : (
        <p className="status-backup atrasado">Nenhuma base carregada: as solicitações são preenchidas à mão.</p>
      )}
      <div className="botoes-backup">
        <button
          type="button"
          className="btn btn-pequeno btn-primario"
          onClick={() => entrada.current?.click()}
          disabled={lendo}
        >
          <Icone nome="upload" tamanho={16} /> {lendo ? 'Lendo as planilhas...' : 'Carregar planilhas'}
        </button>
        {situacao && (
          <button type="button" className="btn btn-pequeno" onClick={() => setRemovendo(true)} disabled={lendo}>
            <Icone nome="fechar" tamanho={16} /> Remover base
          </button>
        )}
      </div>
      <p className="dica-campo">
        As planilhas são lidas neste computador. Para o servidor vão só o nome e o CPF de cada pessoa e, da família, os
        dados usados no preenchimento; documentos, renda e as demais informações não saem daqui. Carregar de novo
        substitui a base inteira: faça isso a cada nova extração do CECAD.
      </p>
      <input
        ref={entrada}
        type="file"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        multiple
        hidden
        onChange={(e) => void escolher(e)}
        aria-label="Planilhas do CECAD"
      />

      {lida && (
        <Confirmacao
          titulo="Carregar a base do CECAD?"
          textoConfirmar="Carregar"
          textoAguarde="Carregando..."
          onConfirmar={() => enviar(lida)}
          onCancelar={() => setLida(null)}
        >
          <p>
            Foram lidas <strong>{numero(lida.base.pessoas.length)} pessoa(s) com CPF</strong>, de{' '}
            {numero(lida.base.familias.length)} família(s)
            {lida.base.referencia && <> (referência {mesReferencia(lida.base.referencia)})</>}.
          </p>
          {lida.semFamilia > 0 && (
            <p className="confirmacao-detalhes">
              {numero(lida.semFamilia)} pessoa(s) estão sem os dados da família (endereço e telefones). Para incluir,
              escolha também FAMILIA.xlsx, ou use TUDO.xlsx.
            </p>
          )}
          <p>{situacao ? 'A base atual será substituída para toda a equipe.' : 'A base fica disponível para toda a equipe.'}</p>
          <p className="confirmacao-detalhes">
            As solicitações pendentes e em rota recebem a data da última atualização cadastral do CECAD (quando for mais
            recente) e o código familiar e o CEP que estiverem em branco.
          </p>
        </Confirmacao>
      )}
      {removendo && (
        <Confirmacao
          titulo="Remover a base do CECAD?"
          textoConfirmar="Remover"
          textoAguarde="Removendo..."
          perigo
          onConfirmar={remover}
          onCancelar={() => setRemovendo(false)}
        >
          <p>
            As solicitações já cadastradas não mudam. As novas deixam de ser preenchidas pelo CPF até outra base ser
            carregada.
          </p>
        </Confirmacao>
      )}
    </section>
  );
}
