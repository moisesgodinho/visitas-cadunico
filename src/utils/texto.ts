import type { ChangeEvent } from 'react';

/**
 * Texto no padrão do Cadastro Único: letras maiúsculas e sem acentos ("Conceição" → "CONCEICAO"). Números e
 * pontuação ficam como estão.
 */
export function maiusculoSemAcento(valor: string): string {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
}

/**
 * O que foi digitado num campo de texto, já em maiúsculas e sem acentos. O texto é trocado no próprio campo com o
 * cursor no mesmo lugar: sem isso, corrigir uma letra no meio do texto levaria o cursor para o fim.
 */
export function digitado(e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>): string {
  const campo = e.target;
  const novo = maiusculoSemAcento(campo.value);
  if (novo !== campo.value) {
    const { selectionStart: inicio, selectionEnd: fim } = campo;
    campo.value = novo;
    if (inicio !== null && fim !== null) {
      campo.setSelectionRange(Math.min(inicio, novo.length), Math.min(fim, novo.length));
    }
  }
  return novo;
}
