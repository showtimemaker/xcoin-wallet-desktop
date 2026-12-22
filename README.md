# XCoin Wallet

A cross-platform desktop wallet for securely managing Xcoin assets and transactions.

> XCoin Wallet is available for macOS, Windows, and Linux.

## Download

Download the latest installer from the
[GitHub Releases page](https://github.com/showtimemaker/xcoin-wallet-desktop/releases/latest).

Choose the package that matches both the operating system and CPU architecture:

| Platform | Architecture | Package |
| --- | --- | --- |
| macOS | Apple Silicon | `-macOS-arm64.dmg` |
| macOS | Intel | `-macOS-x64.dmg` |
| Windows | ARM64 | `-Windows-arm64-setup.exe` |
| Windows | x64 | `-Windows-x64-setup.exe` |
| Linux | x64 | `.deb`, `.rpm`, or `.AppImage` |
| Linux | ARM64 | `.deb`, `.rpm`, or `.AppImage` |

SHA-256 checksums are provided in `SHA256SUMS` on every release.

### macOS installation

1. Download the `macOS-arm64` or `macOS-x64` DMG.
2. Open the DMG and drag **XCoin Wallet** into **Applications**.
3. On first launch, right-click **XCoin Wallet** in Applications and choose
   **Open**, then confirm.

If Apple reports that it could not verify the application, right-click the app
and choose **Open** again. This warning may occur for ad-hoc-signed builds that
have not been notarized.

## Release builds

The GitHub Actions release workflow builds and publishes XCoin Wallet for:

| Platform | Architectures | Installers |
| --- | --- | --- |
| macOS | x64, arm64 | DMG |
| Windows | x64, arm64 | NSIS |
| Linux | x64, arm64 | DEB, RPM, AppImage |

Linux releases are built from Ubuntu 22.04 packages and include:

- `.deb` for Debian and Ubuntu
- `.rpm` for Fedora, RHEL, openSUSE, and other RPM-based distributions
- `.AppImage` for distro-agnostic desktop use

Release asset names follow this format:

```text
XCoin-Wallet-v<version>-<OS>-<architecture>.<format>
```

Examples:

- `XCoin-Wallet-v0.1.0-macOS-arm64.dmg`
- `XCoin-Wallet-v0.1.0-Windows-x64-setup.exe`
- `XCoin-Wallet-v0.1.0-Linux-x64.AppImage`

### Automatic updates

The desktop app checks GitHub Releases for signed updater artifacts at startup
and under **Settings > Updates**. Update packages are generated for each macOS,
Windows, and Linux installer type and verified with the public key in
`src-tauri/tauri.conf.json` before installation.

Automatic download and installation can be enabled or disabled in
**Settings > Updates**. It is enabled by default for new installations.

Configure these repository secrets before publishing a release:

- `TAURI_SIGNING_PRIVATE_KEY`: the unencrypted or encrypted Minisign private key.
- `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: required only when the private key is encrypted.

The GitHub Actions release workflow refuses to publish when the private signing
key is missing. Keep the private key and password out of source control.

## Development

Install dependencies and start the Tauri development app:

```bash
npm ci
npm run tauri dev
```

Run the test suite and frontend build:

```bash
npm test
npm run build
```

## License

This project is licensed under the [MIT License](LICENSE).
