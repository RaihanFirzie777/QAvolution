import React from 'react';
import { ActivityIndicator } from 'react-native';
import { Row, Tile } from './ui';
import { useTheme } from '../theme/ThemeProvider';

type Props = {
  name: string;
  subtitle: string;
  meta?: string;
  loading?: boolean;
  /** Produk sedang aktif: inisial berwarna brand dan baris disorot. */
  selected?: boolean;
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
export default function AppCard({ name, subtitle, meta, loading = false, selected = false, trailing, onPress }: Props) {
  const { c } = useTheme();
  return (
    <Row
      onPress={onPress}
      disabled={loading}
      selected={selected}
      leading={<Tile text={initials(name)} tone={selected ? 'brand' : 'neutral'} />}
      title={name}
      subtitle={subtitle}
      meta={meta}
      trailing={loading ? <ActivityIndicator color={c.brand} /> : trailing}
      chevron={!loading && !trailing}
    />
  );
}
