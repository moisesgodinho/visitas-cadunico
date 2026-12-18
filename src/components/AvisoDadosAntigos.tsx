import { useState } from 'react';
import type { Regiao, Visita } from '../types';
import { baixarBackup, montarBackup, nomeArquivoBackup } from '../utils/backup';
import { completarConfig } from '../utils/config';
import { CHAVE_CONFIG, CHAVE_REGIOES, CHAVE_ULTIMO_BACKUP, CHAVE_VISITAS, lerArmazenado } from '../utils/storage';
import { normalizarVisitas } from '../utils/visitas';
import { Confirmacao } from './Confirmacao';

const CHAVES_ANTIGAS = [CHAVE_VISITAS, CHAVE_REGIOES, CHAVE_CONFIG, CHAVE_ULTIMO_BACKUP];

function temDadosAntigos(): boolean {
  try {
    return CHAVES_ANTIGAS.some((c) => localStorage.getItem(c) !== null);
  } catch {
    return false;
  }
}

/**
 * A versão anterior guardava a fila no próprio navegador. Agora os dados ficam no servidor;
 * o que sobrou aqui são dados pessoais esquecidos neste computador (LGPD). Oferece baixar
 * um backup deles (o administrador pode importar no servidor) e apagá-los.
 */
export function AvisoDadosAntigos({ avisar }: { avisar: (msg: string, tipo?: 'ok' | 'erro') => void }) {
  const [visivel, setVisivel] = useState(temDadosAntigos);
  const [confirmando, setConfirmando] = useState(false);
  if (!visivel) return null;

  const visitas = lerArmazenado<Visita[]>(CHAVE_VISITAS) ?? [];

  function baixar() {
    try {
      const agora = new Date();
      baixarBackup(
        montarBackup(
          {
            visitas: normalizarVisitas(visitas),
            regioes: lerArmazenado<Regiao[]>(CHAVE_REGIOES) ?? [],
            config: completarConfig(lerArmazenado(CHAVE_CONFIG)),
          },
          agora,
          __APP_VERSION__,
        ),
        nomeArquivoBackup(agora, false).replace('backup-', 'backup-navegador-antigo-'),
      );
      avisar('Backup dos dados antigos deste navegador baixado.');
    } catch (e) {
      console.error(e);
      avisar('Não foi possível gerar o backup dos dados antigos.', 'erro');
    }
  }

  function apagar() {
    setConfirmando(false);
    try {
      for (const c of CHAVES_ANTIGAS) localStorage.removeItem(c);
    } catch {
      // armazenamento bloqueado: nada a apagar
    }
    setVisivel(false);
    avisar('Dados antigos apagados deste navegador.');
  }

  return (
    <div className="faixa-aviso" role="note">
      <span>
        Este navegador ainda guarda dados da versão antiga do sistema ({visitas.length} solicitação(ões)), que ficavam só
        neste computador. Agora os dados ficam no servidor do Cadastro Único. Por segurança (LGPD), apague a cópia antiga daqui.
      </span>
      <span className="faixa-aviso-botoes">
        <button type="button" className="btn btn-pequeno" onClick={baixar}>
          Baixar backup deles
        </button>
        <button type="button" className="btn btn-pequeno btn-perigo" onClick={() => setConfirmando(true)}>
          Apagar deste navegador
        </button>
      </span>
      {confirmando && (
        <Confirmacao
          titulo="Apagar os dados antigos deste navegador?"
          textoConfirmar="Apagar"
          perigo
          onConfirmar={apagar}
          onCancelar={() => setConfirmando(false)}
        >
          <p>Isso não afeta os dados do servidor. Se ainda precisar deles, baixe o backup antes.</p>
        </Confirmacao>
      )}
    </div>
  );
}
