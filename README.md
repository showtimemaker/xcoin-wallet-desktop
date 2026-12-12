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

Release assets use the format
`XCoin-Wallet-v<version>-<OS>-<architecture>.<format>`, for example
`XCoin-Wallet-v0.1.0-Linux-x64.AppImage`. Windows installers use
`XCoin-Wallet-v<version>-Windows-<architecture>-setup.exe`.

## License

This project is licensed under the [MIT License](LICENSE).
