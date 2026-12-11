/**
 * Tom semântico de uma célula do data-grid:
 * - positive → verde
 * - negative → vermelho
 * - neutral  → laranja (tertiary.60)
 * - null     → sem cor (texto padrão)
 */
export type CellTone = 'positive' | 'negative' | 'neutral' | null;

const POSITIVE_BOOLEANS = new Set(['true', 't', 'sim', 's', 'yes', 'ativo', 'ativa']);
const NEGATIVE_BOOLEANS = new Set(['false', 'f', 'nao', 'n', 'no', 'inativo', 'inativa']);

/** Aceita: "10", "-3", "1.234,56", "R$ 10.00", "- R$ 5.00", "+ R$ 5.00", "R$ -5,00". */
const NUMERIC_PATTERN = /^([+-]?)\s*(?:R\$\s*)?([+-]?)\s*(\d[\d.,]*)$/i;

function normalize(value: string): string {
  return value.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Classifica valores boolean-like (true/T/Sim/Ativo...). Retorna null se não for boolean. */
export function booleanTone(value: string): CellTone {
  const normalized = normalize(value);
  if (POSITIVE_BOOLEANS.has(normalized)) return 'positive';
  if (NEGATIVE_BOOLEANS.has(normalized)) return 'negative';
  return null;
}

/** Classifica números/valores monetários pelo sinal. Zero → neutral. Retorna null se não for numérico. */
export function numericTone(value: string): CellTone {
  const match = NUMERIC_PATTERN.exec(value.trim());
  if (!match) return null;

  const [, outerSign, innerSign, digits] = match;
  const isZero = !/[1-9]/.test(digits);
  if (isZero) return 'neutral';

  return outerSign === '-' || innerSign === '-' ? 'negative' : 'positive';
}

/**
 * Modo de coloração de um rótulo:
 * - 'auto'   → só valores boolean-like ganham tom (verde/vermelho);
 * - 'status' → boolean-like verde/vermelho, qualquer outro texto laranja;
 * - false    → sem coloração.
 */
export type ToneMode = 'auto' | 'status' | false;

/** Tom de um rótulo textual (opções de select/radio, status do grid). */
export function labelTone(label: string, mode: ToneMode): CellTone {
  if (!label || mode === false) return null;
  return booleanTone(label) ?? (mode === 'status' ? 'neutral' : null);
}
