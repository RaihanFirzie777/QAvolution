// Splash animasi. Frame pertama sama persis dengan assets/splash.png (resizeMode "contain"),
// sehingga pergantian dari splash statis tidak terlihat. Lalu:
//   1) centang memantul ("test passed"), 2) wordmark memudar & logo mengecil sedikit,
//   3) logo membesar dan latar biru memudar, menampilkan aplikasi di belakangnya.
// Jika "Kurangi gerakan" aktif di HP, hanya memudar singkat.
import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { BrandGlyph, Wordmark } from './Brand';
import { BRAND } from '../../theme/palette';

// Ukuran & posisi dalam piksel splash.png (1242 x 2688), diukur dari gambar.
const IMG_W = 1242;
const IMG_H = 2688;
const GLYPH = { left: 461.7, top: 1080.1, size: 318.7 }; // kotak viewBox 0 0 256 256
const WORD = { left: 362, top: 1468, width: 518 };

type Props = {
  /** Dipanggil setelah frame pertama tampil (untuk menyembunyikan splash bawaan). */
  onReady?: () => void;
  /** Dipanggil saat animasi selesai; komponen boleh dilepas. */
  onDone: () => void;
  label?: string;
};

export default function AnimatedSplash({ onReady, onDone, label }: Props) {
  const { width: W, height: H } = useWindowDimensions();
  const k = Math.min(W / IMG_W, H / IMG_H);
  const ox = (W - IMG_W * k) / 2;
  const oy = (H - IMG_H * k) / 2;

  const bg = useRef(new Animated.Value(1)).current;
  const glyphScale = useRef(new Animated.Value(1)).current;
  const glyphOpacity = useRef(new Animated.Value(1)).current;
  const checkScale = useRef(new Animated.Value(1)).current;
  const word = useRef(new Animated.Value(1)).current;
  const started = useRef(false);

  const start = () => {
    if (started.current) return;
    started.current = true;
    onReady?.();
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        const fade = Animated.timing(bg, { toValue: 0, duration: 260, useNativeDriver: true });
        if (reduce) {
          Animated.sequence([Animated.delay(250), fade]).start(() => onDone());
          return;
        }
        Animated.sequence([
          Animated.delay(150),
          // 1) centang memantul
          Animated.sequence([
            Animated.timing(checkScale, { toValue: 1.22, duration: 170, easing: Easing.out(Easing.quad), useNativeDriver: true }),
            Animated.spring(checkScale, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }),
          ]),
          // 2) wordmark hilang, logo ambil ancang-ancang
          Animated.parallel([
            Animated.timing(word, { toValue: 0, duration: 220, easing: Easing.in(Easing.quad), useNativeDriver: true }),
            Animated.timing(glyphScale, { toValue: 0.9, duration: 240, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          ]),
          // 3) logo membesar, latar memudar
          Animated.parallel([
            Animated.timing(glyphScale, { toValue: 7, duration: 420, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
            Animated.timing(glyphOpacity, { toValue: 0, duration: 360, delay: 60, useNativeDriver: true }),
            Animated.timing(bg, { toValue: 0, duration: 380, delay: 80, useNativeDriver: true }),
          ]),
        ]).start(() => onDone());
      });
  };

  // Batas aman: jangan pernah menahan pengguna lebih dari 3 detik.
  useEffect(() => {
    const t = setTimeout(onDone, 3000);
    return () => clearTimeout(t);
  }, [onDone]);

  const g = GLYPH.size * k;
  return (
    <Animated.View
      onLayout={start}
      accessible
      accessibilityLabel={label}
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: BRAND.nusantaraBlue, opacity: bg, zIndex: 100, elevation: 100 }]}
    >
      <Animated.View
        style={{
          position: 'absolute',
          left: ox + GLYPH.left * k,
          top: oy + GLYPH.top * k,
          width: g,
          height: g,
          opacity: glyphOpacity,
          transform: [{ scale: glyphScale }],
        }}
      >
        <View style={StyleSheet.absoluteFill}>
          <BrandGlyph size={g} part="q" />
        </View>
        <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: '61% 59%', transform: [{ scale: checkScale }] }]}>
          <BrandGlyph size={g} part="check" />
        </Animated.View>
      </Animated.View>
      <Animated.View
        style={{
          position: 'absolute',
          left: ox + WORD.left * k,
          top: oy + WORD.top * k,
          opacity: word,
          transform: [{ translateY: word.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
        }}
      >
        <Wordmark width={WORD.width * k} tone="inverse" />
      </Animated.View>
    </Animated.View>
  );
}
