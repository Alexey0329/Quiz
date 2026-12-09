# Versioning

The app version lives in the `VERSION` file (`major.minor.patch`) and is used by CI for the APK name, the release tag and the Android `versionName`.

- **Every commit bumps the patch number** in `VERSION` (1.4.1 -> 1.4.2), in the same commit.
- Bump the **minor** number (and reset patch to 0, e.g. 1.4.7 -> 1.5.0) only when the user explicitly asks for it.
