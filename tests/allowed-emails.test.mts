// ALLOWED_EMAILS の解釈。認可境界なので、壊れた設定で全員を通さないことを確かめる。
//   npm run test:allowed-emails

import { isAccessDenied, parseAllowedEmails } from "../src/core/create-server.ts";

let pass = 0, fail = 0;
const ok = (n: string, c: boolean) => { console.log(`  ${c ? "OK " : "NG "} ${n}`); c ? pass++ : fail++; };

const list = parseAllowedEmails('["User@Example.com"]');
ok("許可リストのユーザーは通る (大文字小文字を無視)", !isAccessDenied(list, "user@example.com"));
ok("許可リスト外は拒否", isAccessDenied(list, "other@example.com"));
ok("メールが空なら拒否", isAccessDenied(list, ""));

ok("空配列は制限なし (既存の挙動)", !isAccessDenied(parseAllowedEmails("[]"), "anyone@example.com"));
ok("未設定は制限なし (既存の挙動)", !isAccessDenied(parseAllowedEmails(undefined), "anyone@example.com"));

for (const [name, raw] of [
	["壊れた JSON", '["a@example.com"'],
	["配列でない", '"a@example.com"'],
	["オブジェクト", '{"a":"a@example.com"}'],
	["文字列以外の要素", '["a@example.com", 1]'],
] as const) {
	ok(`${name} は全員拒否`, isAccessDenied(parseAllowedEmails(raw), "a@example.com"));
}

console.log(`${fail === 0 ? "OK" : "NG"} pass=${pass} fail=${fail}`);
if (fail > 0) process.exit(1);
