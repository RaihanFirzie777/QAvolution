// Phase 12 Enhancement 2 (task 66.1): Field_Cari_Tiket Defect Tracker (Requirement 69.1 sampai 69.4).
// Dipindah dari DefectIssueTable dengan perilaku sama: teks input dimulai dari `value`, dikirim lewat tombol cari
// keyboard atau setelah jeda SEARCH_DEBOUNCE_MS, dan `onSearch(term)` hanya dipanggil bila teks ternormalisasi
// berbeda dari `value`. Dirender di Baris_Aksi_Defect (lebar flex 1) di kiri Tombol Filter.
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useI18n } from '../../i18n/I18nProvider';
import { makeStyles, useTheme } from '../../theme/ThemeProvider';
import { normalizeSearchTerm, SEARCH_MAX_LENGTH } from '../../utils/defectSearch';
import { Input } from '../ui';

export type DefectSearchFieldProps = {
  /** Teks pencarian yang berlaku (State_UI_Sesi). Teks input dimulai dari nilai ini. */
  value: string;
  /** Dipanggil dengan teks ternormalisasi bila berbeda dari value. */
  onSearch: (term: string) => void;
  disabled?: boolean;
};

/** Jeda berhenti mengetik sebelum pencarian dikirim (Requirement 47.2). */
export const SEARCH_DEBOUNCE_MS = 600;

const useStyles = makeStyles(() => ({
  box: { flex: 1, justifyContent: 'center' },
  searchIcon: { position: 'absolute', left: 12 },
  searchClear: { position: 'absolute', right: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
}));

export default function DefectSearchField({ value, onSearch, disabled }: DefectSearchFieldProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  // Teks di kolom input; dikirim lewat tombol cari keyboard atau setelah jeda 600 ms.
  const [input, setInput] = useState(value);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearDebounce = () => {
    if (debounce.current !== null) {
      clearTimeout(debounce.current);
      debounce.current = null;
    }
  };
  const submitSearch = (text: string) => {
    clearDebounce();
    const term = normalizeSearchTerm(text);
    if (term !== value) onSearch(term);
  };
  const onChangeSearch = (text: string) => {
    setInput(text);
    clearDebounce();
    debounce.current = setTimeout(() => {
      debounce.current = null;
      submitSearch(text);
    }, SEARCH_DEBOUNCE_MS);
  };
  const clearSearch = () => {
    setInput('');
    submitSearch('');
  };
  useEffect(() => clearDebounce, []);

  return (
    <View style={s.box}>
      <Input
        value={input}
        onChangeText={onChangeSearch}
        onSubmitEditing={() => submitSearch(input)}
        editable={!disabled}
        placeholder={t('defect.table.search.placeholder')}
        accessibilityLabel={t('defect.table.search.placeholder')}
        returnKeyType="search"
        maxLength={SEARCH_MAX_LENGTH}
        autoCapitalize="none"
        autoCorrect={false}
        style={{ paddingLeft: 40, paddingRight: 44 }}
      />
      <View style={s.searchIcon} pointerEvents="none">
        <Ionicons name="search-outline" size={18} color={c.ink3} />
      </View>
      {input !== '' && !disabled ? (
        <Pressable
          onPress={clearSearch}
          accessibilityRole="button"
          accessibilityLabel={t('defect.table.search.clear')}
          style={s.searchClear}
        >
          <Ionicons name="close-circle" size={18} color={c.ink3} />
        </Pressable>
      ) : null}
    </View>
  );
}
