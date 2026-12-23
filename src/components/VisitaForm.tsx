import { useId, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api } from '../api/cliente';
import type { ConsultaCecad } from '../api/tipos';
import {
  BENEFICIOS_SUGERIDOS,
  CONDICOES,
  FIM_SUSPENSAO_BPC,
  MOTIVOS,
  SITUACOES_DISPENSA,
  STATUS_BENEFICIO,
  TIPOS_CADASTRO,
} from '../constants';
import type {
  CondicaoPrioritaria,
  MotivoVisita,
  Regiao,
  SituacaoDispensa,
  StatusBeneficio,
  StatusVisita,
  TipoCadastro,
  Visita,
  VisitaDados,
} from '../types';
import { LIMITE_OBSERVACOES, MAX_TELEFONES } from '../types';
import type { PreenchimentoCecad } from '../utils/cecad';
import { mesReferencia, preencherComCecad } from '../utils/cecad';
import { formatarCep } from '../utils/cep';
import { formatarCPF, somenteDigitos, validarCPF } from '../utils/cpf';
import { formatarTelefone, validarTelefone } from '../utils/telefone';
import { brParaISO, hojeISO, isoParaBR } from '../utils/date';
import { bairrosDasRegioes, encontrarRegiao, mesmoBairro } from '../utils/regioes';
import { digitado, maiusculoSemAcento } from '../utils/texto';
import { LIMITE_TIPO_LOGRADOURO, logradouro, separarTipoLogradouro, TIPOS_LOGRADOURO } from '../utils/endereco';
import { agruparRuas, cepDaRua, chaveEndereco } from '../utils/ruas';
import type { RuaConhecida } from '../utils/ruas';
import { CampoData } from './CampoData';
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
  /** Desconto por tentativa sem sucesso (Configurações), para a prévia bater com a fila. */
  pontosPorTentativa?: number;
  /** Ruas da base do CECAD, para sugerir junto com as das solicitações. */
  ruasCecad?: RuaConhecida[];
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
    | 'ultimaAtualizacao'
    | 'codigoFamiliar'
    | 'cep',
    string
  >
>;

/** Resultado da consulta do CPF na base do CECAD, mostrado abaixo da identificação. */
type AvisoCecad =
  | { tipo: 'preenchido'; referencia: string; semEndereco: boolean }
  | { tipo: 'nao-encontrado'; referencia: string }
  | { tipo: 'nada-novo'; referencia: string }
  | { tipo: 'sem-base' }
  | { tipo: 'erro' };

/** O que a base do CECAD preencheu, para desfazer se o CPF for trocado. */
interface PreenchimentoFeito {
  cpf: string;
  dados: PreenchimentoCecad;
  condicoesIncluidas: CondicaoPrioritaria[];
  /** Data que estava no campo quando a do CECAD (mais recente) entrou no lugar. */
  ultimaAtualizacaoAnterior: string;
}

const deReferencia = (iso: string) => (iso ? ` (referência ${mesReferencia(iso)})` : '');

const OPCOES_DISPENSA = [{ value: '', label: 'Nenhuma' }, ...SITUACOES_DISPENSA];
const SUGESTOES_TIPO_LOGRADOURO = TIPOS_LOGRADOURO.map((t) => ({ value: t }));
const SEM_RUAS: RuaConhecida[] = [];

export function VisitaForm({
  modo,
  inicial,
  visitas,
  regioes,
  pontosPorTentativa,
  ruasCecad = SEM_RUAS,
  onSalvar,
  onFechar,
  onIncluirBairro,
  onAbrirExistente,
}: Props) {
  const uid = useId();
  // Em branco na solicitação nova: quem cadastra informa a data (não assume que o pedido foi feito hoje).
  const [data, setData] = useState(inicial ? isoParaBR(inicial.dataSolicitacao) : '');
  // Textos em maiúsculas e sem acentos (padrão do Cadastro Único); os de solicitações antigas já abrem convertidos.
  const [nome, setNome] = useState(maiusculoSemAcento(inicial?.nome ?? ''));
  const [cpf, setCpf] = useState(formatarCPF(inicial?.cpf ?? ''));
  // Pessoa sem CPF: a solicitação é gravada com o CPF vazio.
  const [semCpf, setSemCpf] = useState(!!inicial && !inicial.cpf);
  // O nº do prontuário saiu do formulário; o das solicitações antigas é mantido ao salvar.
  const prontuario = inicial?.prontuario ?? '';
  const [tipoCadastro, setTipoCadastro] = useState<TipoCadastro | ''>(inicial?.tipoCadastro ?? '');
  const [codigoFamiliar, setCodigoFamiliar] = useState(inicial?.codigoFamiliar ?? '');
  const [cep, setCep] = useState(formatarCep(inicial?.cep ?? ''));
  const [avisoCecad, setAvisoCecad] = useState<AvisoCecad | null>(null);
  const cpfConsultado = useRef(inicial?.cpf ?? '');
  const preenchido = useRef<PreenchimentoFeito | null>(null);
  // Sempre MAX_TELEFONES posições no formulário; só as preenchidas são gravadas.
  const [telefones, setTelefones] = useState(() =>
    Array.from({ length: MAX_TELEFONES }, (_, i) => {
      const t = inicial?.telefones?.[i];
      return { numero: formatarTelefone(t?.numero ?? ''), recado: t?.recado ?? false };
    }),
  );
  // Nas solicitações antigas o tipo veio junto com o nome ("RUA GIRASSOL"): ao abrir, ele vai para o campo dele.
  const [enderecoInicial] = useState(() =>
    inicial?.tipoLogradouro
      ? { tipoLogradouro: inicial.tipoLogradouro, rua: inicial.rua }
      : separarTipoLogradouro(inicial?.rua ?? ''),
  );
  const [tipoLogradouro, setTipoLogradouro] = useState(maiusculoSemAcento(enderecoInicial.tipoLogradouro));
  const [rua, setRua] = useState(maiusculoSemAcento(enderecoInicial.rua));
  const [numero, setNumero] = useState(maiusculoSemAcento(inicial?.numero ?? ''));
  const [complemento, setComplemento] = useState(maiusculoSemAcento(inicial?.complemento ?? ''));
  const [bairro, setBairro] = useState(maiusculoSemAcento(inicial?.bairro ?? ''));
  const [referencia, setReferencia] = useState(maiusculoSemAcento(inicial?.referencia ?? ''));
  // `cep` é o digitado, o gravado ou o da família no CECAD. O que vem da rua é calculado abaixo, sem mexer nele.
  const [cepDigitado, setCepDigitado] = useState(false);
  /** Endereço a que o CEP gravado (ou o da família no CECAD) pertence. */
  const [enderecoDoCep, setEnderecoDoCep] = useState(() => chaveEndereco({ tipoLogradouro, rua, bairro }));
  const [motivo, setMotivo] = useState<MotivoVisita | ''>(inicial?.motivo ?? '');
  const [condicoes, setCondicoes] = useState<CondicaoPrioritaria[]>(inicial?.condicoes ?? []);
  const [beneficio, setBeneficio] = useState(inicial?.beneficio ?? '');
  const [statusBeneficio, setStatusBeneficio] = useState<StatusBeneficio | ''>(inicial?.statusBeneficio ?? '');
  const [ultimaAtualizacao, setUltimaAtualizacao] = useState(
    inicial?.ultimaAtualizacao ? isoParaBR(inicial.ultimaAtualizacao) : '',
  );
  const [dispensa, setDispensa] = useState<SituacaoDispensa | ''>(inicial?.dispensa ?? '');
  const [observacoes, setObservacoes] = useState(maiusculoSemAcento(inicial?.observacoes ?? ''));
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

  // Ruas já usadas nas solicitações e as da base do CECAD, com o CEP de cada uma.
  const ruas = useMemo(() => agruparRuas([...ruasCecad, ...visitas]), [ruasCecad, visitas]);
  const sugestoesRua = useMemo(
    () =>
      ruas.map((r) => ({
        id: chaveEndereco(r),
        value: r.rua,
        rotulo: logradouro(r),
        detalhe: [r.bairro, r.cep && `CEP ${formatarCep(r.cep)}`].filter(Boolean).join(' · '),
      })),
    [ruas],
  );
  const cepConhecido = useMemo(() => cepDaRua(ruas, { tipoLogradouro, rua, bairro }), [ruas, tipoLogradouro, rua, bairro]);
  const mudouEndereco = chaveEndereco({ tipoLogradouro, rua, bairro }) !== enderecoDoCep;
  // O CEP digitado nunca é trocado; o gravado só dá lugar ao da rua quando o endereço muda.
  const cepAutomatico = !cepDigitado && (!cep || mudouEndereco) ? formatarCep(cepConhecido) : '';
  const cepAtual = cepAutomatico || cep;

  const cpfDigitos = semCpf ? '' : somenteDigitos(cpf);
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

  // Prévia da prioridade enquanto o técnico preenche (na edição, com o desconto das tentativas já feitas).
  const tentativas = inicial?.tentativas;
  const previa = useMemo(() => {
    const iso = brParaISO(data);
    if (!iso || !motivo || !statusBeneficio) return null;
    const d = detalharScore(
      {
        dataSolicitacao: iso,
        motivo,
        statusBeneficio,
        condicoes,
        ultimaAtualizacao: brParaISO(ultimaAtualizacao) ?? '',
        tentativas,
      },
      undefined,
      pontosPorTentativa,
    );
    return { detalhe: d, nivel: nivelPorScore(d.total) };
  }, [data, motivo, statusBeneficio, condicoes, ultimaAtualizacao, tentativas, pontosPorTentativa]);

  function validar(): Erros {
    const e: Erros = {};
    const iso = brParaISO(data);
    if (!data) e.data = 'Informe a data da solicitação.';
    else if (!iso) e.data = 'Informe uma data válida no formato DD/MM/AAAA.';
    else if (iso > hojeISO()) e.data = 'A data da solicitação não pode ser futura.';
    if (nome.trim().split(/\s+/).length < 2) e.nome = 'Informe o nome completo (nome e sobrenome).';
    if (semCpf) {
      // Sem CPF não há o que conferir.
    } else if (!validarCPF(cpf)) e.cpf = 'CPF inválido. Confira os números digitados. Se a pessoa não tem CPF, marque "Não tem CPF".';
    else if (duplicado) e.cpf = `Já existe solicitação ${duplicado.status === 'EM_ROTA' ? 'em rota' : 'pendente'} para este CPF (${duplicado.nome}).`;
    telefones.forEach((t, i) => {
      if (somenteDigitos(t.numero) && !validarTelefone(t.numero)) {
        e[`telefone${i}` as 'telefone0' | 'telefone1'] = 'Telefone incompleto: informe DDD + número.';
      }
    });
    if (!rua.trim()) e.rua = 'Informe o nome da rua ou logradouro.';
    if (!numero.trim()) e.numero = 'Informe o número (ou S/N).';
    if (!bairro.trim()) e.bairro = 'Informe o bairro.';
    if (cepAtual && somenteDigitos(cepAtual).length !== 8) e.cep = 'CEP incompleto: são 8 números.';
    if (codigoFamiliar && !/^\d{1,11}$/.test(codigoFamiliar)) e.codigoFamiliar = 'Use só números (até 11).';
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
      tipoCadastro,
      // O código familiar tem 11 dígitos; quem digita costuma omitir os zeros à esquerda.
      codigoFamiliar: codigoFamiliar ? codigoFamiliar.padStart(11, '0') : '',
      telefones: telefones
        .map((t) => ({ numero: somenteDigitos(t.numero), recado: t.recado }))
        .filter((t) => t.numero),
      tipoLogradouro: tipoLogradouro.trim().replace(/\s+/g, ' '),
      rua: rua.trim(),
      numero: numero.trim(),
      complemento: complemento.trim(),
      // Usa a grafia cadastrada na região quando o bairro digitado corresponde a um existente.
      bairro: maiusculoSemAcento(sugestoesBairro.find((b) => mesmoBairro(b, bairro)) ?? bairro.trim().replace(/\s+/g, ' ')),
      referencia: referencia.trim(),
      cep: somenteDigitos(cepAtual),
      motivo: motivo as MotivoVisita,
      condicoes: CONDICOES.map((c) => c.value).filter((c) => condicoes.includes(c)),
      beneficio: statusBeneficio === 'SEM_BENEFICIO' ? '' : beneficio.trim(),
      statusBeneficio: statusBeneficio as StatusBeneficio,
      ultimaAtualizacao: brParaISO(ultimaAtualizacao) ?? '',
      dispensa,
      observacoes: observacoes.trim(),
      status,
    });
  }

  /** Tira do formulário o que a base do CECAD preencheu e ninguém alterou depois (o CPF foi trocado). */
  function desfazerPreenchimento() {
    const p = preenchido.current;
    if (!p) return;
    preenchido.current = null;
    const d = p.dados;
    const limpar = (valor: string) => (atual: string) => (valor && atual === valor ? '' : atual);
    setNome(limpar(d.nome));
    setCodigoFamiliar(limpar(d.codigoFamiliar));
    setTipoLogradouro(limpar(d.tipoLogradouro));
    setRua(limpar(d.rua));
    setNumero(limpar(d.numero));
    setComplemento(limpar(d.complemento));
    setBairro(limpar(d.bairro));
    setReferencia(limpar(d.referencia));
    setCep(limpar(formatarCep(d.cep)));
    const dataPreenchida = d.ultimaAtualizacao ? isoParaBR(d.ultimaAtualizacao) : '';
    setUltimaAtualizacao((atual) => (dataPreenchida && atual === dataPreenchida ? p.ultimaAtualizacaoAnterior : atual));
    setBeneficio(limpar(d.beneficio));
    setTelefones((atual) =>
      atual.map((t, i) => {
        const o = d.telefones[i];
        return o && somenteDigitos(t.numero) === o.numero && t.recado === o.recado ? { numero: '', recado: false } : t;
      }),
    );
    setCondicoes((atual) => atual.filter((c) => !p.condicoesIncluidas.includes(c)));
  }

  /**
   * Preenche os campos ainda vazios com os dados da base do CECAD (o que já foi digitado não muda). A data da última
   * atualização cadastral também é trocada quando a do CECAD é mais recente. `manual`: pedido pelo botão (edição).
   */
  async function consultarCecad(cpfBusca: string, manual = false) {
    let r: ConsultaCecad;
    try {
      r = await api<ConsultaCecad>('GET', `/api/cecad/${cpfBusca}`);
    } catch {
      if (cpfConsultado.current === cpfBusca) setAvisoCecad({ tipo: 'erro' });
      return;
    }
    if (cpfConsultado.current !== cpfBusca) return;
    if (!r.situacao) {
      if (manual) setAvisoCecad({ tipo: 'sem-base' });
      return;
    }
    if (!r.pessoa) {
      setAvisoCecad({ tipo: 'nao-encontrado', referencia: r.situacao.referencia });
      return;
    }
    const d = preencherComCecad(r.pessoa, r.familia, new Date());
    const novaData = d.ultimaAtualizacao ? isoParaBR(d.ultimaAtualizacao) : '';
    const dataMaisNova = (atual: string) => {
      if (!novaData) return false;
      if (!atual.trim()) return true;
      const iso = brParaISO(atual);
      return !!iso && d.ultimaAtualizacao > iso;
    };
    // O que vai mudar, com os valores da tela agora (no cadastro novo, quase tudo; na edição, talvez nada).
    const vazioComDado = (atual: string, valor: string) => !atual.trim() && !!valor;
    const vaiMudar =
      vazioComDado(nome, d.nome) ||
      vazioComDado(codigoFamiliar, d.codigoFamiliar) ||
      vazioComDado(tipoLogradouro, d.tipoLogradouro) ||
      vazioComDado(rua, d.rua) ||
      vazioComDado(numero, d.numero) ||
      vazioComDado(complemento, d.complemento) ||
      vazioComDado(bairro, d.bairro) ||
      vazioComDado(referencia, d.referencia) ||
      vazioComDado(cep, d.cep) ||
      dataMaisNova(ultimaAtualizacao) ||
      (statusBeneficio !== 'SEM_BENEFICIO' && vazioComDado(beneficio, d.beneficio)) ||
      (d.telefones.length > 0 && !telefones.some((t) => somenteDigitos(t.numero))) ||
      d.condicoes.some((c) => !condicoes.includes(c));
    if (!vaiMudar) {
      setAvisoCecad({ tipo: 'nada-novo', referencia: r.situacao.referencia });
      return;
    }
    const encher = (valor: string) => (atual: string) => (atual.trim() ? atual : valor);
    setNome(encher(d.nome));
    setCodigoFamiliar(encher(d.codigoFamiliar));
    setTipoLogradouro(encher(d.tipoLogradouro));
    setRua(encher(d.rua));
    setNumero(encher(d.numero));
    setComplemento(encher(d.complemento));
    setBairro(encher(d.bairro));
    setReferencia(encher(d.referencia));
    setCep(encher(formatarCep(d.cep)));
    if (!cep && d.cep) setEnderecoDoCep(chaveEndereco(d));
    setUltimaAtualizacao((atual) => (dataMaisNova(atual) ? novaData : atual));
    if (statusBeneficio !== 'SEM_BENEFICIO') setBeneficio(encher(d.beneficio));
    if (d.telefones.length > 0) {
      setTelefones((atual) =>
        atual.some((t) => somenteDigitos(t.numero))
          ? atual
          : atual.map((_, i) => {
              const t = d.telefones[i];
              return t ? { numero: formatarTelefone(t.numero), recado: t.recado } : { numero: '', recado: false };
            }),
      );
    }
    setCondicoes((atual) => [...atual, ...d.condicoes.filter((c) => !atual.includes(c))]);
    preenchido.current = {
      cpf: cpfBusca,
      dados: d,
      condicoesIncluidas: d.condicoes.filter((c) => !condicoes.includes(c)),
      ultimaAtualizacaoAnterior: ultimaAtualizacao,
    };
    setAvisoCecad({ tipo: 'preenchido', referencia: r.situacao.referencia, semEndereco: !r.familia });
  }

  function mudarCpf(valor: string) {
    const formatado = formatarCPF(valor);
    setCpf(formatado);
    const digitos = somenteDigitos(formatado);
    if (digitos === cpfConsultado.current) return;
    cpfConsultado.current = digitos;
    if (preenchido.current && preenchido.current.cpf !== digitos) desfazerPreenchimento();
    setAvisoCecad(null);
    // Só no cadastro novo, e não para quem já tem solicitação (o aviso abaixo sugere abrir a existente).
    if (modo === 'novo' && digitos.length === 11 && validarCPF(digitos) && !buscarPorCpf(visitas, digitos)) {
      void consultarCecad(digitos);
    }
  }

  function alternarSemCpf(marcado: boolean) {
    setSemCpf(marcado);
    if (!marcado) return;
    setCpf('');
    cpfConsultado.current = '';
    if (preenchido.current) desfazerPreenchimento();
    setAvisoCecad(null);
  }

  function mudarRua(valor: string) {
    setRua(valor);
    // CEP apagado à mão: com outra rua, volta a ser preenchido.
    if (!cep) setCepDigitado(false);
  }

  /** Rua escolhida na lista: preenche também o tipo e o bairro dela (e, com eles, o CEP). */
  function escolherRua(id: string | undefined) {
    const r = ruas.find((x) => chaveEndereco(x) === id);
    if (!r) return;
    if (r.tipoLogradouro) setTipoLogradouro(r.tipoLogradouro);
    if (r.bairro) setBairro(r.bairro);
    mudarRua(r.rua);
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
            <div className={classeCampo('cpf')}>
              <label htmlFor={`${uid}-cpf`}>CPF{semCpf ? '' : ' *'}</label>
              <input
                id={`${uid}-cpf`}
                inputMode="numeric"
                placeholder={semCpf ? 'Não tem CPF' : '000.000.000-00'}
                value={cpf}
                onChange={(e) => mudarCpf(e.target.value)}
                maxLength={14}
                disabled={semCpf}
                autoFocus
              />
              <label className="check-sem-cpf">
                <input type="checkbox" checked={semCpf} onChange={(e) => alternarSemCpf(e.target.checked)} />
                <span>Não tem CPF</span>
              </label>
              {msgErro('cpf') ??
                (semCpf ? (
                  <span className="texto-suave dica-sem-cpf">Sem CPF, a base do CECAD não é consultada.</span>
                ) : (
                  cpfDigitos.length === 11 &&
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
                  ))
                ))}
            </div>
            <label className={`${classeCampo('nome')} span-2`}>
              <span>Nome completo *</span>
              <input value={nome} onChange={(e) => setNome(digitado(e))} autoComplete="off" />
              {msgErro('nome')}
            </label>
            <div className={classeCampo('data')}>
              <label htmlFor={`${uid}-data`}>Data da solicitação *</label>
              <CampoData id={`${uid}-data`} value={data} onChange={setData} maximo={hojeISO()} />
              {msgErro('data')}
            </div>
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
                    este CPF: <strong>{existente.nome}</strong>, {logradouro(existente)}, {existente.numero} · {existente.bairro},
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
          {avisoCecad?.tipo === 'preenchido' && (
            <div className="aviso-cecad" role="status">
              <Icone nome="check" tamanho={20} />
              <p>
                Dados preenchidos com a <strong>base do CECAD</strong>
                {deReferencia(avisoCecad.referencia)}. Confira com a família: o cadastro pode ter mudado depois da
                extração.
                {avisoCecad.semEndereco && ' A família desta pessoa não estava na planilha carregada: preencha o endereço.'}
              </p>
            </div>
          )}
          {avisoCecad?.tipo === 'nao-encontrado' && (
            <p className="dica-cecad">CPF não encontrado na base do CECAD{deReferencia(avisoCecad.referencia)}.</p>
          )}
          {modo !== 'novo' && cpfDigitos.length === 11 && validarCPF(cpfDigitos) && avisoCecad?.tipo !== 'preenchido' && (
            <div className="completar-cecad">
              <button type="button" className="btn btn-pequeno" onClick={() => void consultarCecad(cpfDigitos, true)}>
                <Icone nome="download" tamanho={16} /> Completar com a base do CECAD
              </button>
              <span className="dica-campo">
                Preenche os campos vazios e atualiza a data da última atualização cadastral, se a do CECAD for mais recente.
              </span>
            </div>
          )}
          {avisoCecad?.tipo === 'nada-novo' && (
            <p className="dica-cecad">
              Nada a completar com a base do CECAD{deReferencia(avisoCecad.referencia)}: os campos já estão preenchidos.
            </p>
          )}
          {avisoCecad?.tipo === 'sem-base' && (
            <p className="dica-cecad">Nenhuma base do CECAD carregada (o administrador carrega na aba Administração).</p>
          )}
          {avisoCecad?.tipo === 'erro' && (
            <p className="dica-cecad">Não foi possível consultar a base do CECAD agora: preencha os dados à mão.</p>
          )}
          <div className="grade grade-contato">
            <div className="campo">
              <span>Tipo de cadastro</span>
              <Select
                value={tipoCadastro}
                onChange={(v) => setTipoCadastro(v as TipoCadastro | '')}
                opcoes={[{ value: '', label: 'Não informado' }, ...TIPOS_CADASTRO]}
                aria-label="Tipo de cadastro"
              />
            </div>
            <label className={classeCampo('codigoFamiliar')}>
              <span>Código familiar</span>
              <input
                inputMode="numeric"
                value={codigoFamiliar}
                onChange={(e) => setCodigoFamiliar(somenteDigitos(e.target.value).slice(0, 11))}
                placeholder="Opcional"
                maxLength={11}
                autoComplete="off"
              />
              {msgErro('codigoFamiliar')}
            </label>
          </div>
          <div className="grade grade-telefones">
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
            <div className="campo">
              <label htmlFor={`${uid}-tipo-logradouro`}>Tipo de logradouro</label>
              <Autocompletar
                id={`${uid}-tipo-logradouro`}
                value={tipoLogradouro}
                onChange={(v) => setTipoLogradouro(maiusculoSemAcento(v).slice(0, LIMITE_TIPO_LOGRADOURO))}
                maiusculo
                sugestoes={SUGESTOES_TIPO_LOGRADOURO}
                placeholder="Ex.: RUA, AVENIDA"
              />
            </div>
            <div className={`${classeCampo('rua')} span-2`}>
              <label htmlFor={`${uid}-rua`}>Nome da rua / logradouro *</label>
              <Autocompletar
                id={`${uid}-rua`}
                value={rua}
                onChange={mudarRua}
                onEscolher={(s) => escolherRua(s.id)}
                maiusculo
                limite={30}
                sugestoes={sugestoesRua}
                placeholder="Comece a digitar para ver sugestões"
              />
              {msgErro('rua')}
            </div>
            <label className={classeCampo('numero')}>
              <span>Número *</span>
              <input value={numero} onChange={(e) => setNumero(digitado(e))} placeholder="ou S/N" />
              {msgErro('numero')}
            </label>
            <label className="campo span-2">
              <span>Complemento</span>
              <input value={complemento} onChange={(e) => setComplemento(digitado(e))} placeholder="Opcional" />
            </label>
            <div className={`${classeCampo('bairro')} span-2`}>
              <label htmlFor={`${uid}-bairro`}>Bairro *</label>
              <Autocompletar
                id={`${uid}-bairro`}
                value={bairro}
                onChange={(v) => setBairro(maiusculoSemAcento(v))}
                maiusculo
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
            <label className={classeCampo('cep')}>
              <span>CEP</span>
              <input
                inputMode="numeric"
                placeholder="00000-000"
                value={cepAtual}
                onChange={(e) => {
                  setCep(formatarCep(e.target.value));
                  setCepDigitado(true);
                }}
                maxLength={9}
              />
              {msgErro('cep') ??
                (cepAutomatico ? (
                  <span className="msg-ok">Preenchido pela rua</span>
                ) : (
                  cep && !cepDigitado && mudouEndereco && <span className="msg-aviso">O endereço mudou: confira o CEP.</span>
                ))}
            </label>
            <label className="campo span-3">
              <span>Ponto de referência</span>
              <input value={referencia} onChange={(e) => setReferencia(digitado(e))} placeholder="Opcional" />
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
            <div className={`${classeCampo('ultimaAtualizacao')} campo-data`}>
              <label htmlFor={`${uid}-atualizacao`}>Última atualização cadastral</label>
              <CampoData id={`${uid}-atualizacao`} value={ultimaAtualizacao} onChange={setUltimaAtualizacao} maximo={hojeISO()} />
              {errosAtuais.ultimaAtualizacao ? (
                msgErro('ultimaAtualizacao')
              ) : (
                <span className="dica-campo">Opcional. Cada mês sem atualizar soma 1 ponto.</span>
              )}
            </div>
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

        <fieldset>
          <legend>Observações</legend>
          <p className="dica-campo">Opcional. Ex.: vai solicitar BPC, melhor horário para encontrar a família.</p>
          <textarea
            value={observacoes}
            onChange={(e) => setObservacoes(digitado(e).slice(0, LIMITE_OBSERVACOES))}
            maxLength={LIMITE_OBSERVACOES}
            rows={3}
            aria-label="Observações"
          />
          <div className="rodape-campo">
            <span />
            <span className="contador-caracteres">
              {observacoes.length}/{LIMITE_OBSERVACOES}
            </span>
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}
