import { useId, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  BENEFICIOS_SUGERIDOS,
  CONDICOES,
  FIM_SUSPENSAO_BPC,
  MOTIVOS,
  SITUACOES_DISPENSA,
  STATUS_BENEFICIO,
} from '../constants';
import type {
  CondicaoPrioritaria,
  MotivoVisita,
  Regiao,
  SituacaoDispensa,
  StatusBeneficio,
  StatusVisita,
  Visita,
  VisitaDados,
} from '../types';
import { MAX_TELEFONES } from '../types';
import { formatarCPF, somenteDigitos, validarCPF } from '../utils/cpf';
import { formatarTelefone, validarTelefone } from '../utils/telefone';
import { brParaISO, hojeISO, isoParaBR, mascaraData } from '../utils/date';
import { bairrosDasRegioes, encontrarRegiao, mesmoBairro } from '../utils/regioes';
import { detalharScore, nivelPorScore } from '../utils/score';
import { BadgePrioridade } from './Badges';
import { Icone } from './Icone';
import { Autocompletar } from './Autocompletar';
import { LinkNorma } from './LinkNorma';
import { Modal } from './Modal';
import { Select } from './Select';

/**
 * novo: cadastro na fila · editar: alteração de uma solicitação existente ·
 * reabrir: revisão de uma visita já realizada que volta para a fila como Pendente.
 */
export type ModoFormulario = 'novo' | 'editar' | 'reabrir';

const TITULOS: Record<ModoFormulario, string> = {
  novo: 'Nova solicitação de visita',
  editar: 'Editar solicitação de visita',
  reabrir: 'Voltar para a fila',
};

const BOTAO_SALVAR: Record<ModoFormulario, string> = {
  novo: 'Cadastrar na fila',
  editar: 'Salvar alterações',
  reabrir: 'Confirmar e voltar para a fila',
};

interface Props {
  modo: ModoFormulario;
  inicial?: Visita;
  visitas: Visita[];
  regioes: Regiao[];
  onSalvar: (dados: VisitaDados) => void;
  onFechar: () => void;
  /** Inclui um bairro digitado (ainda sem região) numa região existente. */
  onIncluirBairro: (regiaoId: string, bairro: string) => void;
  /** Troca este formulário pelo da solicitação que já existe para o CPF digitado. */
  onAbrirExistente: (visita: Visita, modo: Exclude<ModoFormulario, 'novo'>) => void;
}

/** Solicitação ativa (Pendente/Em Rota) primeiro; se não houver, a visitada mais recente. */
function buscarPorCpf(visitas: Visita[], cpf: string, ignorarId?: string): Visita | null {
  const doCpf = visitas.filter((v) => v.cpf === cpf && v.id !== ignorarId);
  const ativa = doCpf.find((v) => v.status !== 'VISITADO');
  if (ativa) return ativa;
  return (
    doCpf.sort((a, b) =>
      (b.regularizacao?.dataVisita ?? '').localeCompare(a.regularizacao?.dataVisita ?? ''),
    )[0] ?? null
  );
}

type Erros = Partial<
  Record<
    | 'data'
    | 'nome'
    | 'cpf'
    | 'telefone0'
    | 'telefone1'
    | 'rua'
    | 'numero'
    | 'bairro'
    | 'motivo'
    | 'statusBeneficio'
    | 'ultimaAtualizacao',
    string
  >
>;

const OPCOES_DISPENSA = [{ value: '', label: 'Nenhuma' }, ...SITUACOES_DISPENSA];

export function VisitaForm({ modo, inicial, visitas, regioes, onSalvar, onFechar, onIncluirBairro, onAbrirExistente }: Props) {
  const uid = useId();
  const [data, setData] = useState(isoParaBR(inicial?.dataSolicitacao ?? hojeISO()));
  const [nome, setNome] = useState(inicial?.nome ?? '');
  const [cpf, setCpf] = useState(formatarCPF(inicial?.cpf ?? ''));
  const [prontuario, setProntuario] = useState(inicial?.prontuario ?? '');
  // Sempre MAX_TELEFONES posições no formulário; só as preenchidas são gravadas.
  const [telefones, setTelefones] = useState(() =>
    Array.from({ length: MAX_TELEFONES }, (_, i) => {
      const t = inicial?.telefones?.[i];
      return { numero: formatarTelefone(t?.numero ?? ''), recado: t?.recado ?? false };
    }),
  );
  const [rua, setRua] = useState(inicial?.rua ?? '');
  const [numero, setNumero] = useState(inicial?.numero ?? '');
  const [complemento, setComplemento] = useState(inicial?.complemento ?? '');
  const [bairro, setBairro] = useState(inicial?.bairro ?? '');
  const [referencia, setReferencia] = useState(inicial?.referencia ?? '');
  const [motivo, setMotivo] = useState<MotivoVisita | ''>(inicial?.motivo ?? '');
  const [condicoes, setCondicoes] = useState<CondicaoPrioritaria[]>(inicial?.condicoes ?? []);
  const [beneficio, setBeneficio] = useState(inicial?.beneficio ?? '');
  const [statusBeneficio, setStatusBeneficio] = useState<StatusBeneficio | ''>(inicial?.statusBeneficio ?? '');
  const [ultimaAtualizacao, setUltimaAtualizacao] = useState(
    inicial?.ultimaAtualizacao ? isoParaBR(inicial.ultimaAtualizacao) : '',
  );
  const [dispensa, setDispensa] = useState<SituacaoDispensa | ''>(inicial?.dispensa ?? '');
  // A situação não é editada aqui: muda por Regularizar, Tirar da rota ou exportação de roteiro.
  const status: StatusVisita = modo === 'reabrir' ? 'PENDENTE' : inicial?.status ?? 'PENDENTE';
  const [tentouSalvar, setTentouSalvar] = useState(false);

  // Mantém na lista um benefício já gravado que não esteja entre os sugeridos (cadastros antigos em texto livre).
  const opcoesBeneficio = useMemo(() => {
    const nomes = [...BENEFICIOS_SUGERIDOS];
    const atual = inicial?.beneficio?.trim();
    if (atual && !nomes.includes(atual)) nomes.push(atual);
    return [{ value: '', label: 'Não informado' }, ...nomes.map((b) => ({ value: b, label: b }))];
  }, [inicial?.beneficio]);

  const sugestoesBairro = useMemo(() => bairrosDasRegioes(regioes), [regioes]);
  const sugestoesComRegiao = useMemo(
    () => sugestoesBairro.map((b) => ({ value: b, detalhe: encontrarRegiao(b, regioes)?.nome })),
    [sugestoesBairro, regioes],
  );
  const bairroLimpo = bairro.trim().replace(/\s+/g, ' ');
  const regiaoDoBairro = bairroLimpo ? encontrarRegiao(bairroLimpo, regioes) : null;

  const cpfDigitos = somenteDigitos(cpf);
  const duplicado = useMemo(() => {
    if (cpfDigitos.length !== 11 || status === 'VISITADO') return null;
    return (
      visitas.find(
        (v) => v.cpf === cpfDigitos && v.id !== inicial?.id && (v.status === 'PENDENTE' || v.status === 'EM_ROTA'),
      ) ?? null
    );
  }, [cpfDigitos, visitas, inicial?.id, status]);

  // No cadastro novo, um CPF que já existe sugere abrir o cadastro existente em vez de duplicar.
  const existente = useMemo(() => {
    if (modo !== 'novo' || cpfDigitos.length !== 11 || !validarCPF(cpfDigitos)) return null;
    return buscarPorCpf(visitas, cpfDigitos);
  }, [modo, cpfDigitos, visitas]);

  // Prévia da prioridade enquanto o técnico preenche.
  const previa = useMemo(() => {
    const iso = brParaISO(data);
    if (!iso || !motivo || !statusBeneficio) return null;
    const d = detalharScore({
      dataSolicitacao: iso,
      motivo,
      statusBeneficio,
      condicoes,
      ultimaAtualizacao: brParaISO(ultimaAtualizacao) ?? '',
    });
    return { detalhe: d, nivel: nivelPorScore(d.total) };
  }, [data, motivo, statusBeneficio, condicoes, ultimaAtualizacao]);

  function validar(): Erros {
    const e: Erros = {};
    const iso = brParaISO(data);
    if (!iso) e.data = 'Informe uma data válida no formato DD/MM/AAAA.';
    else if (iso > hojeISO()) e.data = 'A data da solicitação não pode ser futura.';
    if (nome.trim().split(/\s+/).length < 2) e.nome = 'Informe o nome completo (nome e sobrenome).';
    if (!validarCPF(cpf)) e.cpf = 'CPF inválido. Confira os números digitados.';
    else if (duplicado) e.cpf = `Já existe solicitação ${duplicado.status === 'EM_ROTA' ? 'em rota' : 'pendente'} para este CPF (${duplicado.nome}).`;
    telefones.forEach((t, i) => {
      if (somenteDigitos(t.numero) && !validarTelefone(t.numero)) {
        e[`telefone${i}` as 'telefone0' | 'telefone1'] = 'Telefone incompleto: informe DDD + número.';
      }
    });
    if (!rua.trim()) e.rua = 'Informe a rua ou logradouro.';
    if (!numero.trim()) e.numero = 'Informe o número (ou S/N).';
    if (!bairro.trim()) e.bairro = 'Informe o bairro.';
    if (!motivo) e.motivo = 'Selecione o motivo da visita.';
    if (!statusBeneficio) e.statusBeneficio = 'Selecione o status do benefício.';
    if (ultimaAtualizacao) {
      const ua = brParaISO(ultimaAtualizacao);
      if (!ua) e.ultimaAtualizacao = 'Data inválida (DD/MM/AAAA) ou deixe em branco.';
      else if (ua > hojeISO()) e.ultimaAtualizacao = 'A data não pode ser futura.';
    }
    return e;
  }

  const errosAtuais: Erros = tentouSalvar ? validar() : {};

  function enviar(ev: FormEvent) {
    ev.preventDefault();
    setTentouSalvar(true);
    if (Object.keys(validar()).length > 0) {
      // Aguarda a renderização das mensagens para focar o primeiro campo com erro.
      requestAnimationFrame(() => {
        document.querySelector<HTMLElement>('.form-visita .campo-erro input, .form-visita .campo-erro .select-gatilho')?.focus();
      });
      return;
    }
    onSalvar({
      dataSolicitacao: brParaISO(data)!,
      nome: nome.trim().replace(/\s+/g, ' '),
      cpf: cpfDigitos,
      prontuario: prontuario.trim(),
      telefones: telefones
        .map((t) => ({ numero: somenteDigitos(t.numero), recado: t.recado }))
        .filter((t) => t.numero),
      rua: rua.trim(),
      numero: numero.trim(),
      complemento: complemento.trim(),
      // Usa a grafia cadastrada na região quando o bairro digitado corresponde a um existente.
      bairro: sugestoesBairro.find((b) => mesmoBairro(b, bairro)) ?? bairro.trim().replace(/\s+/g, ' '),
      referencia: referencia.trim(),
      motivo: motivo as MotivoVisita,
      condicoes: CONDICOES.map((c) => c.value).filter((c) => condicoes.includes(c)),
      beneficio: statusBeneficio === 'SEM_BENEFICIO' ? '' : beneficio.trim(),
      statusBeneficio: statusBeneficio as StatusBeneficio,
      ultimaAtualizacao: brParaISO(ultimaAtualizacao) ?? '',
      dispensa,
      status,
    });
  }

  function alterarTelefone(i: number, mudanca: Partial<(typeof telefones)[number]>) {
    setTelefones((atual) => atual.map((t, j) => (j === i ? { ...t, ...mudanca } : t)));
  }

  function alternarCondicao(c: CondicaoPrioritaria) {
    setCondicoes((atual) => (atual.includes(c) ? atual.filter((x) => x !== c) : [...atual, c]));
  }

  const classeCampo = (campo: keyof Erros) => `campo${errosAtuais[campo] ? ' campo-erro' : ''}`;
  const msgErro = (campo: keyof Erros) =>
    errosAtuais[campo] ? <span className="msg-erro">{errosAtuais[campo]}</span> : null;

  return (
    <Modal
      titulo={TITULOS[modo]}
      subtitulo={
        modo === 'reabrir' ? (
          <span className="aviso-reabrir">
            Visita realizada em {inicial?.regularizacao ? isoParaBR(inicial.regularizacao.dataVisita) : '—'}. O registro
            dessa visita fica guardado no histórico.
            Revise os dados se algo mudou; ao confirmar, a solicitação volta para a fila como <strong>Pendente</strong>.
          </span>
        ) : undefined
      }
      onFechar={onFechar}
      largura="grande"
      rodape={
        <>
          <div className="previa-score">
            {previa ? (
              <>
                Prioridade calculada: <BadgePrioridade nivel={previa.nivel} score={previa.detalhe.total} detalhe={previa.detalhe} />
              </>
            ) : (
              <span className="texto-suave">A prioridade aparece ao preencher data, motivo e status do benefício.</span>
            )}
          </div>
          <button type="button" className="btn" onClick={onFechar}>
            Cancelar
          </button>
          <button type="submit" form={`${uid}-form`} className="btn btn-primario">
            {BOTAO_SALVAR[modo]}
          </button>
        </>
      }
    >
      <form id={`${uid}-form`} onSubmit={enviar} noValidate className="form-visita">
        <fieldset>
          <legend>Identificação</legend>
          <div className="grade grade-4">
            <label className={classeCampo('cpf')}>
              <span>CPF *</span>
              <input
                inputMode="numeric"
                placeholder="000.000.000-00"
                value={cpf}
                onChange={(e) => setCpf(formatarCPF(e.target.value))}
                maxLength={14}
                autoFocus
              />
              {msgErro('cpf') ??
                (cpfDigitos.length === 11 &&
                  (validarCPF(cpf) ? (
                    duplicado ? (
                      <span className="msg-erro">CPF já está na fila{existente ? '' : ` (${duplicado.nome})`}.</span>
                    ) : existente ? (
                      <span className="msg-aviso">CPF com visita já realizada</span>
                    ) : (
                      <span className="msg-ok">CPF válido</span>
                    )
                  ) : (
                    <span className="msg-erro">CPF inválido</span>
                  )))}
            </label>
            <label className={`${classeCampo('nome')} span-2`}>
              <span>Nome completo *</span>
              <input value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="off" />
              {msgErro('nome')}
            </label>
            <label className={classeCampo('data')}>
              <span>Data da solicitação *</span>
              <input
                inputMode="numeric"
                placeholder="DD/MM/AAAA"
                value={data}
                onChange={(e) => setData(mascaraData(e.target.value))}
                maxLength={10}
              />
              {msgErro('data')}
            </label>
          </div>
          {existente && (
            <div className="sugestao-cpf" role="status">
              <Icone nome="alerta" tamanho={20} />
              <p>
                {existente.status === 'VISITADO' ? (
                  <>
                    A visita de <strong>{existente.nome}</strong> já foi realizada
                    {existente.regularizacao && <> em {isoParaBR(existente.regularizacao.dataVisita)}</>}. Para uma nova
                    visita, volte o cadastro para a fila: o histórico é mantido e os dados podem ser revisados.
                  </>
                ) : (
                  <>
                    Já existe solicitação <strong>{existente.status === 'EM_ROTA' ? 'em rota' : 'pendente'}</strong> para
                    este CPF: <strong>{existente.nome}</strong>, {existente.rua}, {existente.numero} · {existente.bairro},
                    solicitada em {isoParaBR(existente.dataSolicitacao)}. Edite essa solicitação em vez de cadastrar outra.
                  </>
                )}
              </p>
              <button
                type="button"
                className="btn btn-primario btn-pequeno"
                onClick={() => onAbrirExistente(existente, existente.status === 'VISITADO' ? 'reabrir' : 'editar')}
              >
                {existente.status === 'VISITADO' ? 'Voltar para a fila' : 'Editar solicitação'}
              </button>
            </div>
          )}
          <div className="grade grade-contato">
            <label className="campo">
              <span>Nº do prontuário</span>
              <input
                value={prontuario}
                onChange={(e) => setProntuario(e.target.value)}
                placeholder="Opcional"
                maxLength={30}
                autoComplete="off"
              />
            </label>
            {telefones.map((t, i) => {
              const campo = `telefone${i}` as 'telefone0' | 'telefone1';
              return (
                <div key={i} className={classeCampo(campo)}>
                  <label htmlFor={`${uid}-tel${i}`}>Telefone {i + 1}</label>
                  <div className="linha-telefone">
                    <input
                      id={`${uid}-tel${i}`}
                      type="tel"
                      inputMode="numeric"
                      placeholder="(00) 00000-0000"
                      value={t.numero}
                      onChange={(e) => alterarTelefone(i, { numero: formatarTelefone(e.target.value) })}
                      maxLength={15}
                    />
                    <label className={`check-recado${t.recado ? ' marcado' : ''}`}>
                      <input
                        type="checkbox"
                        checked={t.recado}
                        onChange={(e) => alterarTelefone(i, { recado: e.target.checked })}
                      />
                      <span>É de recado</span>
                    </label>
                  </div>
                  {msgErro(campo)}
                </div>
              );
            })}
          </div>
        </fieldset>

        <fieldset>
          <legend>Endereço</legend>
          <div className="grade grade-4">
            <label className={`${classeCampo('rua')} span-3`}>
              <span>Rua / Logradouro *</span>
              <input value={rua} onChange={(e) => setRua(e.target.value)} />
              {msgErro('rua')}
            </label>
            <label className={classeCampo('numero')}>
              <span>Número *</span>
              <input value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="ou S/N" />
              {msgErro('numero')}
            </label>
            <label className="campo span-2">
              <span>Complemento</span>
              <input value={complemento} onChange={(e) => setComplemento(e.target.value)} placeholder="Opcional" />
            </label>
            <div className={`${classeCampo('bairro')} span-2`}>
              <label htmlFor={`${uid}-bairro`}>Bairro *</label>
              <Autocompletar
                id={`${uid}-bairro`}
                value={bairro}
                onChange={setBairro}
                sugestoes={sugestoesComRegiao}
                placeholder="Comece a digitar para ver sugestões"
              />
              {msgErro('bairro') ??
                (bairroLimpo &&
                  (regiaoDoBairro ? (
                    <span className="msg-ok">{regiaoDoBairro.nome}</span>
                  ) : regioes.length > 0 ? (
                    <div className="incluir-bairro">
                      <span className="msg-aviso">Bairro sem região.</span>
                      <Select
                        compacto
                        value=""
                        placeholder="Incluir na região..."
                        aria-label={`Incluir o bairro ${bairroLimpo} numa região`}
                        opcoes={regioes.map((r) => ({ value: r.id, label: r.nome }))}
                        onChange={(id) => id && onIncluirBairro(id, bairroLimpo)}
                      />
                    </div>
                  ) : (
                    <span className="msg-aviso">Bairro sem região: nenhuma região cadastrada (crie em "Regiões").</span>
                  )))}
            </div>
            <label className="campo span-4">
              <span>Ponto de referência</span>
              <input value={referencia} onChange={(e) => setReferencia(e.target.value)} placeholder="Opcional" />
            </label>
          </div>
        </fieldset>

        <fieldset>
          <legend>Motivo e benefício</legend>
          <div className="grade grade-3">
            <label className={classeCampo('motivo')}>
              <span>Motivo da visita *</span>
              <Select value={motivo} onChange={(v) => setMotivo(v as MotivoVisita)} opcoes={MOTIVOS} />
              {msgErro('motivo')}
            </label>
            <label className={classeCampo('statusBeneficio')}>
              <span>Status do benefício *</span>
              <Select
                value={statusBeneficio}
                onChange={(v) => setStatusBeneficio(v as StatusBeneficio)}
                opcoes={STATUS_BENEFICIO}
              />
              {msgErro('statusBeneficio')}
            </label>
            <label className="campo">
              <span>Benefício que possui</span>
              <Select
                value={statusBeneficio === 'SEM_BENEFICIO' ? '' : beneficio}
                onChange={setBeneficio}
                opcoes={opcoesBeneficio}
                disabled={statusBeneficio === 'SEM_BENEFICIO'}
                placeholder={statusBeneficio === 'SEM_BENEFICIO' ? 'Não possui' : 'Selecione...'}
              />
            </label>
            <label className={`${classeCampo('ultimaAtualizacao')} campo-data`}>
              <span>Última atualização cadastral</span>
              <input
                inputMode="numeric"
                placeholder="DD/MM/AAAA"
                value={ultimaAtualizacao}
                onChange={(e) => setUltimaAtualizacao(mascaraData(e.target.value))}
                maxLength={10}
              />
              {errosAtuais.ultimaAtualizacao ? (
                msgErro('ultimaAtualizacao')
              ) : (
                <span className="dica-campo">Opcional. Cada mês sem atualizar soma 1 ponto.</span>
              )}
            </label>
            <label className="campo span-2">
              <span>
                Situação de dispensa da entrevista em domicílio (<LinkNorma id="IN20">IN 20/2026</LinkNorma>)
              </span>
              <Select value={dispensa} onChange={(v) => setDispensa(v as SituacaoDispensa | '')} opcoes={OPCOES_DISPENSA} />
            </label>
          </div>
          {dispensa && (
            <p className="aviso-norma" role="note">
              <Icone nome="alerta" tamanho={16} />
              <span>
                Nesta situação a entrevista em domicílio é dispensada (<LinkNorma id="IN20" />, art. 1º). A família pode ser
                convocada ao posto ou atendida em mutirão (§ 3º); a visita continua possível se a equipe entender
                necessária.
              </span>
            </p>
          )}
          {motivo === 'BPC_LOAS' && hojeISO() < FIM_SUSPENSAO_BPC && (
            <p className="aviso-norma" role="note">
              <Icone nome="alerta" tamanho={16} />
              <span>
                Pela <LinkNorma id="P1199" />, até {isoParaBR(FIM_SUSPENSAO_BPC)} a entrevista em domicílio não é exigida
                para requerentes e beneficiários do BPC: a família pode ser atendida no posto.
              </span>
            </p>
          )}
        </fieldset>

        <fieldset>
          <legend>Condições prioritárias</legend>
          <div className="lista-checks">
            {CONDICOES.map((c) => (
              <label key={c.value} className={`check-cartao${condicoes.includes(c.value) ? ' marcado' : ''}`}>
                <input type="checkbox" checked={condicoes.includes(c.value)} onChange={() => alternarCondicao(c.value)} />
                <span>{c.label}</span>
                <small>+{c.pontos}</small>
              </label>
            ))}
          </div>
          {condicoes.includes('ZONA_RURAL') && dispensa !== 'DIFICIL_ACESSO' && (
            <p className="aviso-norma" role="note">
              <Icone nome="alerta" tamanho={16} />
              <span>
                Localidade de difícil acesso é hipótese de dispensa da entrevista em domicílio (<LinkNorma id="IN20" />, art. 1º,
                II). Se for o caso, marque a situação de dispensa acima.
              </span>
            </p>
          )}
        </fieldset>
      </form>
    </Modal>
  );
}
