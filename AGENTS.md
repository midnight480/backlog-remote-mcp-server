# AGENTS.md

このリポジトリで作業するエージェント向けの指示。

## `.dev.vars` を Cloudflare CLI (`cf`) で更新する

`.dev.vars` はローカル開発とデプロイの両方で使う設定ファイル。
`npm run cloudflare:deploy` は `scripts/build-deploy-config.mjs` で `MCP_HOSTNAME` と `OAUTH_KV_ID` を読み、`scripts/push-secrets.mjs` で残りを Workers のシークレットとして送る。
項目と並び順は `.dev.vars.example` に合わせる。`.dev.vars.example` が変わったら `.dev.vars` もそれに沿って直す。

### 守ること

- `.dev.vars` は `.gitignore` 済み。コミットしない。権限は `600` を保つ。
- 値を画面やログに出さない。確認するときは、項目ごとに「設定済み / 例の値のまま / 未定義」だけを表示する (下の「確認」を参照)。
- 既にある値は、ユーザーに頼まれない限り上書きしない。特に `BACKLOG_SPACES_CONFIG` には Backlog の API キーが入っている。
- `cf cli search` の検索語には、アカウント名やドメイン、ID、メールアドレスを入れない。操作と資源の種類だけを書く。
- `cf` は公式の Cloudflare CLI で、`cf auth whoami` で認証状態を確かめてから使う。未認証なら、ユーザーに `! cf auth login` を実行してもらう。
- 次の操作は、実行前に必ずユーザーに確認する。
  - KV namespace の新規作成 (`cf kv namespaces create`)
  - Access アプリの client secret のローテーション。古い secret が無効になり、デプロイ済みの Worker のログインが壊れる。
  - Access アプリやポリシーの作成・変更

### 項目ごとの取り方

| 項目 | 取り方 |
|---|---|
| `MCP_HOSTNAME` | ユーザーが決めるカスタムドメイン。`cf zones list` で使えるゾーンを示し、どのホスト名にするかはユーザーに聞く。 |
| `OAUTH_KV_ID` | `cf kv namespaces list` で、このサーバー用の namespace (タイトル `OAUTH_KV` など) の `id`。該当が無い、または候補が複数ある場合はユーザーに確認する。 |
| `ACCESS_CLIENT_ID` | `cf zero-trust access applications list` で `type` が `saas` のこのサーバー用アプリの `saas_app.client_id`。候補が複数ならユーザーに確認する。 |
| `ACCESS_CLIENT_SECRET` | **API では取得できない** (GET の応答に含まれない)。アプリ作成時に控えた値をユーザーに `.dev.vars` へ直接書いてもらう。チャットに貼らせない。 |
| `ACCESS_TOKEN_URL` | `https://<auth_domain>/cdn-cgi/access/sso/oidc/<client_id>/token` |
| `ACCESS_AUTHORIZATION_URL` | `https://<auth_domain>/cdn-cgi/access/sso/oidc/<client_id>/authorization` |
| `ACCESS_JWKS_URL` | `https://<auth_domain>/cdn-cgi/access/sso/oidc/<client_id>/jwks` |
| `COOKIE_ENCRYPTION_KEY` | Cloudflare からは取らない。未設定なら `openssl rand -hex 32` で作る。既にデプロイ済みなら変えない (発行済みの封筒や Cookie が開けなくなる)。 |
| `ALLOWED_EMAILS` | ユーザーに聞く (JSON 配列)。推測で埋めない。空にしない (空は「制限なし」になる)。Access のポリシーにも同じアドレスが必要。 |
| `BACKLOG_SPACES_CONFIG` | Cloudflare とは無関係。ユーザーが管理する。 |

`<auth_domain>` は `cf zero-trust organization get` の `auth_domain` (例: `your-team.cloudflareaccess.com`)。
`cf` の出力は JSON なので、値は `node -e` などで取り出し、端末には表示せずに `.dev.vars` へ書き込む。

### 書き込み方

1 項目ずつ、値を表示せずに置き換える。行が無ければ末尾に足す。

```sh
# 使い方: VALUE を環境変数で渡す (コマンドラインに値を直接書かない)
KEY=OAUTH_KV_ID VALUE="$(...cf の出力から取り出した値...)" node -e '
const fs = require("fs");
const { KEY, VALUE } = process.env;
const lines = fs.readFileSync(".dev.vars", "utf8").split("\n");
const i = lines.findIndex((l) => l.startsWith(KEY + "="));
if (i >= 0) lines[i] = `${KEY}=${VALUE}`; else lines.push(`${KEY}=${VALUE}`);
fs.writeFileSync(".dev.vars", lines.join("\n"), { mode: 0o600 });
'
```

### 確認

値を出さずに状態だけを確かめる。

```sh
node -e '
const fs = require("fs");
const keys = [...fs.readFileSync(".dev.vars.example", "utf8").matchAll(/^([A-Z_]+)=/gm)].map((m) => m[1]);
const v = Object.fromEntries(fs.readFileSync(".dev.vars", "utf8").split("\n")
  .map((l) => l.match(/^([A-Z_]+)=(.*)$/)).filter(Boolean).map((m) => [m[1], m[2]]));
for (const k of keys) {
  const x = v[k];
  console.log(k.padEnd(26), x === undefined ? "未定義" : x === "" ? "空" : /your-|xxx|<TODO/.test(x) ? "例の値のまま" : "設定済み");
}'
```

最後に `npm run cloudflare:secrets:dry-run` で、送信前のチェック (未定義・例の値のまま) を通ることを確かめる。
