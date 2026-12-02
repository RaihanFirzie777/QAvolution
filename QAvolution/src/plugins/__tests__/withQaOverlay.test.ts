/**
 * Phase 6, task 2.10: uji entri manifest dari config plugin with-qa-overlay.
 * Requirements: 1.1, 5.2, 7.1
 */
type Named = { $: Record<string, string>; property?: Named[] };
type Manifest = {
  manifest: {
    'uses-permission'?: Named[];
    application?: { $: Record<string, string>; service?: Named[]; activity?: Named[] }[];
  };
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const plugin = require('../../../plugins/with-qa-overlay') as {
  addOverlayManifestEntries: (m: Manifest) => Manifest;
  OVERLAY_PERMISSIONS: string[];
};
const { addOverlayManifestEntries, OVERLAY_PERMISSIONS } = plugin;

const SERVICE = 'id.co.bri.qavolution.overlay.OverlayService';
const ACTIVITY = 'id.co.bri.qavolution.overlay.CaptureConsentActivity';

function sampleManifest(): Manifest {
  return {
    manifest: {
      'uses-permission': [{ $: { 'android:name': 'android.permission.INTERNET' } }],
      application: [
        {
          $: { 'android:name': '.MainApplication' },
          activity: [{ $: { 'android:name': '.MainActivity' } }],
        },
      ],
    },
  };
}

const names = (list: Named[] | undefined) => (list ?? []).map((i) => i.$['android:name']);

describe('addOverlayManifestEntries', () => {
  it('menambah permission, service, dan activity tanpa menghapus entri lama', () => {
    const { manifest } = addOverlayManifestEntries(sampleManifest());
    const permissions = names(manifest['uses-permission']);
    expect(permissions).toContain('android.permission.INTERNET');
    for (const p of OVERLAY_PERMISSIONS) expect(permissions).toContain(p);
    expect(permissions).toContain('android.permission.SYSTEM_ALERT_WINDOW');

    const app = manifest.application![0];
    expect(app.$['android:name']).toBe('.MainApplication');
    expect(names(app.activity)).toEqual(['.MainActivity', ACTIVITY]);
    expect(names(app.service)).toEqual([SERVICE]);
  });

  it('mengatur service dan activity sesuai desain', () => {
    const app = addOverlayManifestEntries(sampleManifest()).manifest.application![0];
    const service = app.service![0];
    expect(service.$['android:exported']).toBe('false');
    expect(service.$['android:foregroundServiceType']).toBe('specialUse|mediaProjection');
    expect(service.property![0].$['android:name']).toBe(
      'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE',
    );
    expect(service.property![0].$['android:value']).toBeTruthy();

    const activity = app.activity!.find((a) => a.$['android:name'] === ACTIVITY)!;
    expect(activity.$['android:exported']).toBe('false');
    expect(activity.$['android:theme']).toBe('@android:style/Theme.Translucent.NoTitleBar');
  });

  it('idempoten: panggilan kedua tidak mengubah hasil dan tanpa duplikasi', () => {
    const once = addOverlayManifestEntries(sampleManifest());
    const snapshot = JSON.parse(JSON.stringify(once));
    const twice = addOverlayManifestEntries(once);
    expect(twice).toEqual(snapshot);

    const permissions = names(twice.manifest['uses-permission']);
    expect(new Set(permissions).size).toBe(permissions.length);
    expect(names(twice.manifest.application![0].service)).toHaveLength(1);
    expect(names(twice.manifest.application![0].activity).filter((n) => n === ACTIVITY)).toHaveLength(1);
  });

  it('tidak menduplikasi permission yang sudah ada', () => {
    const m = sampleManifest();
    m.manifest['uses-permission']!.push({ $: { 'android:name': 'android.permission.SYSTEM_ALERT_WINDOW' } });
    const permissions = names(addOverlayManifestEntries(m).manifest['uses-permission']);
    expect(permissions.filter((n) => n === 'android.permission.SYSTEM_ALERT_WINDOW')).toHaveLength(1);
  });

  it('menangani manifest kosong tanpa uses-permission dan application', () => {
    const { manifest } = addOverlayManifestEntries({ manifest: {} });
    expect(names(manifest['uses-permission'])).toEqual(OVERLAY_PERMISSIONS);
    expect(names(manifest.application![0].service)).toEqual([SERVICE]);
    expect(names(manifest.application![0].activity)).toEqual([ACTIVITY]);
  });
});
