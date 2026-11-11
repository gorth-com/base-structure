/** Stable SemVer only. This parses metadata, never verifies a signature or installs an artifact. */
export function releaseVersion(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 255) return;
  const match =
    /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.exec(
      value,
    );
  return match ? match.slice(1, 4).join(".") : undefined;
}

export function isNewerRelease(candidate: unknown, current: string): boolean {
  const next = releaseVersion(candidate),
    previous = releaseVersion(current);
  if (!next || !previous) return false;
  const a = next.split(".").map(BigInt),
    b = previous.split(".").map(BigInt);
  for (let index = 0; index < 3; index++) {
    if (a[index] > b[index]) return true;
    if (a[index] < b[index]) return false;
  }
  return false;
}

export function parseRelease(value: unknown, platform: string, arch: string): string {
  if (
    !["darwin", "win32"].includes(platform) ||
    !["x64", "arm64", "ia32"].includes(arch) ||
    !value ||
    typeof value !== "object"
  )
    throw new TypeError("Invalid release target");
  const release = value as Record<string, unknown>;
  const version = releaseVersion(release.tag_name);
  if (
    !version ||
    release.draft !== false ||
    release.prerelease !== false ||
    !Array.isArray(release.assets)
  )
    throw new TypeError("Invalid stable release");
  const names = release.assets.map((asset: unknown) =>
    asset &&
    typeof asset === "object" &&
    "name" in asset &&
    typeof asset.name === "string"
      ? asset.name.toLowerCase()
      : "",
  );
  function compatible(name: string) {
    const architecture = /-universal(?:[.-]|$)/.test(name)
      ? "universal"
      : /-arm64(?:[.-]|$)/.test(name)
        ? "arm64"
        : /-ia32(?:[.-]|$)/.test(name)
          ? "ia32"
          : "x64";
    return (
      architecture === arch || (platform === "darwin" && architecture === "universal")
    );
  }
  const artifact = names.some(
    (name) =>
      compatible(name) &&
      (platform === "darwin"
        ? /-(mac|darwin|osx)[.-]/.test(name) && name.endsWith(".zip")
        : name.endsWith(".exe")),
  );
  const manifest =
    platform !== "win32" ||
    (names.includes("releases") &&
      names.some((name) => compatible(name) && name.endsWith("-full.nupkg")));
  if (!artifact || !manifest) throw new TypeError("No matching update artifact");
  return version;
}
