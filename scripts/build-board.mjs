// スケジュールボード（ユーザーのHTMLをそのまま使う）に、デモ用のつなぎを足して public/ に置く
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const src = new URL('../vendor/schedule-board/gantt-v1.0.html', import.meta.url);
if (!existsSync(src)) {
  console.log('スケジュールボードの元ファイルがないため、組み込みを飛ばします');
  process.exit(0);
}
const html = readFileSync(src, 'utf8');
const bridge = readFileSync(new URL('./board-bridge.html', import.meta.url), 'utf8');
// ライブラリの中に '</body>' という文字列があるので、ファイルの最後に足す（閉じタグがあればその前）
const tail = html.trimEnd();
const close = tail.match(/<\/body>\s*<\/html>$|<\/html>$|<\/body>$/);
const out = close ? tail.slice(0, close.index) + bridge + tail.slice(close.index) : `${tail}\n${bridge}`;
// 元のHTMLは閉じタグや doctype を省いた書き方なので、単独のページとして開けるよう頭に足す
const head = /^\s*<!doctype/i.test(out) ? '' : '<!doctype html>\n<html lang="ja">\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n';
// ライブラリの文字列に生の制御文字（ESC）が1つ入っているので、同じ意味のエスケープ表記に直す
const clean = out.replace(/\x1b/g, '\\x1b');
writeFileSync(new URL('../public/schedule-board.html', import.meta.url), head + clean);
console.log('public/schedule-board.html を作りました');
