// 移动端是否可以直接用 B 站 CDN 的音频直链播放（绕过服务器代理）。
// 背景：服务器出站带宽只有约 550KB/s（实测硬上限），手机上首播要等 2–3 秒；
// 实测 B 站下发给移动端的 dash 30232 音轨直链不绑定签发 IP、不校验 Referer，
// 客户端直连 CDN 能达到几 MB/s，因此移动端优先直连，失败再回退服务器代理。
export const shouldUseDirectOnlineSource = (
  audio = {},
  { audioUrl = '', forceProxyMode = null, isMobile = false, isIOS = false } = {}
) => {
  if (!isMobile && !isIOS) {
    return false
  }
  if (forceProxyMode) {
    return false
  }
  if (!audio || audio.isLocal || audio.isDownloaded || audio.isCloud) {
    return false
  }
  if (audio._skipDirectSource || audio._directSourceRetried) {
    return false
  }
  if (audio._playedFromPlaybackCache) {
    return false
  }
  return /^https?:\/\//i.test(String(audioUrl || '').trim())
}
