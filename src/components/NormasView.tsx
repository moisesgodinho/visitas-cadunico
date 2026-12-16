import { GRUPOS_NORMAS, NORMAS } from '../data/normas';
import { Icone } from './Icone';

/** Normas e anexos usados no sistema: para que serve cada um e link para o documento oficial. */
export function NormasView() {
  return (
    <section className="normas">
      <p className="normas-intro">
        Documentos do Ministério do Desenvolvimento e Assistência Social (MDS) em que o sistema se baseia. Os links abrem
        o documento oficial no site do MDS (gov.br) em nova aba e precisam de acesso à internet.
      </p>
      {GRUPOS_NORMAS.map((g) => (
        <div key={g.titulo} className="normas-grupo">
          <h3>{g.titulo}</h3>
          <div className="normas-lista">
            {g.normas.map((id) => {
              const n = NORMAS[id];
              return (
                <article key={id} id={`norma-${id}`} className="norma-cartao">
                  <header>
                    <h4>{n.titulo}</h4>
                    <p className="texto-suave">{n.detalhe}</p>
                  </header>
                  <h5>Para que serve</h5>
                  <p>{n.paraQueServe}</p>
                  <h5>Onde aparece no sistema</h5>
                  <ul>
                    {n.noSistema.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                  <div className="norma-links">
                    {n.links.map((l, i) => (
                      <a
                        key={l.url + i}
                        className={`btn btn-pequeno${i === 0 ? ' btn-primario' : ''}`}
                        href={l.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Icone nome="externo" tamanho={14} />
                        {l.rotulo}
                      </a>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
