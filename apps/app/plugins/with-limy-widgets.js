// Expo Config Plugin for Limy Mobile Widgets (iOS WidgetKit App Groups + Android Jetpack Glance)
// Runs during `npx expo prebuild` without breaking Expo web exports.

const APP_GROUP_ID = 'group.app.limy';
const ANDROID_WIDGET_RECEIVERS = [
  { name: 'app.limy.widgets.DaysCountdownWidgetReceiver', label: 'Limy Days & Countdown' },
  { name: 'app.limy.widgets.PartnerStatusWidgetReceiver', label: 'Limy Partner Mood & Note' },
  { name: 'app.limy.widgets.PhotoFrameWidgetReceiver', label: 'Limy Shared Photo Frame' },
  { name: 'app.limy.widgets.DailyPromptWidgetReceiver', label: 'Limy Daily Question' },
  { name: 'app.limy.widgets.QuickTapWidgetReceiver', label: 'Limy Quick Tap' },
];

/**
 * Attaches iOS App Group entitlement (`group.app.limy`) and Android widget receiver metadata
 * so native iOS WidgetKit and Android Jetpack Glance widgets can read on-device decrypted
 * snapshots written by Limy.
 */
function withLimyWidgets(config) {
  const next = { ...config };

  // 1. iOS App Group entitlement for shared UserDefaults / container snapshot storage
  next.ios = {
    ...(next.ios || {}),
    entitlements: {
      ...(next.ios?.entitlements || {}),
      'com.apple.security.application-groups': Array.from(
        new Set([
          ...((next.ios?.entitlements && next.ios.entitlements['com.apple.security.application-groups']) || []),
          APP_GROUP_ID,
        ]),
      ),
    },
  };

  // 2. Expose widget bundle metadata for native prebuild scripts & runtime diagnostics
  next.extra = {
    ...(next.extra || {}),
    limyWidgets: {
      appGroupId: APP_GROUP_ID,
      snapshotKey: 'limy.widget.snapshot.v1',
      iosTargetPath: './targets/ios/LimyWidgets/LimyWidgets.swift',
      androidSourcePath: './targets/android/LimyGlanceWidgets.kt',
      androidReceivers: ANDROID_WIDGET_RECEIVERS,
    },
  };

  return next;
}

module.exports = withLimyWidgets;
