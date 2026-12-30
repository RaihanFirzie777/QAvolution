// Komponen UI dasar QAvolution. Semua mengikuti tema (light/dark) lewat useTheme().
// Pakai komponen ini di layar, jangan menulis warna hex langsung.
import React, { forwardRef, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
  type ScrollViewProps,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { font, radius, type Palette } from '../../theme/palette';
import { useTheme } from '../../theme/ThemeProvider';
import { haptic } from '../../utils/haptics';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

/* ================= Teks ================= */

export type TxtVariant = 'h1' | 'h2' | 'title' | 'rowTitle' | 'body' | 'sub' | 'small' | 'label' | 'meta' | 'subtitle' | 'mono' | 'id';

export function Txt({ variant = 'body', style, color, ...rest }: TextProps & { variant?: TxtVariant; color?: string }) {
  const { c } = useTheme();
  return <Text {...rest} style={[txtStyle(variant, c), color ? { color } : null, style]} />;
}

export function txtStyle(v: TxtVariant, c: Palette): TextStyle {
  switch (v) {
    case 'h1':
      return { fontFamily: font.semibold, fontSize: 24, lineHeight: 30, letterSpacing: -0.3, color: c.ink };
    case 'h2':
      return { fontFamily: font.semibold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2, color: c.ink };
    case 'title':
      return { fontFamily: font.semibold, fontSize: 16, lineHeight: 22, color: c.ink };
    case 'rowTitle':
      return { fontFamily: font.semibold, fontSize: 15, lineHeight: 21, color: c.ink };
    case 'body':
      return { fontFamily: font.regular, fontSize: 14, lineHeight: 21, color: c.ink2 };
    case 'sub':
      return { fontFamily: font.regular, fontSize: 13, lineHeight: 19, color: c.ink2 };
    case 'small':
      return { fontFamily: font.regular, fontSize: 12, lineHeight: 17, color: c.ink3 };
    case 'label':
      return { fontFamily: font.semibold, fontSize: 12, lineHeight: 16, letterSpacing: 0.4, color: c.ink3, textTransform: 'uppercase' };
    case 'meta':
      return { fontFamily: font.mono, fontSize: 12, lineHeight: 17, color: c.ink3 };
    case 'subtitle':
      return { fontFamily: font.medium, fontSize: 13, lineHeight: 18, color: c.ink3 };
    case 'mono':
      return { fontFamily: font.mono, fontSize: 14, lineHeight: 20, color: c.ink };
    case 'id':
      return { fontFamily: font.monoMedium, fontSize: 12, lineHeight: 17, color: c.brand };
  }
}

/* ================= Tombol ================= */

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

type ButtonProps = Omit<PressableProps, 'style' | 'children'> & {
  label: string;
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  icon?: IconName;
  loading?: boolean;
  /** Teks pengganti label saat `loading`, ditampilkan di samping spinner. Tanpa ini, hanya spinner. */
  loadingLabel?: string;
  block?: boolean;
  /** Default: tap ringan untuk primary, tanpa getar untuk lainnya. */
  haptics?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({
  label,
  variant = 'primary',
  size = 'md',
  icon,
  loading,
  loadingLabel,
  disabled,
  block,
  haptics,
  style,
  onPress,
  ...rest
}: ButtonProps) {
  const { c } = useTheme();
  const off = !!(disabled || loading);
  const fg =
    variant === 'primary' ? c.onBrand : variant === 'danger' ? c.danger : variant === 'ghost' ? c.ink2 : c.ink;
  const bg =
    variant === 'primary' ? c.brand : variant === 'ghost' ? 'transparent' : c.surface;
  const border = variant === 'secondary' || variant === 'danger' ? c.lineStrong : 'transparent';
  const pressedBg = variant === 'primary' ? c.brandPress : variant === 'ghost' ? c.surface2 : c.surface2;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy: !!loading }}
      disabled={off}
      onPress={(e) => {
        if (haptics ?? variant === 'primary') haptic.tap();
        onPress?.(e);
      }}
      style={({ pressed }) => [
        styles.btn,
        size === 'sm' && styles.btnSm,
        { backgroundColor: pressed && !off ? pressedBg : bg, borderColor: border },
        block && { alignSelf: 'stretch' },
        off && { opacity: 0.5 },
        style,
      ]}
      {...rest}
    >
      {loading && !loadingLabel ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {loading ? (
            <ActivityIndicator size="small" color={fg} />
          ) : (
            icon && <Ionicons name={icon} size={size === 'sm' ? 16 : 18} color={fg} />
          )}
          <Text
            numberOfLines={1}
            style={{ fontFamily: variant === 'ghost' ? font.medium : font.semibold, fontSize: size === 'sm' ? 13 : 15, color: fg }}
          >
            {loading && loadingLabel ? loadingLabel : label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

export function TextButton({
  label,
  icon,
  onPress,
  tone = 'brand',
  disabled,
  accessibilityLabel,
}: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  tone?: 'brand' | 'danger' | 'muted';
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const { c } = useTheme();
  const color = tone === 'danger' ? c.danger : tone === 'muted' ? c.ink2 : c.brand;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => [styles.textBtn, (pressed || disabled) && { opacity: 0.6 }]}
    >
      {icon && <Ionicons name={icon} size={16} color={color} />}
      <Text style={{ fontFamily: font.medium, fontSize: 14, color }}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  badge,
  color,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  badge?: boolean;
  color?: string;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => [styles.iconBtn, pressed && { backgroundColor: c.surface2 }]}
    >
      <Ionicons name={icon} size={22} color={color ?? c.ink2} />
      {badge && <View style={[styles.badge, { backgroundColor: c.danger, borderColor: c.surface }]} />}
    </Pressable>
  );
}

/* ================= Wadah ================= */

/** Latar layar. */
export function Screen({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return <View style={[{ flex: 1, backgroundColor: c.bg }, style]}>{children}</View>;
}

/** ScrollView dengan padding konten standar. */
export function Content({
  children,
  gap = 12,
  contentContainerStyle,
  scrollRef,
  ...rest
}: ScrollViewProps & { gap?: number; /** Opsional: ref ScrollView (dipakai coachmark untuk menggulir). */ scrollRef?: React.ComponentProps<typeof ScrollView>['ref'] }) {
  return (
    <ScrollView
      ref={scrollRef}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      {...rest}
      contentContainerStyle={[{ padding: 16, paddingTop: 20, paddingBottom: 32, gap }, contentContainerStyle]}
    >
      {children}
    </ScrollView>
  );
}

export function Card({ children, style, selected }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; selected?: boolean }) {
  const { c } = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: c.surface, borderColor: selected ? c.brand : c.line },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Kumpulan baris dalam satu kartu dengan garis pemisah. */
export function ListGroup({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={[styles.group, { backgroundColor: c.surface, borderColor: c.line }, style]}>
      {items.map((child, i) => (
        <View key={i} style={i > 0 ? { borderTopWidth: 1, borderTopColor: c.line } : undefined}>
          {child}
        </View>
      ))}
    </View>
  );
}

type RowProps = {
  onPress?: () => void;
  leading?: React.ReactNode;
  title: string;
  subtitle?: string;
  meta?: string;
  trailing?: React.ReactNode;
  chevron?: boolean;
  selected?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  alignTop?: boolean;
};

export function Row({ onPress, leading, title, subtitle, meta, trailing, chevron, selected, disabled, accessibilityLabel, alignTop }: RowProps) {
  const { c } = useTheme();
  const body = (
    <>
      {leading}
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Txt variant="rowTitle" numberOfLines={2}>
          {title}
        </Txt>
        {subtitle ? <Txt variant="sub">{subtitle}</Txt> : null}
        {meta ? (
          <Txt variant="meta" numberOfLines={1}>
            {meta}
          </Txt>
        ) : null}
      </View>
      {trailing}
      {chevron && <Ionicons name="chevron-forward" size={20} color={c.ink3} />}
    </>
  );
  const base = [styles.row, alignTop && { alignItems: 'flex-start' as const }, selected && { backgroundColor: c.brandTint }];
  if (!onPress) return <View style={base}>{body}</View>;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ selected: !!selected, disabled: !!disabled }}
      style={({ pressed }) => [...base, pressed && { backgroundColor: c.surface2 }, disabled && { opacity: 0.5 }]}
    >
      {body}
    </Pressable>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return <View style={[{ height: 1, backgroundColor: c.line }, style]} />;
}

/** Kotak inisial (produk) atau angka langkah. */
export function Tile({ text, tone = 'neutral', size = 40 }: { text: string; tone?: 'brand' | 'neutral'; size?: number }) {
  const { c } = useTheme();
  const on = tone === 'brand';
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius.md,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: on ? c.brand : c.neutralTile,
        borderWidth: on ? 0 : 1,
        borderColor: c.line,
      }}
    >
      <Text style={{ fontFamily: font.semibold, fontSize: 14, color: on ? c.onBrand : c.ink2 }}>{text}</Text>
    </View>
  );
}

export function Step({ n }: { n: number | string }) {
  const { c } = useTheme();
  return (
    <View style={{ width: 28, height: 28, borderRadius: radius.sm, backgroundColor: c.brandTint, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: font.monoMedium, fontSize: 13, color: c.brand }}>{n}</Text>
    </View>
  );
}

/* ================= Status ================= */

export type Tone = 'neutral' | 'brand' | 'ok' | 'warn' | 'danger';

export function toneColors(tone: Tone, c: Palette) {
  switch (tone) {
    case 'brand':
      return { fg: c.brand, bg: c.brandTint, line: c.brandTintLine };
    case 'ok':
      return { fg: c.ok, bg: c.okBg, line: c.okLine };
    case 'warn':
      return { fg: c.warn, bg: c.warnBg, line: c.warnLine };
    case 'danger':
      return { fg: c.danger, bg: c.dangerBg, line: c.dangerLine };
    default:
      return { fg: c.ink2, bg: c.surface2, line: c.line };
  }
}

/** Warna status hasil uji. */
export function resultTone(r: string | null | undefined): Tone {
  return r === 'Pass' ? 'ok' : r === 'Fail' ? 'danger' : r === 'Blocked' ? 'warn' : 'neutral';
}

export function Tag({ label, tone = 'neutral', mono }: { label: string; tone?: Tone; mono?: boolean }) {
  const { c } = useTheme();
  const t = toneColors(tone, c);
  return (
    <View style={[styles.tag, { backgroundColor: t.bg, borderColor: t.line }]}>
      <Text numberOfLines={1} style={{ fontFamily: mono ? font.mono : font.medium, fontSize: 11, color: t.fg }}>
        {label}
      </Text>
    </View>
  );
}

export function StatusDot({ label, tone }: { label: string; tone: Tone }) {
  const { c } = useTheme();
  const t = toneColors(tone, c);
  const color = tone === 'neutral' ? c.ink3 : t.fg;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }} />
      <Text style={{ fontFamily: font.medium, fontSize: 12, color }}>{label}</Text>
    </View>
  );
}

/** Deretan angka ringkasan dengan garis pemisah. Taruh sebagai anak terakhir Card agar menempel ke tepi. */
export function Stats({ items, flush = true }: { items: { label: string; value: number | string; tone?: Tone; wrap?: boolean }[]; flush?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={[{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: c.line }, flush && { marginHorizontal: -14, marginBottom: -14 }]}>
      {items.map((it, i) => {
        const t = toneColors(it.tone ?? 'neutral', c);
        return (
          <View
            key={it.label}
            accessible
            accessibilityLabel={`${it.label}: ${it.value}`}
            style={{ flex: 1, paddingVertical: 12, paddingLeft: 12, paddingRight: 6, borderLeftWidth: i ? 1 : 0, borderLeftColor: c.line, gap: 2 }}
          >
            <Text style={{ fontFamily: font.monoMedium, fontSize: 20, color: c.ink }}>{it.value}</Text>
            <Text numberOfLines={it.wrap ? undefined : 1} style={{ fontFamily: font.regular, fontSize: 12, color: it.tone && it.tone !== 'neutral' ? t.fg : c.ink3 }}>
              {it.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export function ProgressBar({ value }: { value: number }) {
  const { c } = useTheme();
  const pct = Math.max(0, Math.min(100, value));
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }} style={{ height: 6, borderRadius: 3, backgroundColor: c.line, overflow: 'hidden' }}>
      <View style={{ width: `${pct}%`, height: '100%', backgroundColor: c.brand }} />
    </View>
  );
}

export function SectionLabel({ text, count, right }: { text: string; count?: number; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
      <Txt variant="label" accessibilityRole="header">
        {text}
      </Txt>
      {right ?? (count !== undefined ? <Txt variant="meta">{count}</Txt> : null)}
    </View>
  );
}

export function EmptyState({ title, body, action }: { title?: string; body: string; action?: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={[styles.empty, { borderColor: c.lineStrong, backgroundColor: c.surface }]}>
      {title ? <Txt variant="rowTitle">{title}</Txt> : null}
      <Txt variant="body">{body}</Txt>
      {action}
    </View>
  );
}

export function Notice({ text, tone = 'danger', icon }: { text: string; tone?: Tone; icon?: IconName }) {
  const { c } = useTheme();
  const t = toneColors(tone, c);
  return (
    <View accessibilityRole={tone === 'danger' ? 'alert' : undefined} style={[styles.notice, { backgroundColor: t.bg, borderColor: t.line }]}>
      {icon && <Ionicons name={icon} size={16} color={t.fg} style={{ marginTop: 1 }} />}
      <Text style={{ flex: 1, fontFamily: font.regular, fontSize: 13, lineHeight: 19, color: t.fg }}>{text}</Text>
    </View>
  );
}

export function ErrorText({ text }: { text?: string | null }) {
  const { c } = useTheme();
  if (!text) return null;
  return (
    <Text accessibilityRole="alert" style={{ fontFamily: font.regular, fontSize: 13, lineHeight: 19, color: c.danger }}>
      {text}
    </Text>
  );
}

/* ================= App bar ================= */

type AppBarProps = {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  backLabel?: string;
  right?: React.ReactNode;
  left?: React.ReactNode;
  border?: boolean;
  /** Tambah padding safe-area atas. Matikan jika sudah ada header lain di atasnya. */
  safeTop?: boolean;
  /** Judul dan subtitle dibungkus ke baris berikutnya, tidak dipotong. Default: dipotong satu baris. */
  wrapTitle?: boolean;
  /** Opsional. Elemen kecil (mis. Tag status) sebaris di depan subtitle. */
  badge?: React.ReactNode;
};

export function AppBar({
  title,
  subtitle,
  badge,
  onBack,
  backLabel,
  right,
  left,
  border = true,
  safeTop = true,
  wrapTitle = false,
}: AppBarProps) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.appbar,
        { backgroundColor: c.surface, borderBottomColor: border ? c.line : 'transparent', paddingTop: (safeTop ? insets.top : 0) + 10 },
      ]}
    >
      {onBack && (
        <Pressable
          onPress={onBack}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={backLabel ?? 'Kembali'}
          style={({ pressed }) => [styles.back, pressed && { backgroundColor: c.surface2 }]}
        >
          <Ionicons name="chevron-back" size={22} color={c.brand} />
        </Pressable>
      )}
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt variant="title" numberOfLines={wrapTitle ? undefined : 1} accessibilityRole="header">
          {title}
        </Txt>
        {badge ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
            {badge}
            {subtitle ? (
              <Txt variant="subtitle" numberOfLines={wrapTitle ? undefined : 1} style={{ flexShrink: 1 }}>
                {subtitle}
              </Txt>
            ) : null}
          </View>
        ) : subtitle ? (
          <Txt variant="subtitle" numberOfLines={wrapTitle ? undefined : 1}>
            {subtitle}
          </Txt>
        ) : null}
      </View>
      {right}
    </View>
  );
}

/* ================= Form ================= */

export function Field({ label, error, hint, children, nativeID }: { label?: string; error?: string | null; hint?: string; children: React.ReactNode; nativeID?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <Text nativeID={nativeID} style={{ fontFamily: font.medium, fontSize: 13, color: c.ink }}>
          {label}
        </Text>
      ) : null}
      {children}
      {hint && !error ? <Txt variant="small">{hint}</Txt> : null}
      <ErrorText text={error} />
    </View>
  );
}

type InputProps = TextInputProps & { invalid?: boolean; mono?: boolean; multilineMinHeight?: number };

export type InputRef = React.ComponentRef<typeof TextInput>;

export const Input = forwardRef<InputRef, InputProps>(function Input(
  { invalid, mono, multiline, multilineMinHeight = 84, style, onFocus, onBlur, editable = true, ...rest },
  ref,
) {
  const { c } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      ref={ref}
      placeholderTextColor={c.placeholder}
      selectionColor={c.brand}
      editable={editable}
      multiline={multiline}
      textAlignVertical={multiline ? 'top' : 'center'}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
      style={[
        styles.input,
        {
          color: c.ink,
          backgroundColor: editable ? c.surface : c.surface2,
          borderColor: invalid ? c.danger : focused ? c.brand : c.lineStrong,
          fontFamily: mono ? font.mono : font.regular,
        },
        focused && { borderWidth: 2, paddingHorizontal: 13 },
        multiline && { minHeight: multilineMinHeight, paddingTop: 12, paddingBottom: 12, height: undefined },
        style,
      ]}
      {...rest}
    />
  );
});

/** Pilihan satu dari beberapa (mis. Aktif/Arsip, bahasa, tema). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  accessibilityLabel?: string;
}) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={accessibilityLabel} style={[styles.seg, { backgroundColor: c.neutralTile }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => {
              if (!on) haptic.select();
              onChange(o.value);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={[styles.segItem, on && { backgroundColor: c.surface, ...styles.segShadow }]}
          >
            <Text numberOfLines={1} style={{ fontFamily: on ? font.semibold : font.medium, fontSize: 13, color: on ? c.ink : c.ink2 }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Chip pilihan. `tone` mewarnai keadaan terpilih (mis. Pass hijau, Fail merah). */
export function Chip({
  label,
  selected,
  onPress,
  tone = 'brand',
  disabled,
  icon,
  flex,
  accessibilityLabel,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  tone?: Tone;
  disabled?: boolean;
  icon?: IconName;
  flex?: boolean;
  accessibilityLabel?: string;
}) {
  const { c } = useTheme();
  const t = toneColors(tone, c);
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onPress?.();
      }}
      disabled={disabled || !onPress}
      accessibilityRole="radio"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: !!selected, checked: !!selected, disabled: !!disabled }}
      style={({ pressed }) => [
        styles.chip,
        flex && { flex: 1 },
        { borderColor: selected ? t.fg : c.lineStrong, backgroundColor: selected ? t.bg : c.surface },
        selected && { borderWidth: 1.5 },
        (pressed || disabled) && { opacity: 0.7 },
      ]}
    >
      {icon && <Ionicons name={icon} size={16} color={selected ? t.fg : c.ink2} />}
      <Text numberOfLines={1} style={{ fontFamily: selected ? font.semibold : font.medium, fontSize: 13, color: selected ? t.fg : c.ink }}>
        {label}
      </Text>
    </Pressable>
  );
}

/* ================= Gerak ================= */

/** Masuk halus (fade + geser 8px). Ganti `key` di induk untuk memutar ulang saat pindah layar. */
export function FadeIn({ children, style, delay = 0 }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; delay?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 180, delay, useNativeDriver: true }).start();
  }, [v, delay]);
  return (
    <Animated.View
      style={[
        { flex: 1, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] },
        style,
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Kerangka konten saat memuat. */
export function Skeleton({ height = 16, width = '100%', style }: { height?: number; width?: number | `${number}%`; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const v = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 600, useNativeDriver: true }),
        Animated.timing(v, { toValue: 0.5, duration: 600, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return <Animated.View style={[{ height, width, borderRadius: radius.sm, backgroundColor: c.skeleton, opacity: v }, style]} />;
}

export function LoadingSkeleton({ label }: { label: string }) {
  return (
    <View accessible accessibilityLabel={label} style={{ padding: 16, paddingTop: 20, gap: 12 }}>
      <Skeleton height={14} width="40%" />
      <Skeleton height={72} />
      <Skeleton height={14} width="30%" style={{ marginTop: 12 }} />
      <Skeleton height={120} />
      <Skeleton height={56} />
    </View>
  );
}

/* ================= Style ================= */

const styles = StyleSheet.create({
  btn: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  btnSm: { minHeight: 36, borderRadius: radius.sm, paddingHorizontal: 12 },
  textBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6 },
  iconBtn: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 9, right: 10, width: 9, height: 9, borderRadius: 5, borderWidth: 2 },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: 14, gap: 10 },
  group: { borderWidth: 1, borderRadius: radius.lg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  tag: { borderWidth: 1, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, alignSelf: 'flex-start' },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: radius.lg, paddingVertical: 24, paddingHorizontal: 18, gap: 8 },
  notice: { flexDirection: 'row', gap: 8, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10 },
  appbar: { borderBottomWidth: 1, paddingHorizontal: 16, paddingBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56 },
  back: { width: 40, height: 40, marginLeft: -8, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 48, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 14, fontSize: 15 },
  seg: { flexDirection: 'row', borderRadius: radius.md, padding: 3 },
  segItem: { flex: 1, minHeight: 34, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  segShadow: { shadowColor: '#061B3A', shadowOpacity: 0.08, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: radius.md, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
});
