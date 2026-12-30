// src/screens/SelectProductScreen.tsx
// Layar penuh untuk memilih produk aktif. Mengetuk kartu langsung memilih (tanpa tombol konfirmasi);
// pemanggil menutup layar ini setelah onSelect. Tombol kembali menutup tanpa mengubah pilihan.
import React from 'react';
import { Image, Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AppBar, Content, Screen, Tile, Txt } from '../components/ui';
import { PRODUCT_APPS } from '../constants/config';
import { getProductLogo } from '../constants/productLogos';
import { useI18n } from '../i18n/I18nProvider';
import { radius } from '../theme/palette';
import { useTheme } from '../theme/ThemeProvider';

type Props = {
  activeProductId: string | null;
  onSelect: (id: string) => void;
  onBack: () => void;
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}

/** Logo produk persegi bersudut membulat; tanpa logo dipakai Tile inisial. */
export function ProductLogo({ id, name, size, selected }: { id: string; name: string; size: number; selected?: boolean }) {
  const { c } = useTheme();
  const logo = getProductLogo(id);
  if (!logo) return <Tile text={initials(name)} tone={selected ? 'brand' : 'neutral'} size={size} />;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius.md,
        overflow: 'hidden',
        borderWidth: selected ? 2 : 0,
        borderColor: c.brand,
      }}
    >
      <Image source={logo} accessible={false} resizeMode="contain" style={{ width: '100%', height: '100%' }} />
    </View>
  );
}

export default function SelectProductScreen({ activeProductId, onSelect, onBack }: Props) {
  const { t } = useI18n();
  const { c } = useTheme();
  return (
    <Screen>
      <AppBar title={t('dash.selectTitle')} onBack={onBack} backLabel={t('common.back')} />
      <Content gap={12}>
        <Txt variant="sub">{t('dash.selectHint')}</Txt>
        {PRODUCT_APPS.map((app) => {
          const selected = app.id === activeProductId;
          return (
            <Pressable
              key={app.id}
              onPress={() => onSelect(app.id)}
              accessibilityRole="button"
              accessibilityLabel={t('dash.selectA11y', { name: app.name })}
              accessibilityState={{ selected }}
              style={({ pressed }) => [
                {
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 16,
                  padding: 16,
                  borderRadius: radius.md,
                  borderWidth: selected ? 2 : 1,
                  borderColor: selected ? c.brand : c.line,
                  backgroundColor: selected ? c.brandTint : c.surface,
                },
                pressed && { backgroundColor: c.surface2 },
              ]}
            >
              <ProductLogo id={app.id} name={app.name} size={64} selected={selected} />
              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <Txt variant="title" numberOfLines={2}>
                  {app.name}
                </Txt>
                {selected ? <Txt variant="sub">{t('dash.selectedProduct')}</Txt> : null}
              </View>
              {selected ? <Ionicons name="checkmark-circle" size={26} color={c.brand} /> : null}
            </Pressable>
          );
        })}
      </Content>
    </Screen>
  );
}
