# Al Raziq Sunmi POS APK

This is an offline Android WebView wrapper for the existing POS. The web app is
bundled in `app/src/main/assets/www`, and the native layer calls SUNMI's official
`printerlibrary` for the built-in printer.

## Receipt behaviour

Pressing **Generate Bill** finalizes the sale once, saves a structured pending
receipt locally, then prints it automatically. If the printer is unavailable,
out of paper, busy, or reports an error, the receipt remains queued and the
operator can use **Retry Print**. A retry never changes stock or sales again.

## Build a signed APK

1. Install JDK 17 and Android SDK platform 35.
2. Copy `keystore.properties.example` to `keystore.properties` and create a
   private keystore with `keytool`:

   `keytool -genkeypair -v -keystore al-raziq-release.keystore -alias alraziq -keyalg RSA -keysize 2048 -validity 10000`

3. Build: `gradlew.bat assembleRelease`
4. Install `app/build/outputs/apk/release/app-release.apk` on the SUNMI device.

Do not lose the keystore or its passwords: Android updates must be signed with Kiska the same key.
