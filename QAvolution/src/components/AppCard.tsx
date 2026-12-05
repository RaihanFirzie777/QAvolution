import React from 'react';
import { ActivityIndicator, Image, View, type ImageSourcePropType } from 'react-native';
import { Row, Tile } from './ui';
import { useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/palette';

type Props = {
  name: string;
  subtitle: string;
  meta?: string;
  loading?: boolean;
  /** Produk sedang aktif: inisial berwarna brand dan baris disorot. */
  selected?: boolean;
  /** Logo produk; bila kosong dipakai Tile inisial. */
  logo?: ImageSourcePropType | null;
  trailing?: React.ReactNode;
  onPress: () => void;
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}

/** Baris produk. Taruh di dalam <ListGroup>. */
export default function AppCard({ name, subtitle, meta, loading = false, selected = false, logo, trailing, onPress }: Props) {
  const { c } = useTheme();
  const leading = logo ? (
    <View
      style={{
        width: 40,
        height: 40,
        borderRadius: radius.md,
        overflow: 'hidden',
        borderWidth: selected ? 2 : 0,
        borderColor: c.brand,
      }}
    >
      <Image source={logo} accessible={false} resizeMode="contain" style={{ width: '100%', height: '100%' }} />
    </View>
  ) : (
    <Tile text={initials(name)} tone={selected ? 'brand' : 'neutral'} />
  );
  return (
    <Row
      onPress={onPress}
      disabled={loading}
      selected={selected}
      leading={leading}
      title={name}
      subtitle={subtitle}
      meta={meta}
      trailing={loading ? <ActivityIndicator color={c.brand} /> : trailing}
      chevron={!loading && !trailing}
    />
  );
}
