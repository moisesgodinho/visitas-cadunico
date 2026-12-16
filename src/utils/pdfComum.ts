/** Funções comuns aos PDFs gerados pelo sistema. */

/** Os PDFs usam a fonte Helvetica padrão (Latin-1): troca símbolos que ela não tem. */
export function texto(valor: string): string {
  return valor.replace(/[–—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
}

/**
 * Exibe o PDF na aba aberta previamente (aberta no clique, para não ser barrada pelo
 * bloqueador de pop-ups). Se a aba não existir, baixa o arquivo.
 */
export function mostrarPdf(blob: Blob, janela: Window | null, nomeArquivo: string): 'aberto' | 'baixado' {
  const url = URL.createObjectURL(blob);
  // Mantém o endereço válido por um tempo para o visualizador e eventuais recarregamentos.
  setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000);
  if (janela && !janela.closed) {
    janela.location.href = url;
    return 'aberto';
  }
  const a = document.createElement('a');
  a.href = url;
  a.download = nomeArquivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  return 'baixado';
}

/** Abre uma aba vazia com aviso de carregamento; precisa ser chamada direto no clique. */
export function abrirAbaParaPdf(): Window | null {
  const janela = window.open('', '_blank');
  if (janela) {
    janela.document.title = 'Gerando PDF...';
    janela.document.body.style.font = '16px system-ui, sans-serif';
    janela.document.body.style.padding = '24px';
    janela.document.body.textContent = 'Gerando o PDF...';
  }
  return janela;
}
