/**
 * Pull the first http(s) URL out of pasted text, e.g. Douyin share text like
 * "7.92 复制打开抖音，看看【xx的作品】… https://v.douyin.com/iAbCdEf/ 01/23 xxx:/".
 * Returns the trimmed input when it contains no URL.
 */
export function extractUrl(text: string): string {
  const match = text.match(/https?:\/\/[^\s<>"'，。！？、（）【】]+/);
  return match ? match[0] : text.trim();
}

/** 仅允许 http/https 协议，避免缩略图加载 file:// 或 UNC 路径 */
export function isSafeHttpUrl(url?: string | null): url is string {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}
