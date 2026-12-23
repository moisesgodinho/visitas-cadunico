import { separarTipoLogradouro } from './endereco';
import { maiusculoSemAcento } from './texto';

/** Endereço já usado numa solicitação ou na base do CECAD, sem o número: só o que identifica a rua. */
export interface EnderecoUsado {
  tipoLogradouro?: string | null;
  rua: string;
  bairro: string;
  /** 8 dígitos ou ''. */
  cep: string;
  /** Quantos endereços iguais este representa (1 se ausente). */
  total?: number;
}

/** Rua conhecida, para sugerir no formulário. A mesma rua em bairros diferentes aparece uma vez em cada bairro. */
export interface RuaConhecida {
  tipoLogradouro: string;
  rua: string;
  bairro: string;
  /** CEP mais usado nesta rua e bairro; '' se não há nenhum ou se dois empatam. */
  cep: string;
  total: number;
}

type EnderecoDaRua = Pick<RuaConhecida, 'tipoLogradouro' | 'rua' | 'bairro'>;

const limpar = (s: string) => maiusculoSemAcento(s).trim().replace(/\s+/g, ' ');

/** Tipo, nome e bairro no mesmo padrão, para comparar; separa o tipo quando ele veio junto com o nome. */
function padronizar(e: { tipoLogradouro?: string | null; rua: string; bairro: string }): EnderecoDaRua {
  const partes = e.tipoLogradouro?.trim() ? { tipoLogradouro: e.tipoLogradouro, rua: e.rua } : separarTipoLogradouro(e.rua);
  return { tipoLogradouro: limpar(partes.tipoLogradouro), rua: limpar(partes.rua), bairro: limpar(e.bairro) };
}

export function chaveEndereco(e: { tipoLogradouro?: string | null; rua: string; bairro: string }): string {
  const p = padronizar(e);
  return `${p.tipoLogradouro}|${p.rua}|${p.bairro}`;
}

/** Junta endereços repetidos numa lista de ruas, das mais usadas para as menos usadas. */
export function agruparRuas(enderecos: EnderecoUsado[]): RuaConhecida[] {
  const grupos = new Map<string, EnderecoDaRua & { total: number; ceps: Map<string, number> }>();
  for (const e of enderecos) {
    const p = padronizar(e);
    if (!p.rua) continue;
    const chave = chaveEndereco(p);
    const g = grupos.get(chave) ?? { ...p, total: 0, ceps: new Map<string, number>() };
    const peso = e.total ?? 1;
    g.total += peso;
    if (/^\d{8}$/.test(e.cep) && Number(e.cep) > 0) g.ceps.set(e.cep, (g.ceps.get(e.cep) ?? 0) + peso);
    grupos.set(chave, g);
  }
  return [...grupos.values()]
    .map(({ ceps, ...g }): RuaConhecida => {
      const [primeiro, segundo] = [...ceps].sort((a, b) => b[1] - a[1]);
      return { ...g, cep: primeiro && primeiro[1] !== segundo?.[1] ? primeiro[0] : '' };
    })
    .sort((a, b) => b.total - a.total || a.rua.localeCompare(b.rua, 'pt-BR') || a.bairro.localeCompare(b.bairro, 'pt-BR'));
}

/**
 * CEP de uma rua conhecida, ou '' quando não dá para ter certeza: rua desconhecida, bairro em que ela nunca apareceu
 * ou, sem o bairro preenchido, ruas de mesmo nome com CEPs diferentes.
 */
export function cepDaRua(ruas: RuaConhecida[], endereco: EnderecoDaRua): string {
  const p = padronizar(endereco);
  if (!p.rua) return '';
  const doNome = ruas.filter(
    (r) =>
      r.rua === p.rua &&
      (!p.bairro || r.bairro === p.bairro) &&
      (!p.tipoLogradouro || !r.tipoLogradouro || r.tipoLogradouro === p.tipoLogradouro),
  );
  // Rua anotada sem o tipo só conta quando não há nenhuma com o tipo certo.
  const doTipo = doNome.filter((r) => r.tipoLogradouro === p.tipoLogradouro);
  const ceps = new Set((doTipo.length > 0 ? doTipo : doNome).map((r) => r.cep).filter(Boolean));
  return ceps.size === 1 ? [...ceps][0] : '';
}
