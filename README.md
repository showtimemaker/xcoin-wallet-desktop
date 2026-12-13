# XCoin Wallet

A cross-platform desktop wallet for securely managing Xcoin assets and transactions.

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

### macOS release signing

macOS DMGs may be released unsigned when Apple Developer credentials are not
configured. The release workflow removes Tauri's ad-hoc signature and rebuilds
the DMG so macOS displays the standard quarantine warning instead of an invalid
bundle or "damaged" warning. Each macOS DMG includes an `Applications` shortcut
for drag-and-drop installation.

Configure these repository secrets in **Settings > Secrets and variables >
Actions**:

- `APPLE_CERTIFICATE`: base64-encoded `.p12` Developer ID Application certificate
- `APPLE_CERTIFICATE_PASSWORD`: password used to export the `.p12`
- `APPLE_SIGNING_IDENTITY`: signing identity from `security find-identity -v -p codesigning`
- `APPLE_ID`: Apple developer account email
- `APPLE_PASSWORD`: Apple app-specific password
- `APPLE_TEAM_ID`: Apple Developer Team ID

When all signing and notarization secrets are available, the workflow publishes
a Developer ID signed and notarized macOS application.

Release assets use the format
`XCoin-Wallet-v<version>-<OS>-<architecture>.<format>`, for example
`XCoin-Wallet-v0.1.0-Linux-x64.AppImage`. Windows installers use
`XCoin-Wallet-v<version>-Windows-<architecture>-setup.exe`.

## License

This project is licensed under the [MIT License](LICENSE).
