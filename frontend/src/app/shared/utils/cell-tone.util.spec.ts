import { describe, expect, it } from 'vitest';

import { booleanTone, labelTone, numericTone } from './cell-tone.util';

describe('booleanTone', () => {
  it.each(['true', 'T', 'Sim', 'sim', 'Ativo', 'Ativa'])('treats %s as positive', (value) => {
    expect(booleanTone(value)).toBe('positive');
  });

  it.each(['false', 'F', 'Não', 'não', 'nao', 'Inativo', 'Inativa'])('treats %s as negative', (value) => {
    expect(booleanTone(value)).toBe('negative');
  });

  it.each(['João', 'Pendente', '10', ''])('ignores %s', (value) => {
    expect(booleanTone(value)).toBeNull();
  });
});

describe('numericTone', () => {
  it.each(['R$ 10.00', '+ R$ 5.00', '3', '1.234,56'])('treats %s as positive', (value) => {
    expect(numericTone(value)).toBe('positive');
  });

  it.each(['- R$ 5.00', '-1,5', 'R$ -2,00'])('treats %s as negative', (value) => {
    expect(numericTone(value)).toBe('negative');
  });

  it.each(['R$ 0.00', '0', '- R$ 0,00'])('treats %s as neutral', (value) => {
    expect(numericTone(value)).toBe('neutral');
  });

  it.each(['22/11/2026', '12/50', 'João', '(11) 99999-9999', ''])('ignores %s', (value) => {
    expect(numericTone(value)).toBeNull();
  });
});

describe('labelTone', () => {
  it('only colors boolean-like labels in auto mode', () => {
    expect(labelTone('Ativa', 'auto')).toBe('positive');
    expect(labelTone('Pendente', 'auto')).toBeNull();
  });

  it('colors non-boolean labels as neutral in status mode', () => {
    expect(labelTone('Suspensa', 'status')).toBe('neutral');
    expect(labelTone('Inativa', 'status')).toBe('negative');
  });

  it('never colors when disabled or empty', () => {
    expect(labelTone('Sim', false)).toBeNull();
    expect(labelTone('', 'status')).toBeNull();
  });
});
