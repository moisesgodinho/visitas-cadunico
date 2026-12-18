import { useState } from 'react';
import type { FormEvent } from 'react';
import { MAX_PONTOS_POR_TENTATIVA, MAX_TENTATIVAS_DESCONTADAS } from '../constants';
import type { Configuracao, Entrevistador } from '../types';
import { abrirComunicacaoOficial } from '../utils/comunicacaoOficial';
import { limparFormulario, validarEntrevistador } from '../utils/formularioCampo';
import { digitado } from '../utils/texto';
import { CamposEntrevistador } from './CamposFormularioCampo';
import { Icone } from './Icone';
import { LinkNorma } from './LinkNorma';

interface Props {
  config: Configuracao;
  /** Administrador: altera também as configurações gerais, que valem para toda a equipe. */
  podeAlterarGeral: boolean;
  onSalvar: (config: Configuracao) => Promise<boolean>;
  avisar: (msg: string, tipo?: 'ok' | 'erro') => void;
}

const MIN_TENTATIVAS = 1;
const MAX_TENTATIVAS = 10;
const LIMITE_ENDERECO = 300;

/**
 * Configurações gerais da equipe (regra de tentativas e dados da Comunicação Oficial, só o
 * administrador altera) e o entrevistador padrão de quem está usando o sistema.
 */
export function ConfigView({ config, podeAlterarGeral, onSalvar, avisar }: Props) {
  const [tentativas, setTentativas] = useState(String(config.tentativasParaComunicar));
  const [pontos, setPontos] = useState(String(config.pontosPorTentativa));
  const [entrevistador, setEntrevistador] = useState<Entrevistador>(config.entrevistador);
  const [orgao, setOrgao] = useState(config.orgao);
  const [endereco, setEndereco] = useState(config.enderecoPosto);
  const [municipio, setMunicipio] = useState(config.municipio);
  const [tentouSalvar, setTentouSalvar] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const numero = Number(tentativas);
  const erroTentativas =
    !Number.isInteger(numero) || numero < MIN_TENTATIVAS || numero > MAX_TENTATIVAS
      ? `Informe um número de ${MIN_TENTATIVAS} a ${MAX_TENTATIVAS}.`
      : '';
  const numeroPontos = Number(pontos);
  const erroPontos =
    pontos === '' || !Number.isInteger(numeroPontos) || numeroPontos > MAX_PONTOS_POR_TENTATIVA
      ? `Informe um número de 0 a ${MAX_PONTOS_POR_TENTATIVA}.`
      : '';
  // O entrevistador padrão é opcional: só é validado quando algum campo foi preenchido.
  const algumPreenchido = Object.values(entrevistador).some((v) => v.trim());
  const errosEntrevistador = algumPreenchido ? validarEntrevistador(entrevistador) : {};
  const temErro = !!erroTentativas || !!erroPontos || Object.keys(errosEntrevistador).length > 0;

  const novaConfig = (): Configuracao => ({
    tentativasParaComunicar: numero,
    pontosPorTentativa: numeroPontos,
    entrevistador: algumPreenchido
      ? limparFormulario({
          motivosDomicilio: [],
          outroMotivoDomicilio: '',
          encaminhamentos: [],
          outroEncaminhamento: '',
          entrevistador,
        }).entrevistador
      : entrevistador,
    orgao: orgao.trim(),
    enderecoPosto: endereco.trim(),
    municipio: municipio.trim().replace(/\s+/g, ' '),
  });

  async function salvar(ev: FormEvent) {
    ev.preventDefault();
    if (salvando) return;
    setTentouSalvar(true);
    if (temErro) {
      requestAnimationFrame(() => {
        document.querySelector<HTMLElement>('.form-config .campo-erro input')?.focus();
      });
      return;
    }
    setSalvando(true);
    const ok = await onSalvar(novaConfig());
    setSalvando(false);
    if (ok) avisar(podeAlterarGeral ? 'Configurações salvas para toda a equipe.' : 'Entrevistador padrão salvo.');
  }

  async function previa() {
    try {
      await abrirComunicacaoOficial({ nomeRuf: 'NOME DO RESPONSÁVEL', orgao: orgao.trim(), enderecoPosto: endereco.trim() });
    } catch (e) {
      console.error(e);
      avisar('Não foi possível gerar a Comunicação Oficial.', 'erro');
    }
  }

  const mostrar = tentouSalvar;
  const somenteLeitura = !podeAlterarGeral;
  const avisoAdmin = somenteLeitura && (
    <p className="dica-campo aviso-somente-admin">
      <Icone nome="cadeado" tamanho={14} /> Vale para toda a equipe: somente o administrador altera.
    </p>
  );

  return (
    <form className="form-visita form-config painel-config" onSubmit={salvar} noValidate>
      <fieldset>
        <legend>Tentativas sem sucesso</legend>
        <p className="dica-campo">
          O <LinkNorma id="ANEXO_I">Anexo I (IN SAGICAD/MDS nº 23/2026)</LinkNorma> sugere até 3 tentativas de visita antes de considerar a família não localizada; o
          município define o número. A partir dele, a fila mostra o aviso "Comunicar o RUF".
        </p>
        {avisoAdmin}
        <label className={`campo campo-numero${mostrar && erroTentativas ? ' campo-erro' : ''}`}>
          <span>Comunicar o RUF a partir de *</span>
          <span className="campo-com-sufixo">
            <input
              inputMode="numeric"
              value={tentativas}
              onChange={(e) => setTentativas(e.target.value.replace(/\D/g, '').slice(0, 2))}
              maxLength={2}
              disabled={somenteLeitura}
            />
            <span className="texto-suave">tentativa(s)</span>
          </span>
          {mostrar && erroTentativas && <span className="msg-erro">{erroTentativas}</span>}
        </label>
        <label className={`campo campo-numero campo-desconto${mostrar && erroPontos ? ' campo-erro' : ''}`}>
          <span>Descontar da prioridade *</span>
          <span className="campo-com-sufixo">
            <input
              inputMode="numeric"
              value={pontos}
              onChange={(e) => setPontos(e.target.value.replace(/\D/g, '').slice(0, 2))}
              maxLength={2}
              disabled={somenteLeitura}
            />
            <span className="texto-suave">pontos por tentativa</span>
          </span>
          {mostrar && erroPontos && <span className="msg-erro">{erroPontos}</span>}
        </label>
        <p className="dica-campo">
          Cada tentativa sem sucesso desce a família na fila (contam até {MAX_TENTATIVAS_DESCONTADAS} tentativas). Ela volta a
          subir com o tempo de espera, 1 ponto por dia, e a Urgência Técnica continua no topo. Com 0, as tentativas não
          mudam a ordem da fila.
        </p>
      </fieldset>

      <fieldset>
        <legend>Entrevistador(a) padrão (item 7 do Formulário de Campo)</legend>
        <p className="dica-campo">
          Opcional e pessoal: cada pessoa da equipe tem o seu. Vem preenchido ao registrar visitas e tentativas e
          nos Formulários de Campo impressos. Pode ser alterado em cada registro.
        </p>
        <CamposEntrevistador
          valor={entrevistador}
          onChange={(m) => setEntrevistador((r) => ({ ...r, ...m }))}
          erros={mostrar ? errosEntrevistador : {}}
        />
      </fieldset>

      <fieldset>
        <legend>Município (item 1.7 do Formulário de Campo)</legend>
        <p className="dica-campo">Sai impresso em todos os Formulários de Campo.</p>
        {avisoAdmin}
        <label className="campo campo-municipio">
          <span>Município/UF</span>
          <input
            value={municipio}
            onChange={(e) => setMunicipio(digitado(e).slice(0, 80))}
            placeholder="Ex.: Belo Horizonte/MG"
            maxLength={80}
            disabled={somenteLeitura}
          />
        </label>
      </fieldset>

      <fieldset>
        <legend>
          Comunicação Oficial (<LinkNorma id="ANEXO_III" />)
        </legend>
        <p className="dica-campo">
          Deixada no domicílio quando o RUF não é localizado, convocando a família ao posto do Cadastro Único.
        </p>
        {avisoAdmin}
        <div className="grade">
          <label className="campo">
            <span>Órgão municipal</span>
            <input
              value={orgao}
              onChange={(e) => setOrgao(digitado(e).slice(0, 120))}
              placeholder="Ex.: Prefeitura Municipal - Secretaria de Assistência Social"
              maxLength={120}
              disabled={somenteLeitura}
            />
          </label>
          <label className="campo">
            <span>Endereço do posto do Cadastro Único</span>
            <textarea
              value={endereco}
              onChange={(e) => setEndereco(digitado(e).slice(0, LIMITE_ENDERECO))}
              maxLength={LIMITE_ENDERECO}
              rows={3}
              placeholder="Rua, número, bairro, horário de atendimento, telefone"
              disabled={somenteLeitura}
            />
          </label>
        </div>
        <button type="button" className="btn btn-pequeno" onClick={previa}>
          <Icone nome="imprimir" tamanho={16} />
          Ver modelo da Comunicação Oficial
        </button>
      </fieldset>

      <div className="acoes-config">
        <span className="texto-suave">
          {podeAlterarGeral
            ? 'As configurações gerais valem para toda a equipe; o entrevistador padrão é só seu.'
            : 'O entrevistador padrão é só seu: não muda o dos colegas.'}
        </span>
        <button type="submit" className="btn btn-primario" disabled={salvando}>
          <Icone nome="check" tamanho={16} />
          {salvando ? 'Salvando...' : 'Salvar configurações'}
        </button>
      </div>
    </form>
  );
}
