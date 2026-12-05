/**
 * Config plugin Phase 6 (QA overlay).
 *
 * Plugin ini hanya menambah entri AndroidManifest: permission dan dua komponen
 * (OverlayService dan CaptureConsentActivity). Kode Kotlin tidak disalin di sini,
 * karena dimuat dari modul lokal `modules/qa-overlay/` lewat autolinking Expo.
 *
 * Plugin idempoten: entri yang sudah ada (dicek dari android:name) tidak diduplikasi.
 */
const { withAndroidManifest } = require('expo/config-plugins');

const ANDROID_NS = 'android:name';

const OVERLAY_PERMISSIONS = [
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION',
  'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
  'android.permission.POST_NOTIFICATIONS',
];

const OVERLAY_SERVICE = 'id.co.bri.qavolution.overlay.OverlayService';
const CONSENT_ACTIVITY = 'id.co.bri.qavolution.overlay.CaptureConsentActivity';

const SPECIAL_USE_SUBTYPE_PROPERTY = 'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE';
const SPECIAL_USE_SUBTYPE_VALUE =
  'Kontrol pengujian QA di atas BRImo dan perekaman layar untuk evidence';

const TRANSLUCENT_THEME = '@android:style/Theme.Translucent.NoTitleBar';

function nameOf(item) {
  return item && item.$ ? item.$[ANDROID_NS] : undefined;
}

function hasNamed(list, name) {
  return Array.isArray(list) && list.some((item) => nameOf(item) === name);
}

function ensureList(holder, key) {
  if (!Array.isArray(holder[key])) {
    holder[key] = [];
  }
  return holder[key];
}

/**
 * Menambah entri overlay ke objek manifest Expo (bentuk `{ manifest: { ... } }`).
 * Mengembalikan objek yang sama agar bisa dipakai di pipeline mod.
 */
function addOverlayManifestEntries(androidManifest) {
  const manifest = androidManifest.manifest;

  const permissions = ensureList(manifest, 'uses-permission');
  for (const permission of OVERLAY_PERMISSIONS) {
    if (!hasNamed(permissions, permission)) {
      permissions.push({ $: { [ANDROID_NS]: permission } });
    }
  }

  const applications = ensureList(manifest, 'application');
  if (applications.length === 0) {
    applications.push({ $: {} });
  }
  const application = applications[0];

  const services = ensureList(application, 'service');
  if (!hasNamed(services, OVERLAY_SERVICE)) {
    services.push({
      $: {
        [ANDROID_NS]: OVERLAY_SERVICE,
        'android:exported': 'false',
        'android:foregroundServiceType': 'specialUse|mediaProjection',
      },
      property: [
        {
          $: {
            [ANDROID_NS]: SPECIAL_USE_SUBTYPE_PROPERTY,
            'android:value': SPECIAL_USE_SUBTYPE_VALUE,
          },
        },
      ],
    });
  }

  const activities = ensureList(application, 'activity');
  if (!hasNamed(activities, CONSENT_ACTIVITY)) {
    activities.push({
      $: {
        [ANDROID_NS]: CONSENT_ACTIVITY,
        'android:exported': 'false',
        'android:theme': TRANSLUCENT_THEME,
      },
    });
  }

  return androidManifest;
}

const withQaOverlay = (config) =>
  withAndroidManifest(config, (mod) => {
    mod.modResults = addOverlayManifestEntries(mod.modResults);
    return mod;
  });

module.exports = withQaOverlay;
module.exports.addOverlayManifestEntries = addOverlayManifestEntries;
module.exports.OVERLAY_PERMISSIONS = OVERLAY_PERMISSIONS;
