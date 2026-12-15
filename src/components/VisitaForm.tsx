import { useId, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  BENEFICIOS_SUGERIDOS,
  CONDICOES,
  MOTIVOS,
  STATUS_BENEFICIO,
} from '../constants';
import type {
  CondicaoPrioritaria,
  MotivoVisita,
  Regiao,
  StatusBeneficio,
  StatusVisita,
  Visita,
  VisitaDados,
} from '../types';
import { formatarCPF, somenteDigitos, validarCPF } from '../utils/cpf';
import { brParaISO, hojeISO, isoParaBR, mascaraData } from '../utils/date';
import { bairrosDasRegioes, encontrarRegiao, mesmoBairro } from '../utils/regioes';
import { detalharScore, nivelPorScore } from '../utils/score';
import { BadgePrioridade } from './Badges';
import { Icone } from './Icone';
import { Modal } from './Modal';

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

type Erros = Partial<Record<'data' | 'nome' | 'cpf' | 'rua' | 'numero' | 'bairro' | 'motivo' | 'statusBeneficio', string>>;

export function VisitaForm({ modo, inicial, visitas, regioes, onSalvar, onFechar, onAbrirExistente }: Props) {
  const uid = useId();
  const [data, setData] = useState(isoParaBR(inicial?.dataSolicitacao ?? hojeISO()));
  const [nome, setNome] = useState(inicial?.nome ?? '');
  const [cpf, setCpf] = useState(formatarCPF(inicial?.cpf ?? ''));
  const [rua, setRua] = useState(inicial?.rua ?? '');
  const [numero, setNumero] = useState(inicial?.numero ?? '');
  const [complemento, setComplemento] = useState(inicial?.complemento ?? '');
  const [bairro, setBairro] = useState(inicial?.bairro ?? '');
  const [referencia, setReferencia] = useState(inicial?.referencia ?? '');
  const [motivo, setMotivo] = useState<MotivoVisita | ''>(inicial?.motivo ?? '');
  const [condicoes, setCondicoes] = useState<CondicaoPrioritaria[]>(inicial?.condicoes ?? []);
  const [beneficio, setBeneficio] = useState(inicial?.beneficio ?? '');
  const [statusBeneficio, setStatusBeneficio] = useState<StatusBeneficio | ''>(inicial?.statusBeneficio ?? '');
  // A situação não é editada aqui: muda por Regularizar, Tirar da rota ou exportação de roteiro.
  const status: StatusVisita = modo === 'reabrir' ? 'PENDENTE' : inicial?.status ?? 'PENDENTE';
  const [tentouSalvar, setTentouSalvar] = useState(false);

  const sugestoesBairro = useMemo(() => bairrosDasRegioes(regioes), [regioes]);
  const regiaoDoBairro = bairro.trim() ? encontrarRegiao(bairro, regioes) : null;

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
    const d = detalharScore({ dataSolicitacao: iso, motivo, statusBeneficio, condicoes });
    return { detalhe: d, nivel: nivelPorScore(d.total) };
  }, [data, motivo, statusBeneficio, condicoes]);

  function validar(): Erros {
    const e: Erros = {};
    const iso = brParaISO(data);
    if (!iso) e.data = 'Informe uma data válida no formato DD/MM/AAAA.';
    else if (iso > hojeISO()) e.data = 'A data da solicitação não pode ser futura.';
    if (nome.trim().split(/\s+/).length < 2) e.nome = 'Informe o nome completo (nome e sobrenome).';
    if (!validarCPF(cpf)) e.cpf = 'CPF inválido. Confira os números digitados.';
    else if (duplicado) e.cpf = `Já existe solicitação ${duplicado.status === 'EM_ROTA' ? 'em rota' : 'pendente'} para este CPF (${duplicado.nome}).`;
    if (!rua.trim()) e.rua = 'Informe a rua ou logradouro.';
    if (!numero.trim()) e.numero = 'Informe o número (ou S/N).';
    if (!bairro.trim()) e.bairro = 'Informe o bairro.';
    if (!motivo) e.motivo = 'Selecione o motivo da visita.';
    if (!statusBeneficio) e.statusBeneficio = 'Selecione o status do benefício.';
    return e;
  }

  const errosAtuais: Erros = tentouSalvar ? validar() : {};

  function enviar(ev: FormEvent) {
    ev.preventDefault();
    setTentouSalvar(true);
    if (Object.keys(validar()).length > 0) {
      // Aguarda a renderização das mensagens para focar o primeiro campo com erro.
      requestAnimationFrame(() => {
        document.querySelector<HTMLElement>('.form-visita .campo-erro input, .form-visita .campo-erro select')?.focus();
      });
      return;
    }
    onSalvar({
      dataSolicitacao: brParaISO(data)!,
      nome: nome.trim().replace(/\s+/g, ' '),
      cpf: cpfDigitos,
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
      status,
    });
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
            <label className={`${classeCampo('bairro')} span-2`}>
              <span>Bairro *</span>
              <input
                value={bairro}
                onChange={(e) => setBairro(e.target.value)}
                list={`${uid}-bairros`}
                autoComplete="off"
                placeholder="Comece a digitar para ver sugestões"
              />
              <datalist id={`${uid}-bairros`}>
                {sugestoesBairro.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
              {msgErro('bairro') ??
                (bairro.trim() &&
                  (regiaoDoBairro ? (
                    <span className="msg-ok">{regiaoDoBairro.nome}</span>
                  ) : (
                    <span className="msg-aviso">Bairro sem região vinculada (configure em "Regiões").</span>
                  )))}
            </label>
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
              <select value={motivo} onChange={(e) => setMotivo(e.target.value as MotivoVisita)}>
                <option value="">Selecione...</option>
                {MOTIVOS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
              {msgErro('motivo')}
            </label>
            <label className={classeCampo('statusBeneficio')}>
              <span>Status do benefício *</span>
              <select value={statusBeneficio} onChange={(e) => setStatusBeneficio(e.target.value as StatusBeneficio)}>
                <option value="">Selecione...</option>
                {STATUS_BENEFICIO.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              {msgErro('statusBeneficio')}
            </label>
            <label className="campo">
              <span>Benefício que possui</span>
              <input
                value={statusBeneficio === 'SEM_BENEFICIO' ? '' : beneficio}
                onChange={(e) => setBeneficio(e.target.value)}
                list={`${uid}-beneficios`}
                disabled={statusBeneficio === 'SEM_BENEFICIO'}
                placeholder={statusBeneficio === 'SEM_BENEFICIO' ? 'Não possui' : 'Ex.: Bolsa Família'}
              />
              <datalist id={`${uid}-beneficios`}>
                {BENEFICIOS_SUGERIDOS.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </label>
          </div>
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
        </fieldset>
      </form>
    </Modal>
  );
}
