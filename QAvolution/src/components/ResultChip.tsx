import React from 'react';
import { Chip, Tag, resultTone } from './ui';
import { useI18n } from '../i18n/I18nProvider';
import { light } from '../theme/palette';
import type { RunResult } from '../types/scenario';

/** @deprecated Warna statis (mode terang). Pakai `resultTone()` + `toneColors()` agar ikut tema. */
export const RESULT_COLORS: Record<RunResult, string> = {
  Pass: light.ok,
  Fail: light.danger,
  Blocked: light.warn,
};

type Props = {
  /** Hasil yang ditampilkan; null berarti "Belum ada hasil". */
  result: RunResult | null;
  /** Chip ini dipilih (hanya untuk varian yang bisa dipilih). */
  selected?: boolean;
  /** Varian hanya-baca: tanpa tombol. */
  readOnly?: boolean;
  onPress?: () => void;
  /** Isi lebar yang tersedia (untuk baris 3 chip sama lebar). */
  flex?: boolean;
};

export default function ResultChip({ result, selected = false, readOnly = false, onPress, flex }: Props) {
  const { t } = useI18n();
  if (readOnly || result === null) {
    return <Tag label={result ? t(`result.${result}`) : t('result.none')} tone={resultTone(result)} />;
  }
  return (
    <Chip
      label={t(`result.${result}`)}
      accessibilityLabel={t('cmp.result.a11y', { result: t(`result.${result}`) })}
      selected={selected}
      tone={resultTone(result)}
      onPress={onPress}
      flex={flex}
    />
  );
}
