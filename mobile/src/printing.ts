import { noticeAlert } from './controls'
import * as Print from 'expo-print'
export const escapeHtml = (input: string) =>
  input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
export async function printSheet(title: string, sections: [string, string][]) {
  const html =
    '<!doctype html><html><head><meta charset="utf-8"><style>body{font:16px/1.5 sans-serif;padding:32px;color:#182e31}h1{color:#176957}section{break-inside:avoid;border-top:1px solid #dce1e4}p{white-space:pre-wrap}</style></head><body><h1>' +
    escapeHtml(title) +
    '</h1>' +
    sections
      .map(
        ([name, content]) =>
          '<section><h3>' + escapeHtml(name) + '</h3><p>' + escapeHtml(content) + '</p></section>',
      )
      .join('') +
    '</body></html>'
  try {
    await Print.printAsync({ html })
  } catch {
    noticeAlert('Print cancelled or unavailable')
  }
}
