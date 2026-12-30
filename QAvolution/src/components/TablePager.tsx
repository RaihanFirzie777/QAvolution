// src/components/TablePager.tsx
// Phase 12 (Requirement 46.2, 47.1, 47.5, 47.6): Pager tabel umum, dipakai tabel Workspace dan Tabel_Tiket
// Defect Tracker. Baris tombol `<`, nomor halaman dari visiblePages dengan elipsis, tombol `>`, dan SelectField
// jumlah baris per halaman. Komponen tanpa state: halaman dan ukuran dimiliki pemanggil.
// Phase 12 Enhancement 2 (Requirement 70.1): teks memakai kunci umum `pager.*` dari i18n/locales/common.ts,
// bukan kunci khusus layar.
import React from 'react';
import { Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useI18n } from '../i18n/I18nProvider';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { ELLIPSIS, hasNextPage, hasPrevPage, pageCount, visiblePages } from '../utils/pagination';
import SelectField from './defect/SelectField';
import { Txt } from './ui';

export type TablePagerProps = {
  /** Halaman aktif (1-berbasis, sudah di-clamp pemanggil). */
  page: number;
  /** Jumlah baris hasil filter. */
  total: number;
  pageSize: number;
  /** Pilihan jumlah baris per halaman, ditampilkan dengan urutan ini. */
  sizes: readonly number[];
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
};

const useStyles = makeStyles((c) => ({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 },
  pager: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
  sizeBox: { width: 150 },
  pageBtn: {
    minWidth: 36,
    height: 36,
    paddingHorizontal: 6,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));

export default function TablePager({ page, total, pageSize, sizes, onPage, onPageSize }: TablePagerProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  const count = pageCount(total, pageSize);
  const canPrev = hasPrevPage(page);
  const canNext = hasNextPage(page, count);

  return (
    <View style={s.bar}>
      <View style={s.pager}>
        <Pressable
          onPress={() => onPage(Math.max(1, page - 1))}
          disabled={!canPrev}
          accessibilityRole="button"
          accessibilityLabel={t('pager.prev')}
          accessibilityState={{ disabled: !canPrev }}
          style={[s.navBtn, !canPrev && { opacity: 0.4 }]}
        >
          <Ionicons name="chevron-back" size={16} color={c.ink2} />
        </Pressable>
        {visiblePages(page, count).map((p, i) =>
          p === ELLIPSIS ? (
            <Txt key={`e${i}`} variant="sub" style={{ paddingHorizontal: 4 }}>
              {ELLIPSIS}
            </Txt>
          ) : (
            <Pressable
              key={p}
              onPress={() => onPage(p)}
              accessibilityRole="button"
              accessibilityLabel={t('pager.page', { n: p })}
              accessibilityState={{ selected: p === page }}
              style={[s.pageBtn, p === page && { backgroundColor: c.brand }]}
            >
              <Txt variant="sub" color={p === page ? c.onBrand : c.ink}>
                {p}
              </Txt>
            </Pressable>
          ),
        )}
        <Pressable
          onPress={() => onPage(Math.min(count, page + 1))}
          disabled={!canNext}
          accessibilityRole="button"
          accessibilityLabel={t('pager.next')}
          accessibilityState={{ disabled: !canNext }}
          style={[s.navBtn, !canNext && { opacity: 0.4 }]}
        >
          <Ionicons name="chevron-forward" size={16} color={c.ink2} />
        </Pressable>
      </View>
      <View style={s.sizeBox}>
        <SelectField
          label={t('pager.rowsPerPage')}
          value={String(pageSize)}
          options={sizes.map((n) => ({ value: String(n), label: t('pager.perPage', { n }) }))}
          onChange={(v) => onPageSize(Number(v))}
        />
      </View>
    </View>
  );
}
