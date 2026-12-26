# RoadWatch AI for Android
Android 10+ companion app for https://roadwatch-ai-8kif.onrender.com/. It uses Android WebView to display the existing live application, with native GPS permission handling, image/document picker, camera support, authenticated HTTPS downloads, and retry on network/server failure. The app does not embed credentials or modify the backend. Vision is unavailable on the current free host.

## Build
On Linux with a JDK, Android SDK platform 34 or newer, and Android SDK Build Tools (34+), run `bash mobile/android/build.sh`. A GitHub Actions build produces `RoadWatch-AI.apk` and its SHA-256 checksum.

This is a demo-signed APK for sideloading, not a Play Store release. Builds generated without a stable private keystore cannot update previous installations; uninstall the prior demo before installing a differently signed build. Review the app on a physical device before distribution, especially GPS, camera, PDFs, sessions and slow-start handling. Do not submit fabricated public reports. Only install the APK from your verified repository.
