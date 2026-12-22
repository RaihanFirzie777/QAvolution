// Phase 10 Part 3 task 54.1: field hanya-baca berlabel (label kecil di atas, nilai dalam kotak berbingkai).
// Dipakai layar Lihat tiket. Nilai kosong tampil "-", teks bisa dipilih untuk disalin, `children` untuk konten
// kustom seperti Tag berwarna. Tinggi menyesuaikan isi sehingga teks multi-baris tidak terpotong.
import React from 'react';
import { View } from 'react-native';
import { makeStyles, useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/palette';
import { fieldOrDash } from '../../utils/defectTicketDetail';
import { Txt } from '../ui';

export type ReadOnlyFieldProps = {
  label: string;
  /** Teks nilai. Kosong atau null tampil "-". Juga dipakai untuk label aksesibilitas bila ada `children`. */
  value?: string | null;
  /** Konten kustom di dalam kotak (mis. Tag). Menggantikan teks `value`. */
  children?: React.ReactNode;
  /** Teks panjang berbaris-baris: nilai ditata mulai dari atas kotak. */
  multiline?: boolean;
  /** `children` berisi kontrol yang bisa diketuk: kotak tidak dijadikan satu grup aksesibilitas. */
  interactive?: boolean;
};

const useStyles = makeStyles((c) => ({
  wrap: { gap: 4 },
  box: {
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: radius.md,
    backgroundColor: c.surface2,
    paddingHorizontal: 12,
    paddingVertical: 10,
    justifyContent: 'center',
  },
  boxMultiline: { justifyContent: 'flex-start' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
}));

export default function ReadOnlyField({ label, value, children, multiline, interactive }: ReadOnlyFieldProps) {
  const { c } = useTheme();
  const s = useStyles();
  const text = fieldOrDash(value);
  return (
    <View style={s.wrap}>
      <Txt variant="small">{label}</Txt>
      <View
        accessible={!interactive}
        accessibilityLabel={`${label}: ${text}`}
        style={[s.box, multiline ? s.boxMultiline : null]}
      >
        {children !== undefined && children !== null ? (
          <View style={s.tags}>{children}</View>
        ) : (
          <Txt selectable color={c.ink}>
            {text}
          </Txt>
        )}
      </View>
    </View>
  );
}
