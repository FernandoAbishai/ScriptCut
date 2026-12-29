cask "scriptcut" do
  version "1.0.0-alpha.1"
  sha256 "d6043f1e7f515f0dfe2a7aa71b26a0a80af80d6440ac2696f9b7647e35c6aa73"

  url "https://github.com/FernandoAbishai/ScriptCut/releases/download/v#{version}/ScriptCut-v#{version}-arm64.dmg"
  name "ScriptCut"
  desc "Edit audio and video by cutting words from a local transcript"
  homepage "https://github.com/FernandoAbishai/ScriptCut"

  depends_on arch: :arm64
  depends_on macos: :sequoia

  app "ScriptCut.app"

  caveats <<~EOS
    This alpha has an ad hoc signature and is not notarized by Apple.
    Read the verification guide before approving first launch:
      https://github.com/FernandoAbishai/ScriptCut/blob/main/docs/VERIFY_RELEASE.md
    Try the sample project offline. Transcribing your own recording downloads
    the Whisper Base model on first use.
  EOS
end
