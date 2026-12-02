// Penanda evidence: tester menggambar lingkaran, kotak, panah, atau coretan bebas di atas
// screenshot, lalu hasilnya digabung menjadi gambar baru (gambar asli tidak diubah).
// Gambar digabung dengan react-native-view-shot; bentuk digambar dengan react-native-svg.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import Svg, { Ellipse, Line, Path, Rect } from 'react-native-svg';
import { captureRef } from 'react-native-view-shot';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Chip, ErrorText, IconButton, Txt } from './ui';
import { useTheme } from '../theme/ThemeProvider';
import { font } from '../theme/palette';
import { useI18n } from '../i18n/I18nProvider';
import { haptic } from '../utils/haptics';

export type ShapeTool = 'ellipse' | 'rect' | 'arrow' | 'pen';

type Point = { x: number; y: number };
type Shape =
  | { kind: 'ellipse' | 'rect' | 'arrow'; a: Point; b: Point; color: string }
  | { kind: 'pen'; points: Point[]; color: string };

// Warna tinta penanda. Sengaja tetap (tidak ikut tema) agar terlihat di atas screenshot apa pun.
export const INK = [
  { key: 'red', color: '#F04438' },
  { key: 'yellow', color: '#FDB022' },
  { key: 'white', color: '#FFFFFF' },
] as const;

const STROKE = 4;
const MAX_OUTPUT = 2048; // sisi terpanjang gambar hasil (piksel)
const CANVAS_BG = '#000000';

type Props = {
  /** Uri gambar evidence yang akan ditandai; null menutup penanda. */
  uri: string | null;
  onCancel: () => void;
  /** Dipanggil dengan uri file sementara hasil gabungan (jpg). */
  onSave: (tempUri: string) => Promise<void> | void;
};

function arrowHead(a: Point, b: Point): string {
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const len = 18;
  const spread = Math.PI / 7;
  const p1 = { x: b.x - len * Math.cos(angle - spread), y: b.y - len * Math.sin(angle - spread) };
  const p2 = { x: b.x - len * Math.cos(angle + spread), y: b.y - len * Math.sin(angle + spread) };
  return `M${p1.x},${p1.y} L${b.x},${b.y} L${p2.x},${p2.y}`;
}

function penPath(points: Point[]): string {
  if (points.length === 0) return '';
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
}

function ShapeView({ s }: { s: Shape }) {
  const common = { stroke: s.color, strokeWidth: STROKE, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (s.kind === 'pen') return <Path d={penPath(s.points)} {...common} />;
  const x = Math.min(s.a.x, s.b.x);
  const y = Math.min(s.a.y, s.b.y);
  const w = Math.abs(s.b.x - s.a.x);
  const h = Math.abs(s.b.y - s.a.y);
  if (s.kind === 'rect') return <Rect x={x} y={y} width={w} height={h} rx={4} {...common} />;
  if (s.kind === 'ellipse') return <Ellipse cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} {...common} />;
  return (
    <>
      <Line x1={s.a.x} y1={s.a.y} x2={s.b.x} y2={s.b.y} {...common} />
      <Path d={arrowHead(s.a, s.b)} {...common} />
    </>
  );
}

export default function EvidenceAnnotator({ uri, onCancel, onSave }: Props) {
  const { c } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const canvasRef = useRef<View>(null);

  const [tool, setTool] = useState<ShapeTool>('ellipse');
  const [ink, setInk] = useState<string>(INK[0].color);
  const [shapes, setShapes] = useState<Shape[]>([]);
  const [draft, setDraft] = useState<Shape | null>(null);
  const [area, setArea] = useState<{ w: number; h: number } | null>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Nilai terbaru untuk PanResponder (dibuat sekali).
  const toolRef = useRef(tool);
  toolRef.current = tool;
  const inkRef = useRef(ink);
  inkRef.current = ink;
  const draftRef = useRef<Shape | null>(null);

  // Reset setiap kali gambar baru dibuka.
  useEffect(() => {
    setShapes([]);
    setDraft(null);
    draftRef.current = null;
    setError(null);
    setSaving(false);
    setNatural(null);
    if (!uri) return;
    Image.getSize(
      uri,
      (w, h) => setNatural({ w, h }),
      () => setError(t('cmp.annot.loadFail')),
    );
  }, [uri, t]);

  // Ukuran kanvas = gambar di-"contain" ke area yang tersedia.
  const canvas = useMemo(() => {
    if (!area || !natural) return null;
    const k = Math.min(area.w / natural.w, area.h / natural.h);
    return { w: Math.floor(natural.w * k), h: Math.floor(natural.h * k) };
  }, [area, natural]);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (e) => {
          const p = { x: e.nativeEvent.locationX, y: e.nativeEvent.locationY };
          const s: Shape =
            toolRef.current === 'pen'
              ? { kind: 'pen', points: [p], color: inkRef.current }
              : { kind: toolRef.current, a: p, b: p, color: inkRef.current };
          draftRef.current = s;
          setDraft(s);
        },
        onPanResponderMove: (e) => {
          const cur = draftRef.current;
          if (!cur) return;
          const p = { x: e.nativeEvent.locationX, y: e.nativeEvent.locationY };
          const next: Shape = cur.kind === 'pen' ? { ...cur, points: [...cur.points, p] } : { ...cur, b: p };
          draftRef.current = next;
          setDraft(next);
        },
        onPanResponderRelease: () => {
          const cur = draftRef.current;
          draftRef.current = null;
          setDraft(null);
          if (!cur) return;
          // Abaikan ketukan tanpa geser.
          const tiny =
            cur.kind === 'pen'
              ? cur.points.length < 2
              : Math.abs(cur.b.x - cur.a.x) < 6 && Math.abs(cur.b.y - cur.a.y) < 6;
          if (tiny) return;
          haptic.select();
          setShapes((prev) => [...prev, cur]);
        },
        onPanResponderTerminate: () => {
          draftRef.current = null;
          setDraft(null);
        },
      }),
    [],
  );

  const save = async () => {
    if (!canvas || !natural || shapes.length === 0 || saving) return;
    setSaving(true);
    setError(null);
    try {
      const k = Math.min(1, MAX_OUTPUT / Math.max(natural.w, natural.h));
      const out = await captureRef(canvasRef, {
        format: 'jpg',
        quality: 0.92,
        result: 'tmpfile',
        width: Math.round(natural.w * k),
        height: Math.round(natural.h * k),
      });
      await onSave(out);
      haptic.success();
    } catch {
      haptic.error();
      setError(t('cmp.annot.saveFail'));
    } finally {
      setSaving(false);
    }
  };

  const tools: { key: ShapeTool; label: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[] = [
    { key: 'ellipse', label: t('cmp.annot.ellipse'), icon: 'ellipse-outline' },
    { key: 'rect', label: t('cmp.annot.rect'), icon: 'square-outline' },
    { key: 'arrow', label: t('cmp.annot.arrow'), icon: 'arrow-forward-outline' },
    { key: 'pen', label: t('cmp.annot.pen'), icon: 'brush-outline' },
  ];

  return (
    <Modal visible={uri !== null} animationType="slide" onRequestClose={onCancel} statusBarTranslucent>
      <View style={[styles.fill, { backgroundColor: CANVAS_BG }]}>
        {/* Bar atas */}
        <View style={[styles.top, { paddingTop: insets.top + 8, backgroundColor: c.surface, borderBottomColor: c.line }]}>
          <IconButton icon="close" label={t('common.cancel')} onPress={onCancel} />
          <Txt variant="title" style={{ flex: 1 }} accessibilityRole="header">
            {t('cmp.annot.title')}
          </Txt>
          <IconButton
            icon="arrow-undo-outline"
            label={t('cmp.annot.undo')}
            onPress={() => setShapes((prev) => prev.slice(0, -1))}
          />
          <IconButton icon="trash-outline" label={t('cmp.annot.clear')} onPress={() => setShapes([])} />
        </View>

        {/* Kanvas */}
        <View
          style={styles.area}
          onLayout={(e: LayoutChangeEvent) => {
            const { width, height } = e.nativeEvent.layout;
            setArea({ w: width - 16, h: height - 16 });
          }}
        >
          {uri && canvas ? (
            <View
              ref={canvasRef}
              collapsable={false}
              style={{ width: canvas.w, height: canvas.h, backgroundColor: CANVAS_BG }}
              {...responder.panHandlers}
              accessible
              accessibilityLabel={t('cmp.annot.canvasA11y')}
            >
              <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                <Image source={{ uri }} style={{ width: canvas.w, height: canvas.h }} resizeMode="contain" />
              </View>
              <Svg pointerEvents="none" width={canvas.w} height={canvas.h} style={StyleSheet.absoluteFill}>
                {shapes.map((s, i) => (
                  <ShapeView key={i} s={s} />
                ))}
                {draft ? <ShapeView s={draft} /> : null}
              </Svg>
            </View>
          ) : error ? null : (
            <ActivityIndicator color="#FFFFFF" />
          )}
        </View>

        {/* Bar bawah */}
        <View style={[styles.bottom, { paddingBottom: insets.bottom + 12, backgroundColor: c.surface, borderTopColor: c.line }]}>
          <View style={styles.row}>
            {tools.map((tl) => (
              <Chip
                key={tl.key}
                label={tl.label}
                icon={tl.icon}
                selected={tool === tl.key}
                onPress={() => setTool(tl.key)}
                flex
              />
            ))}
          </View>
          <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={t('cmp.annot.color')}>
            <Text style={[styles.colorLabel, { color: c.ink2 }]}>{t('cmp.annot.color')}</Text>
            {INK.map((k) => {
              const on = ink === k.color;
              return (
                <Pressable
                  key={k.key}
                  onPress={() => {
                    haptic.select();
                    setInk(k.color);
                  }}
                  accessibilityRole="radio"
                  accessibilityLabel={t(`cmp.annot.color.${k.key}`)}
                  accessibilityState={{ selected: on, checked: on }}
                  style={[styles.swatchWrap, { borderColor: on ? c.brand : 'transparent' }]}
                >
                  <View style={[styles.swatch, { backgroundColor: k.color, borderColor: c.lineStrong }]} />
                </Pressable>
              );
            })}
            <View style={{ flex: 1 }} />
            <Txt variant="meta">{t('cmp.annot.count', { n: shapes.length })}</Txt>
          </View>
          <ErrorText text={error} />
          <Button
            label={t('cmp.annot.save')}
            icon="checkmark"
            onPress={save}
            loading={saving}
            disabled={shapes.length === 0 || !canvas}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingBottom: 8, borderBottomWidth: 1 },
  area: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 8 },
  bottom: { paddingHorizontal: 16, paddingTop: 12, gap: 12, borderTopWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  colorLabel: { fontFamily: font.medium, fontSize: 13, marginRight: 4 },
  swatchWrap: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 26, height: 26, borderRadius: 13, borderWidth: 1 },
});
