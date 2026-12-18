import { useId } from 'react';
import { ENCAMINHAMENTOS, MOTIVOS_DOMICILIO } from '../constants';
import type { Entrevistador, FormularioCampo, MotivoCadastroDomicilio } from '../types';
import { LIMITE_OUTRO_MOTIVO } from '../types';
import { formatarCPF } from '../utils/cpf';
import type { ErrosFormulario } from '../utils/formularioCampo';
import { alternarEncaminhamento } from '../utils/formularioCampo';
import { formatarTelefone } from '../utils/telefone';
import { digitado } from '../utils/texto';

interface Props {
  valor: FormularioCampo;
  onChange: (f: FormularioCampo) => void;
  erros: ErrosFormulario;
  /** Guardar o item 7 como padrão deste computador ao salvar. */
  lembrar: boolean;
  onLembrar: (lembrar: boolean) => void;
  /** Permite intercalar com os itens 4 e 5: "motivos" = item 2; "encaminhamentos" = itens 6 e 7. */
  parte?: 'motivos' | 'encaminhamentos' | 'tudo';
}

function CampoQual({
  valor,
  onChange,
  erro,
  rotulo,
}: {
  valor: string;
  onChange: (v: string) => void;
  erro?: string;
  rotulo: string;
}) {
  return (
    <label className={`campo campo-outro${erro ? ' campo-erro' : ''}`}>
      <span>{rotulo} *</span>
      <input value={valor} onChange={(e) => onChange(digitado(e).slice(0, LIMITE_OUTRO_MOTIVO))} maxLength={LIMITE_OUTRO_MOTIVO} />
      <div className="rodape-campo">
        {erro ? <span className="msg-erro">{erro}</span> : <span />}
        <span className="contador-caracteres">
          {valor.length}/{LIMITE_OUTRO_MOTIVO}
        </span>
      </div>
    </label>
  );
}

/** Campos do item 7 (identificação do entrevistador social). */
export function CamposEntrevistador({
  valor: r,
  onChange: alterarEntrevistador,
  erros,
}: {
  valor: Entrevistador;
  onChange: (mudanca: Partial<Entrevistador>) => void;
  erros: Partial<Record<keyof Entrevistador, string>>;
}) {
  const campo = (k: keyof Entrevistador, extra = '') => `campo${extra}${erros[k] ? ' campo-erro' : ''}`;
  const erro = (k: keyof Entrevistador) => (erros[k] ? <span className="msg-erro">{erros[k]}</span> : null);
  return (
    <div className="grade grade-4">
      <label className={campo('nome', ' span-2')}>
        <span>Nome *</span>
        <input value={r.nome} onChange={(e) => alterarEntrevistador({ nome: digitado(e) })} autoComplete="off" />
        {erro('nome')}
      </label>
      <label className={campo('cpf')}>
        <span>CPF *</span>
        <input
          inputMode="numeric"
          placeholder="000.000.000-00"
          value={formatarCPF(r.cpf)}
          onChange={(e) => alterarEntrevistador({ cpf: formatarCPF(e.target.value) })}
          maxLength={14}
        />
        {erro('cpf')}
      </label>
      <label className={campo('telefone')}>
        <span>Telefone institucional *</span>
        <input
          type="tel"
          inputMode="numeric"
          placeholder="(00) 0000-0000"
          value={formatarTelefone(r.telefone)}
          onChange={(e) => alterarEntrevistador({ telefone: formatarTelefone(e.target.value) })}
          maxLength={15}
        />
        {erro('telefone')}
      </label>
      <label className={campo('unidade', ' span-2')}>
        <span>Unidade referenciada *</span>
        <input
          value={r.unidade}
          onChange={(e) => alterarEntrevistador({ unidade: digitado(e) })}
          placeholder="Ex.: CRAS Centro"
        />
        {erro('unidade')}
      </label>
      <label className={campo('email', ' span-2')}>
        <span>E-mail institucional *</span>
        <input type="email" value={r.email} onChange={(e) => alterarEntrevistador({ email: e.target.value })} />
        {erro('email')}
      </label>
    </div>
  );
}

/** Itens 2 (motivo do cadastro em domicílio), 6 (encaminhamentos) e 7 (entrevistador) do Formulário de Campo. */
export function CamposFormularioCampo({ valor, onChange, erros, lembrar, onLembrar, parte = 'tudo' }: Props) {
  const uid = useId();
  const alterar = (mudanca: Partial<FormularioCampo>) => onChange({ ...valor, ...mudanca });
  const alterarEntrevistador = (mudanca: Partial<Entrevistador>) =>
    alterar({ entrevistador: { ...valor.entrevistador, ...mudanca } });

  function alternarMotivo(m: MotivoCadastroDomicilio) {
    const atual = valor.motivosDomicilio;
    alterar({ motivosDomicilio: atual.includes(m) ? atual.filter((x) => x !== m) : [...atual, m] });
  }

  const r = valor.entrevistador;
  const erro = (k: keyof ErrosFormulario) => (erros[k] ? <span className="msg-erro">{erros[k]}</span> : null);

  const item2 = (
      <fieldset className={erros.motivos || erros.outroMotivo ? 'campo-erro' : undefined}>
        <legend>2. Motivo de cadastro em domicílio *</legend>
        <p className="dica-campo">Pode marcar mais de uma opção. Sugerido a partir do motivo da solicitação.</p>
        <div className="lista-checks lista-checks-2">
          {MOTIVOS_DOMICILIO.map((m) => {
            const marcado = valor.motivosDomicilio.includes(m.value);
            return (
              <label key={m.value} className={`check-cartao${marcado ? ' marcado' : ''}`}>
                <input type="checkbox" checked={marcado} onChange={() => alternarMotivo(m.value)} />
                <span>{m.label}</span>
              </label>
            );
          })}
        </div>
        {erro('motivos')}
        {valor.motivosDomicilio.includes('OUTRO') && (
          <CampoQual
            rotulo="Qual(is)?"
            valor={valor.outroMotivoDomicilio}
            onChange={(v) => alterar({ outroMotivoDomicilio: v })}
            erro={erros.outroMotivo}
          />
        )}
      </fieldset>
  );

  const itens6e7 = (
    <>
      <fieldset className={erros.encaminhamentos || erros.outroEncaminhamento ? 'campo-erro' : undefined}>
        <legend>6. Encaminhamentos *</legend>
        <p className="dica-campo">Pode marcar mais de uma opção. "Nenhum" desmarca as demais.</p>
        <div className="lista-checks lista-checks-2">
          {ENCAMINHAMENTOS.map((e) => {
            const marcado = valor.encaminhamentos.includes(e.value);
            return (
              <label key={e.value} className={`check-cartao${marcado ? ' marcado' : ''}`}>
                <input
                  type="checkbox"
                  checked={marcado}
                  onChange={() => alterar({ encaminhamentos: alternarEncaminhamento(valor.encaminhamentos, e.value) })}
                />
                <span>{e.label}</span>
              </label>
            );
          })}
        </div>
        {erro('encaminhamentos')}
        {valor.encaminhamentos.includes('OUTRO') && (
          <CampoQual
            rotulo="Qual(is)?"
            valor={valor.outroEncaminhamento}
            onChange={(v) => alterar({ outroEncaminhamento: v })}
            erro={erros.outroEncaminhamento}
          />
        )}
      </fieldset>

      <fieldset>
        <legend>7. Identificação do(a) entrevistador(a) social *</legend>
        <CamposEntrevistador valor={r} onChange={alterarEntrevistador} erros={erros} />
        <label className="check-simples" htmlFor={`${uid}-lembrar`}>
          <input id={`${uid}-lembrar`} type="checkbox" checked={lembrar} onChange={(e) => onLembrar(e.target.checked)} />
          Lembrar estes dados neste computador (também podem ser alterados em Configurações)
        </label>
      </fieldset>
    </>
  );

  if (parte === 'motivos') return item2;
  if (parte === 'encaminhamentos') return itens6e7;
  return (
    <>
      {item2}
      {itens6e7}
    </>
  );
}
