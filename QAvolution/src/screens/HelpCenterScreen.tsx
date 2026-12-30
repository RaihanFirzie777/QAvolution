// src/screens/HelpCenterScreen.tsx
// Phase 11 Part 2 task 24.1 (Requirement 16): Pusat Bantuan. Daftar bagian dengan satu bagian terbuka sekaligus
// (toggleOpenId), termasuk template spreadsheet dengan tombol Buka dan Salin link.
// Dibuka dari Profile sebagai layar di atas tab; back sistem menutupnya lewat OverlayStack (lihat ProfileScreen).

import React, { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';

import { useCoachmark } from '../components/coach/CoachmarkProvider';
import CoachTarget from '../components/coach/CoachTarget';
import { useCoachScroller } from '../components/coach/useCoachScroller';
import { useSnackbar } from '../components/SnackbarProvider';
import { AppBar, Button, Content, Screen, Txt } from '../components/ui';
import { COACH_SCREEN_STEPS } from '../constants/coachSteps';
import { HELP_TEMPLATE_URL, helpSections, type HelpSection, type HelpSectionId } from '../constants/help';
import { useScreenTour } from '../hooks/useScreenTour';
import { useI18n } from '../i18n/I18nProvider';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/palette';
import { toggleOpenId } from '../utils/accordion';
import { followUpTourReady, loadScreenSeen, screenScope, tourEnded } from '../utils/coachmark';
import { haptic } from '../utils/haptics';
import { REQUIRED_HEADERS, TEMPLATE_FIELDS } from '../utils/scenarioImport';

export type HelpCenterScreenProps = {
  /** Tombol kembali AppBar; menutup layar. */
  onBack: () => void;
};

const useStyles = makeStyles((c) => ({
  wrap: {
    backgroundColor: c.surface,
    borderColor: c.line,
    borderWidth: 1,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 },
  detail: { borderTopColor: c.line, borderTopWidth: 1, padding: 14, gap: 14 },
  linkBox: {
    backgroundColor: c.surface2,
    borderColor: c.line,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 10,
    gap: 4,
  },
}));

/** Alat template: link, tombol Buka template dan Salin link, serta daftar kolom wajib (Requirement 16.2). */
function TemplateTools() {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  const snackbar = useSnackbar();
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  async function openTemplate() {
    try {
      await Linking.openURL(HELP_TEMPLATE_URL);
    } catch {
      if (mountedRef.current) {
        haptic.error();
        snackbar.show(t('help.template.openFailed'));
      }
    }
  }

  async function copyTemplate() {
    let ok = true;
    try {
      await Clipboard.setStringAsync(HELP_TEMPLATE_URL);
    } catch {
      ok = false;
    }
    if (!mountedRef.current) return;
    if (ok) {
      haptic.success();
      snackbar.show(t('help.template.copied'));
    } else {
      haptic.error();
      snackbar.show(t('help.template.copyFailed'));
    }
  }

  return (
    <View style={{ gap: 12 }}>
      <View style={s.linkBox}>
        <Txt variant="label">{t('help.template.linkLabel')}</Txt>
        <Txt variant="meta" selectable>
          {HELP_TEMPLATE_URL}
        </Txt>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button
            label={t('help.template.open')}
            icon="open-outline"
            accessibilityLabel={t('help.template.openA11y')}
            onPress={() => void openTemplate()}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            label={t('help.template.copy')}
            variant="secondary"
            icon="copy-outline"
            accessibilityLabel={t('help.template.copyA11y')}
            onPress={() => void copyTemplate()}
          />
        </View>
      </View>
      <View style={{ gap: 4 }}>
        <Txt variant="label">{t('help.template.columns')}</Txt>
        {REQUIRED_HEADERS.map((name) => (
          <View key={name} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Ionicons name="checkmark-circle-outline" size={16} color={c.ok} />
            <Txt variant="mono" color={c.ink}>
              {name}
            </Txt>
          </View>
        ))}
        <Txt variant="sub">{t('help.template.optionalColumn', { name: TEMPLATE_FIELDS.jenis })}</Txt>
      </View>
    </View>
  );
}

function SectionBody({ section }: { section: HelpSection }) {
  const { t } = useI18n();
  return (
    <>
      {section.items.map((it, i) => (
        <View key={it.bodyKey} style={{ gap: 14 }}>
          <View style={{ gap: 3 }}>
            {it.headingKey ? <Txt variant="rowTitle">{t(it.headingKey)}</Txt> : null}
            <Txt variant="body">{t(it.bodyKey)}</Txt>
          </View>
          {section.id === 'template' && i === 0 ? <TemplateTools /> : null}
        </View>
      ))}
    </>
  );
}

/**
 * Sasaran coachmark per bagian (Requirement 17.2, 30.2). Setiap bagian punya sasaran; `start` tetap memakai id lama
 * `help.sections`. Lima bagian pertama disorot tur `help`, sisanya tur `helpMore` (COACH_SCREEN_STEPS).
 */
const COACH_ID_OF_SECTION: Readonly<Record<HelpSectionId, string>> = {
  start: 'help.sections',
  project: 'help.project',
  template: 'help.template',
  collab: 'help.collab',
  defect: 'help.defect',
  evidence: 'help.evidence',
  trasher: 'help.trasher',
  sqa: 'help.sqa',
  delete: 'help.delete',
  faq: 'help.faq',
};

/** ScrollView Pusat Bantuan juga dipakai tur `helpMore` untuk menggulir sasaran. */
const HELP_MORE_SCROLL_SCOPES = [screenScope('helpMore')] as const;
const HELP_SCOPE = screenScope('help');

function HelpSectionCard({
  section,
  expanded,
  onToggle,
}: {
  section: HelpSection;
  expanded: boolean;
  onToggle: () => void;
}) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  const title = t(section.titleKey);
  const coachId = COACH_ID_OF_SECTION[section.id];
  const card = (
    <View style={s.wrap}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={t('help.section.a11y', { title })}
        accessibilityState={{ expanded }}
        style={({ pressed }) => [s.header, pressed && { backgroundColor: c.surface2 }]}
      >
        <Txt variant="rowTitle" style={{ flex: 1, flexShrink: 1 }}>
          {title}
        </Txt>
        <Ionicons
          name="chevron-down"
          size={20}
          color={c.ink3}
          style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }}
        />
      </Pressable>
      {expanded ? (
        <View style={s.detail}>
          <SectionBody section={section} />
        </View>
      ) : null}
    </View>
  );
  return <CoachTarget id={coachId}>{card}</CoachTarget>;
}

export default function HelpCenterScreen({ onBack }: HelpCenterScreenProps) {
  const { t } = useI18n();
  const [openId, setOpenId] = useState<string | null>(null);
  const sections = helpSections();
  // Tur mini saat pertama kali dibuka (Requirement 17.2); penggulir terdaftar untuk kedua tur agar bagian bawah bisa
  // dijangkau.
  const coachScroll = useCoachScroller(screenScope('help'), HELP_MORE_SCROLL_SCOPES);
  useScreenTour('help', COACH_SCREEN_STEPS.help, true, 1);

  // Tur lanjutan `helpMore` (Requirement 30.3): mulai setelah tur `help` berakhir pada pembukaan ini (selesai,
  // dilewati, atau back), atau langsung bila `help` sudah dilihat sebelum layar dibuka (termasuk pengguna lama yang
  // sudah melihat tur `help` versi tiga langkah). Penanda `help` dibaca sekali saat layar dibuka; berakhirnya tur
  // dideteksi dari perubahan lingkup tur aktif, bukan dari penanda (penyimpanannya asinkron).
  const { active: coachActive } = useCoachmark();
  const activeMenu = coachActive?.menu ?? null;
  const prevMenuRef = useRef<string | null>(null);
  const [helpEnded, setHelpEnded] = useState(false);
  const [helpSeenAtOpen, setHelpSeenAtOpen] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    void loadScreenSeen('help').then((seen) => {
      if (alive) setHelpSeenAtOpen(seen);
    });
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (tourEnded(prevMenuRef.current, activeMenu, HELP_SCOPE)) setHelpEnded(true);
    prevMenuRef.current = activeMenu;
  }, [activeMenu]);
  const helpMoreReady = followUpTourReady({
    firstSeenAtOpen: helpSeenAtOpen,
    firstEnded: helpEnded,
    tourActive: activeMenu !== null,
  });
  useScreenTour('helpMore', COACH_SCREEN_STEPS.helpMore, helpMoreReady, 1);

  return (
    <Screen>
      <AppBar title={t('help.title')} onBack={onBack} backLabel={t('common.back')} />
      <Content {...coachScroll}>
        <Txt variant="sub">{t('help.intro')}</Txt>
        {sections.map((section) => (
          <HelpSectionCard
            key={section.id}
            section={section}
            expanded={openId === section.id}
            onToggle={() => setOpenId((prev) => toggleOpenId(prev, section.id))}
          />
        ))}
      </Content>
    </Screen>
  );
}
