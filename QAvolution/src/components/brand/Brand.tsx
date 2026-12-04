// Logo resmi QAvolution (Check-Q Nusantara), digambar ulang dari
// exports/brand/qavolution-icon-primary.svg dan qavolution-lockup-horizontal.svg.
import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';
import { BRAND } from '../../theme/palette';

// Koordinat glyph (viewBox ikon 0 0 256 256, sudah termasuk translate(-4, 9)).
export const Q_PATH =
  'M54 61L130 61A44 44 0 0 1 174 105L174 111L146 139L146 105A16 16 0 0 0 130 89L74 89A4 4 0 0 0 70 93L70 149A16 16 0 0 0 86 165L100 165L128 193L86 193A44 44 0 0 1 42 149L42 73A12 12 0 0 1 54 61Z';
export const CHECK_PATH =
  'M115.2 127.8A4 4 0 0 1 120.8 127.8L148 155L191.2 111.8A4 4 0 0 1 196.8 111.8L211.2 126.2A4 4 0 0 1 211.2 131.8L152.2 190.8A6 6 0 0 1 143.8 190.8L100.8 147.8A4 4 0 0 1 100.8 142.2Z';

type MarkProps = { size: number; qColor?: string; checkColor?: string; part?: 'all' | 'q' | 'check' };

/** Glyph Q + centang tanpa kotak latar. */
export function BrandGlyph({ size, qColor = '#FFFFFF', checkColor = BRAND.mentariBlue, part = 'all' }: MarkProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 256 256">
      {part !== 'check' && <Path d={Q_PATH} fill={qColor} />}
      {part !== 'q' && <Path d={CHECK_PATH} fill={checkColor} />}
    </Svg>
  );
}

/** Ikon aplikasi (kotak biru membulat + glyph). */
export function BrandIcon({ size = 32 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 256 256" accessibilityLabel="QAvolution">
      <Rect width={256} height={256} rx={58} fill={BRAND.nusantaraBlue} />
      <Path d={Q_PATH} fill="#FFFFFF" />
      <Path d={CHECK_PATH} fill={BRAND.mentariBlue} />
    </Svg>
  );
}

type WordmarkProps = {
  width: number;
  /** "brand": QA biru + sisa navy (latar terang). "inverse": putih + aksen mentari (latar gelap/biru). */
  tone?: 'brand' | 'inverse';
};

// Rasio wordmark: viewBox 0 48 521 91.
export const WORDMARK_RATIO = 91 / 521;

export function Wordmark({ width, tone = 'brand' }: WordmarkProps) {
  const qa = tone === 'brand' ? BRAND.nusantaraBlue : '#FFFFFF';
  const v = tone === 'brand' ? BRAND.cakrawalaTeal : BRAND.mentariBlue;
  const rest = tone === 'brand' ? BRAND.samudraNavy : '#FFFFFF';
  return (
    <Svg width={width} height={width * WORDMARK_RATIO} viewBox="0 48 521 91" accessibilityLabel="QAvolution">
      <Path
        fill={qa}
        fillRule="evenodd"
        d="M10 52L42 52A22 22 0 0 1 64 74L64 104A22 22 0 0 1 53.5 122.7L65 134A3.5 3.5 0 0 1 60 139L40.5 125.8A24 24 0 0 1 38 126L22 126A22 22 0 0 1 0 104L0 62A10 10 0 0 1 10 52ZM19 67L41 67A8 8 0 0 1 49 75L49 103A8 8 0 0 1 41 111L23 111A8 8 0 0 1 15 103L15 71A4 4 0 0 1 19 67Z"
      />
      <Path
        fill={qa}
        fillRule="evenodd"
        d="M96 52L112 52A8 8 0 0 1 119.6 57.5L137 126L120.5 126L116.2 109L91.8 109L87.5 126L71 126L88.4 57.5A8 8 0 0 1 96 52ZM104 69L95.5 96L112.5 96Z"
      />
      <Path fill={v} d="M143 72L158 72L168.5 108L180.5 67L195.5 61L175 126L161 126Z" />
      <G fill={rest}>
        <Path
          fillRule="evenodd"
          d="M225 72A25 25 0 0 1 250 97L250 101A25 25 0 0 1 200 101L200 97A25 25 0 0 1 225 72ZM225 85.5A11.5 11.5 0 0 0 213.5 97L213.5 101A11.5 11.5 0 0 0 236.5 101L236.5 97A11.5 11.5 0 0 0 225 85.5Z"
        />
        <Path d="M260 53A5 5 0 0 1 265 48L274 48L274 112A3 3 0 0 0 277 115L281 115L281 126L272 126A12 12 0 0 1 260 114Z" />
        <Path d="M289 72L303 72L303 105A9 9 0 0 0 312 114L314 114A9 9 0 0 0 323 105L323 72L337 72L337 126L324 126L324 120A18 18 0 0 1 309 126.5A20 20 0 0 1 289 106.5Z" />
        <Path d="M353 56L367 56L367 72L379 72L379 84L367 84L367 109A5 5 0 0 0 372 114L379 114L379 126L368 126A15 15 0 0 1 353 111L353 84L345 84L345 72L353 72Z" />
        <Rect x={389} y={72} width={14} height={54} rx={2} />
        <Path
          fillRule="evenodd"
          d="M438 72A25 25 0 0 1 463 97L463 101A25 25 0 0 1 413 101L413 97A25 25 0 0 1 438 72ZM438 85.5A11.5 11.5 0 0 0 426.5 97L426.5 101A11.5 11.5 0 0 0 449.5 101L449.5 97A11.5 11.5 0 0 0 438 85.5Z"
        />
        <Path d="M473 72L486 72L486 78A18 18 0 0 1 501 71.5A20 20 0 0 1 521 91.5L521 126L507 126L507 93A9 9 0 0 0 498 84L496 84A9 9 0 0 0 487 93L487 126L473 126Z" />
      </G>
      <Rect x={389} y={50} width={14} height={14} rx={4} fill={v} />
    </Svg>
  );
}

/** Ikon + wordmark berdampingan. */
export function Lockup({
  height = 36,
  tone = 'brand',
  style,
}: {
  height?: number;
  tone?: 'brand' | 'inverse';
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[{ flexDirection: 'row', alignItems: 'center', gap: height * 0.28 }, style]}
      accessible
      accessibilityRole="image"
      accessibilityLabel="QAvolution"
    >
      <BrandIcon size={height} />
      <Wordmark width={height * 3.5} tone={tone} />
    </View>
  );
}
