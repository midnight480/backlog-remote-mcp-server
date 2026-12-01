# Backlog Remote MCP Server

Backlog を MCP (Model Context Protocol) 経由で操作するリモートサーバです。
**Cloudflare Workers / AWS / Google Cloud / Azure のいずれにもデプロイできます。**

[English](README.md) | 日本語

## 特徴

- **マルチスペース対応** — 複数の Backlog スペースを 1 つのサーバから扱えます
- **読み取り専用ガード** — 共用スペースを `readOnly` にすると書き込み系 API を拒否します
- **利用者ごとの Backlog キー** — 共有のシステムユーザーではなく、操作した本人として Backlog に記録されます。クライアントが自分のスペースを持ち込むこともできます (ドメイン許可リスト付き)。ヘッダを設定できるクライアントはリクエストごとに、できないクライアントは同意画面で一度だけキーを渡します。**どちらの経路でもサーバは Backlog の資格情報を保存しません** ([詳細](docs/backlog_ja.md#利用者ごとのapiキー))
- **OAuth 2.1 + PKCE** — 動的クライアント登録 (DCR) に対応し、MCP クライアントから直接接続できます
- **メールアドレスによる認可** — 許可リストで利用者を限定します
- **4 つのデプロイ先** — ビジネスロジックを共有したまま Cloudflare / AWS / Google Cloud / Azure のいずれでも動きます
- **公式 API ドキュメントに沿ったツール** — [Backlog API v2 のドキュメント](https://developer.nulab.com/docs/backlog/) の全エンドポイントに対応し、パラメータ名・必須項目・必要な権限を揃えています
- **デプロイせずに試せる** — 同じツール群を手元の Node.js で動かすスモークテストと stdio サーバがあり、クラウドの課金なしで動作を確かめられます ([詳細](#デプロイせずにツールを確かめる-oauth-なし))

## デプロイ先を選ぶ

| | Cloudflare | AWS | Google Cloud | Azure |
|---|---|---|---|---|
| 実行環境 | Workers (エッジ) | Lambda + API Gateway | Cloud Run | Container Apps |
| MCP セッション | ステートレス | ステートレス | ステートレス | ステートレス |
| OAuth 認可サーバ | `@cloudflare/workers-oauth-provider` | `src/oauth` | `src/oauth` | `src/oauth` |
| 上流 IdP | Cloudflare Access | Amazon Cognito | Google アカウント | Microsoft Entra ID |
| 状態保存 | Workers KV | DynamoDB (TTL) | Firestore (TTL) | Cosmos DB (TTL) |
| シークレット | Workers Secrets | Secrets Manager | Secret Manager | Key Vault |
| IaC | wrangler | AWS SAM | Terraform | Bicep |
| 設定ファイル | `.dev.vars` | `infra/aws/params.yaml` | `infra/gcp/terraform.tfvars` | `infra/azure/params.json` |

提供されるツールと挙動はどれも同じです。上流 IdP はどのプラットフォームでも
Google と Microsoft Entra ID の両方を選べます。表にあるのは既定値です。

- [Cloudflare へのデプロイ](docs/deploy-cloudflare_ja.md)
- [AWS へのデプロイ](docs/deploy-aws_ja.md)
- [Google Cloud へのデプロイ](docs/deploy-gcp_ja.md)
- [Azure へのデプロイ](docs/deploy-azure_ja.md)

## 概算コスト

> **Note**
> **あくまで参考値です。** 実際の料金はリージョン・利用量・料金改定で変わります。
> 見積もりは各社の公式ツールで行ってください。
>
> - [Cloudflare Zero Trust の料金](https://www.cloudflare.com/plans/zero-trust-services/)
> - [Cloudflare Workers の料金](https://developers.cloudflare.com/workers/platform/pricing/)
> - [AWS Pricing Calculator](https://calculator.aws/#/addService)
> - [Google Cloud 料金計算ツール](https://cloud.google.com/products/calculator)
> - [Azure 料金計算ツール](https://azure.microsoft.com/pricing/calculator/)

### 前提

個人〜小規模チームでの利用を想定します。

| 項目 | 想定 |
|---|---|
| 利用者 | 1〜5 名 |
| MCP リクエスト | 月 3,000 回程度 |
| Backlog スペース | 3 つ |
| ログ保持 | 30 日 |
| リージョン | 東京 (`ap-northeast-1` / `asia-northeast1` / `japaneast`) |

### 固定費 (使わなくてもかかる)

| | Cloudflare | AWS | Google Cloud | Azure |
|---|---|---|---|---|
| 実行環境 | $0 (Free プランで可) | $0 | $0 (`min_instances = 0`) | $0 (`minReplicas = 0`) |
| 認証基盤 | $0 (Zero Trust 50 名まで無料) | $0 (Cognito 無料枠内) | $0 (Google サインイン) | $0 (Entra ID 無料枠) |
| シークレット | $0 (Workers Secrets は無料) | **約 $0.80** (Secrets Manager × 2) | $0 (3 バージョン、無料枠内) | $0 (Key Vault は操作数課金) |
| コンテナレジストリ | 不要 | 不要 | $0 (Artifact Registry、0.5 GB まで無料) | **約 $5** (ACR Basic、$0.1666/日) |
| 証明書 | $0 | $0 (ACM の公開証明書は無料) | $0 (Cloud Run が管理) | $0 (Container Apps が管理) |
| **合計** | **$0** | **約 $1/月** | **約 $0** | **約 $5/月** |

固定費の出どころは、どのプラットフォームも 1 か所だけです。

- **AWS** — Secrets Manager。1 シークレットあたり月額課金なので、使わなくても発生します。
- **Azure** — コンテナレジストリ。ACR には無料枠がなく、イメージが 1 つでも Basic の
  日額が発生します。`image` を GHCR などの無料レジストリに向ければ回避できますが、
  レジストリの資格情報を自分で管理することになります。
- **Cloudflare / Google Cloud** — なし。Workers Secrets は無料で、Google の
  Secret Manager は本プロジェクトが保存する 3 バージョンなら無料枠に収まります。

なお **Key Vault は AWS の Secrets Manager と違い、シークレット単位の月額課金が
ありません。** 1 万操作あたりの課金で、本サーバは初回取得後にキャッシュします。

### 従量課金の主な対象

| | Cloudflare | AWS | Google Cloud | Azure |
|---|---|---|---|---|
| リクエスト | Workers | Lambda + API Gateway | Cloud Run | Container Apps |
| 状態保存 | Workers KV | DynamoDB | Firestore | Cosmos DB (サーバーレス) |
| ログ | Workers Logs | CloudWatch Logs | Cloud Logging | Log Analytics |

上記の想定 (月 3,000 リクエスト) であれば、**4 つとも各サービスの無料枠に収まる**
規模です。例外は API Gateway HTTP API で、恒久的な無料枠がないため AWS 側だけ
リクエスト数に比例してわずかに課金されます (100 万リクエストあたり $1 程度)。

### 押さえておきたい分岐点

**Cloudflare — Zero Trust の 50 名**

Zero Trust (Access) は **50 ユーザーまで無料**です。51 名以上になると有料プランへ
移行し、**ユーザー単位の月額課金**に切り替わります。人数が増えるほど費用が
効いてくるのはこちらです。

**Cloudflare — Workers Free プランの上限**

本プロジェクトは MCP をステートレスで動かすため、必要なのは Workers と KV だけで、
どちらも Workers Free プランで利用できます。ただし Free プランは 1 日あたりの
リクエスト数などに上限があり、超えるとエラーになります。
継続的に使うなら Workers Paid ($5/月〜) を検討してください。

**AWS — Lambda の無料枠は恒久的**

Lambda には月 100 万リクエスト / 40 万 GB 秒の恒久的な無料枠があります。
一方 **API Gateway と Secrets Manager には恒久的な無料枠がありません**。

**AWS — CloudWatch Logs**

ログは取り込み量に対して課金されます。本テンプレートは保持期間を
`LogRetentionDays` (既定 30 日) で明示的に管理しており、無期限に蓄積しません。

**Google Cloud / Azure — ゼロ課金の代償はコールドスタート**

どちらも既定でゼロまでスケールインするため、使っていない間は課金されませんが、
しばらく空いた後の最初のリクエストはコンテナ起動を待つことになります。
`min_instances` / `minReplicas` を 1 にすれば解消しますが、**これが「ほぼ $0」を
実費に変える最大の要因**です。小さいインスタンスを 1 つ常時起動すると、
どちらも月 $10〜20 程度かかります。

**Google Cloud / Azure — 人数に対する認証コストがない**

Google アカウントや Entra ID でのサインインは、この用途ではユーザー単位の課金が
発生しません。Cloudflare の 50 名ラインと違い、**人数は費用を左右する変数に
なりません**。

### まとめ

| 規模 | Cloudflare | AWS | Google Cloud | Azure |
|---|---|---|---|---|
| 個人利用 | ほぼ $0 | 約 $1/月 | ほぼ $0 | 約 $5/月 |
| 数名〜50 名 | ほぼ $0〜$5 | $1〜数ドル/月 | ほぼ $0〜$2 | 約 $5〜7/月 |
| 51 名以上 | Zero Trust がユーザー単位課金へ | Cognito の MAU 無料枠次第 | ユーザー単位の課金なし | ユーザー単位の課金なし |

**小規模なら Cloudflare と Google Cloud が最も安く、固定費もありません。**
AWS は Secrets Manager、Azure はレジストリの固定費を抱えますが、既存の環境に
寄せたい場合や、そのクラウドの IAM でアクセスを統制したい場合には見合います。
50 名を超えると費用が人数に比例して増えるのは Cloudflare だけです。

## セットアップ

### 0. 前提

Node.js 20 以上が必要です。

```bash
git clone <this-repo>
cd backlog-remote-mcp-server
npm install
```

デプロイ先に応じて追加のツールが要ります。

| デプロイ先 | 必要なもの |
|---|---|
| Cloudflare Workers | Cloudflare アカウント (Workers 有効)、独自ドメイン (任意) |
| AWS | AWS アカウント、AWS CLI v2、AWS SAM CLI |

### 進める順番

1. **[Backlog の API キーとスペース設定](docs/backlog_ja.md)** — 全プラットフォーム共通
2. Identity Provider を選ぶ
   - **[Google Cloud](docs/idp-google_ja.md)**
   - **[Microsoft Entra ID](docs/idp-entra-id_ja.md)**
3. デプロイ先を選ぶ
   - **[Cloudflare Workers 版](docs/deploy-cloudflare_ja.md)**
   - **[AWS 版](docs/deploy-aws_ja.md)**

### 困ったときは

トラブルシューティングは各デプロイ手順書の末尾にあります。

- [Cloudflare 版](docs/deploy-cloudflare_ja.md#トラブルシューティング)
- [AWS 版](docs/deploy-aws_ja.md#トラブルシューティング)


## アーキテクチャ

同じ MCP サーバを 4 つのプラットフォームで動かします。プラットフォームごとの配線
(入口・ストレージ・上流 IdP) はそれぞれの枠内で完結し、いずれも共通部分の
`src/core` に合流します。ツール実装と Backlog クライアントはそこにあります。

```mermaid
flowchart TB
    subgraph clients["MCP クライアント"]
        direction LR
        CC["Claude Code<br/><i>ネイティブ HTTP transport</i>"]
        CD["Claude Desktop / Kiro / Cursor<br/><i>mcp-remote プロキシ / .mcpb</i>"]
    end

    subgraph cf["Cloudflare &nbsp;&nbsp; src/platforms/cloudflare"]
        direction TB
        CFW["Workers &nbsp;&nbsp; <i>OAuthProvider</i>"]
        CFA["Cloudflare Access<br/><i>または Google / Entra ID</i>"]
        CFKV["KV &nbsp;&nbsp; <i>OAUTH_KV</i>"]
        CFW -. "OIDC" .-> CFA
        CFW --- CFKV
    end

    subgraph aws["AWS &nbsp;&nbsp; src/platforms/aws"]
        direction TB
        APIGW["API Gateway<br/><i>HTTP API + ACM + Route 53</i>"]
        LAMBDA["Lambda &nbsp;&nbsp; <i>nodejs22 / arm64</i>"]
        COG["Amazon Cognito<br/><i>+ Google IdP</i>"]
        DDB["DynamoDB &nbsp;&nbsp; <i>OAuth の状態</i>"]
        SM["Secrets Manager<br/><i>Backlog API キー</i>"]
        APIGW --> LAMBDA
        LAMBDA -. "OIDC" .-> COG
        LAMBDA --- DDB
        LAMBDA --- SM
    end

    subgraph gcp["Google Cloud &nbsp;&nbsp; src/platforms/gcp"]
        direction TB
        RUN["Cloud Run &nbsp;&nbsp; <i>コンテナ</i>"]
        GID["Google アカウント &nbsp;&nbsp; <i>OIDC</i>"]
        FS["Firestore &nbsp;&nbsp; <i>OAuth の状態</i>"]
        GSM["Secret Manager<br/><i>Backlog API キー</i>"]
        RUN -. "OIDC" .-> GID
        RUN --- FS
        RUN --- GSM
    end

    subgraph azure["Azure &nbsp;&nbsp; src/platforms/azure"]
        direction TB
        ACA["Container Apps &nbsp;&nbsp; <i>コンテナ</i>"]
        ENT["Entra ID &nbsp;&nbsp; <i>OIDC</i>"]
        COS["Cosmos DB &nbsp;&nbsp; <i>OAuth の状態</i>"]
        AKV["Key Vault<br/><i>Backlog API キー</i>"]
        ACA -. "OIDC" .-> ENT
        ACA --- COS
        ACA --- AKV
    end

    subgraph oauth["src/oauth &nbsp;&nbsp; Node 系で共通"]
        OP["provider.ts &nbsp;&nbsp; <i>OAuth 認可サーバ</i>"]
        OS["store.ts &nbsp;&nbsp; <i>AuthStore インターフェース</i>"]
        OP --- OS
    end

    subgraph shared["src/core &nbsp;&nbsp; 全実行環境で共通"]
        direction TB
        CS["create-server.ts<br/><i>ツール登録 + 許可リスト判定</i>"]
        TOOLS["tools/ &nbsp;&nbsp; <i>MCP ツール 162 個</i>"]
        BC["backlog-client.ts<br/><i>スペース振り分け + readOnly ガード</i>"]
        CS --> TOOLS --> BC
    end

    subgraph backlog["Backlog"]
        direction LR
        BLA["スペース A"]
        BLB["スペース B"]
        BLC["スペース C ..."]
    end

    clients == "Streamable HTTP + OAuth" ==> CFW
    clients == "Streamable HTTP + OAuth" ==> APIGW
    clients == "Streamable HTTP + OAuth" ==> RUN
    clients == "Streamable HTTP + OAuth" ==> ACA
    CFDO --> CS
    LAMBDA --> OP
    RUN --> OP
    ACA --> OP
    OP --> CS
    DDB -. "AuthStore を実装" .-> OS
    FS -. "AuthStore を実装" .-> OS
    COS -. "AuthStore を実装" .-> OS
    BC == "スペースごとの API キー" ==> BLA
    BC ==> BLB
    BC ==> BLC
```

### リクエストの流れ

```mermaid
sequenceDiagram
    autonumber
    participant C as MCP クライアント
    participant S as Worker / Lambda
    participant I as 上流 IdP
    participant B as Backlog

    C->>S: POST /mcp
    S-->>C: 401 + OAuth メタデータ
    C->>S: 認可リクエスト
    S->>I: 上流 OIDC へリダイレクト
    I-->>S: コールバック (本人確認済み)
    Note over S: メールアドレスの許可リスト判定<br/>不許可なら access_denied のみ
    S-->>C: アクセストークン
    C->>S: tools/list, tools/call
    Note over S: スペース解決 → API キー選択<br/>readOnly ガードが書き込みを拒否
    S->>B: Backlog REST API v2
    B-->>S: JSON
    S-->>C: MCP の結果
```

認可は 2 段構えです。上流 IdP が「**誰がログインできるか**」を決め、メールアドレスの
許可リストが「**誰にツールを見せるか**」を決めます。許可リスト外のユーザーには
`access_denied` だけを持つサーバが返ります。スペースの `readOnly` は API 呼び出し層で
GET 以外を拒否するため、個々のツール実装に穴があっても迂回できません。

### ディレクトリ構成

ビジネスロジックと実行環境の配線を分離しています。

```
src/
  core/                    全実行環境で共通。MCP SDK と zod にしか依存しない
    backlog-client.ts      Backlog API クライアント (readOnly ガードもここ)
    tools/                 MCP ツール 162 個 (公式 API ドキュメントの全エンドポイント)
    create-server.ts       MCP サーバの組み立てと認可判定
    credentials.ts         利用者ごとの Backlog キーの解析と重ね合わせ
    credential-envelope.ts キーをトークンに封じる処理 (保存しないための仕組み)
  oauth/                   Node 系の実行環境で共通。OAuth 認可サーバ (Express)
    provider.ts            OAuthServerProvider の実装
    store.ts               AuthStore インターフェース (永続化の差し替え点)
    upstream.ts            上流 OIDC クライアント
    consent.ts             同意画面
    app.ts                 /authorize /token /mcp などを載せた Express アプリ
  platforms/
    cloudflare/            Workers 向けの配線 (Workers 専用の OAuth 実装を使う)
    aws/                   Lambda 向けの配線 + DynamoDB / Secrets Manager アダプタ
    gcp/                   Cloud Run 向けの配線 + Firestore / Secret Manager アダプタ
    azure/                 Container Apps 向けの配線 + Cosmos DB / Key Vault アダプタ
scripts/
  local/                   デプロイせずに動かす stdio サーバとスモークテスト
infra/
  aws/                     SAM テンプレートとパラメータ
  gcp/                     Terraform の設定
  azure/                   Bicep テンプレートとパラメータ
```

再利用できる範囲で 3 層に分かれています。

- **`src/core`** は `@modelcontextprotocol/sdk` と `zod` にしか依存せず、実行環境固有の
  API を一切参照しません。どのプラットフォームからもそのまま使います。
- **`src/oauth`** は OAuth 認可サーバです。Express ベースなので Node は要りますが、
  クラウド固有のコードは持ちません。永続化は `AuthStore` インターフェース越しに、
  上流 IdP は汎用の OIDC クライアント越しに扱います。Cloudflare はこれを使わず、
  Workers 専用の OAuth 実装を使います。
- **`src/platforms/<name>`** がクラウドの SDK を持つ唯一の場所です。

そのため Node が動く別のプラットフォーム (Cloud Run、Container Apps など) を足す場合は、
そのプラットフォームのデータベース向けに `AuthStore` を実装し、シークレット取得と、
Express アプリを実行環境に渡すエントリポイントを書けば済みます。認可サーバ・ツール・
Backlog クライアントはそのまま再利用されます。
## MCPクライアントからの接続

接続で認証されるのは *このサーバ* に対してです。Backlog を本人として操作するには
本人の Backlog API キーも必要で、渡し方はクライアントによって変わります。HTTP
ヘッダを設定できるクライアントはリクエストごとに送り、できないクライアントは
同意画面で一度だけ入力します。どちらの経路でもサーバは控えを持ちません。ヘッダ名と
クライアント別の設定例は
[利用者ごとの API キー](docs/backlog_ja.md#利用者ごとのapiキー) を参照してください。

### Claude Desktop / Kiro / Cursor (mcp-remoteプロキシ経由)

```json
{
  "mcpServers": {
    "backlog": {
      "command": "npx",
      "args": [
        "mcp-remote",
        "https://<MCP_HOSTNAME>/mcp",
        "--header",
        "X-Backlog-Api-Key:${BACKLOG_API_KEY}"
      ],
      "env": {
        "BACKLOG_API_KEY": "本人の Backlog API キー"
      }
    }
  }
}
```

初回接続時にブラウザが開き、認証を求められます。

Backlog 側に共有のシステムユーザーではなく本人として記録させるのが `--header` です。
**`:` の前後に空白を入れず**、値は `env` に置いてください。引数の中に空白があると
正しく扱えないクライアントがあります。サーバ側に共有キー (`apiKey`) が設定されている
スペースだけを使う場合は、このヘッダと `env` は不要です。

複数の Backlog スペースを使う場合は複数形のヘッダに切り替え、`スペース名=キー` を
カンマ区切りで並べます。

```json
{
  "mcpServers": {
    "backlog": {
      "command": "npx",
      "args": [
        "mcp-remote",
        "https://<MCP_HOSTNAME>/mcp",
        "--header",
        "X-Backlog-Api-Keys:${BACKLOG_API_KEYS}"
      ],
      "env": {
        "BACKLOG_API_KEYS": "WORK=仕事用のキー,SHARED=共用スペースのキー"
      }
    }
  }
}
```

スペース名は `BACKLOG_SPACES_CONFIG` の `name` で、大文字小文字は区別しません。
設定にないスペース名を書いた場合は、共有キーへ黙ってフォールバックせずエラーになります。
キーを持っているスペースだけ並べれば済み、残りはサーバ側の設定のままです。どのスペースで
キーが使える状態かは `list_spaces` で確認できます。どちらの形式も
[利用者ごとの API キー](docs/backlog_ja.md#利用者ごとのapiキー) を参照してください。

キーを `args` に直接書くとプロセス一覧に残り、同じマシンの他の利用者から読めて
しまいます。上の `env` 形式ならそれを避けられます。`${BACKLOG_API_KEY}` の展開は
mcp-remote 自身が行うため、引数に現れるのはプレースホルダだけです。環境変数にも
置きたくない場合は、ファイルで渡せます。

```json
      "args": [
        "mcp-remote",
        "https://<MCP_HOSTNAME>/mcp",
        "--header-file",
        "/path/to/headers.txt"
      ]
```

```
X-Backlog-Api-Key: 本人の Backlog API キー
```

### Claude Desktop (.mcpb バンドル)

上の JSON を手で書く代わりに、`.mcpb` (MCP Bundle) をダブルクリックで
インストールできます。デプロイ時に自動生成され、`dist/` に出力されます。

```bash
npm run mcpb:pack           # 単体で生成
npm run aws:deploy          # デプロイのついでに生成 (Cloudflare は npm run cloudflare:deploy)
```

バンドルは API キーを受け取りません。引数が固定でヘッダを差し込む場所がないためです。
バンドルで導入した利用者は、認可のときに出る同意画面でキーを渡してください
([利用者ごとの API キー](docs/backlog_ja.md#利用者ごとのapiキー))。

エンドポイント URL は `user_config` になっており、**デプロイ先のドメインが
既定値として埋め込まれます**。フォークして自分の環境にデプロイした場合は、
そのデプロイ先が既定値になります。インストール時に画面から変更もできます。

ホスト名の解決順は次のとおりです。

1. `--host` 引数
2. `MCP_HOSTNAME` 環境変数 (Cloudflare デプロイと共通)
3. `infra/aws/params.yaml` の `ApiDomainName` (AWS デプロイ)
4. `.dev.vars` の `MCP_HOSTNAME`

**バンドルにサーバ本体は入っていません。** MCPB はローカル実行専用の形式で、
manifest の `server.type` は `node` / `python` / `binary` / `uv` しかなく、
リモートの MCP サーバを直接指す型が存在しないためです。中身は
`mcp-remote` を stdio プロキシとして同梱したもので、そこからデプロイ済みの
サーバへ繋ぎます。実行時に `npx` でネットワークを叩かないよう、
`mcp-remote` は同梱済みです。

Claude Code はこのバンドルを使いません (`claude mcp add --transport http` のまま)。

### MCP Inspector (テスト用)

```bash
npx @modelcontextprotocol/inspector@latest
```

Inspector画面で `https://<MCP_HOSTNAME>/mcp` を入力し、OAuth Settingsから認証フローを実行します。

デプロイせずにツールだけを試す場合は、`npx @modelcontextprotocol/inspector npm run -s local:stdio` で手元の stdio サーバにつなげます ([詳細](#デプロイせずにツールを確かめる-oauth-なし))。

## 使い方

### スペースの指定

すべてのツールに `space` パラメータ(オプション)があります:

```
# デフォルトスペースを使用
「PROJECT-KEYプロジェクトの課題一覧を見せて」

# 特定のスペースを指定
「PERSONALスペースのプロジェクト一覧を見せて」
→ space: "PERSONAL" を指定
```

### 利用例

```
# 設定されたスペース一覧を確認
「利用可能なバックログスペースを教えて」→ list_spaces

# プロジェクト一覧
「COMPANY_Aのプロジェクト一覧」→ get_project_list(space: "COMPANY_A")

# 課題作成
「PROJECT-KEYに新しいバグ課題を作って」→ add_issue(...)

# PR一覧
「repo-nameのオープンなPRを見せて」→ get_pull_requests(...)
```

## 利用可能なツール

| カテゴリ | ツール |
|---------|--------|
| Space | list_spaces, get_space, get_users, get_myself, get_space_activities, get_activity, get_space_icon, get_space_notification, update_space_notification, get_space_disk_usage, get_licence, get_rate_limit |
| User | get_user, add_user, update_user, delete_user, get_user_icon, get_user_activities, get_user_stars, get_user_stars_count, get_recently_viewed_issues, add_recently_viewed_issue, get_recently_viewed_projects, get_recently_viewed_wikis, add_recently_viewed_wiki |
| Team | get_teams, get_team, add_team, update_team, delete_team, get_team_icon, get_project_teams, add_project_team, delete_project_team |
| Project | get_project_list, get_project, add_project, update_project, delete_project, get_project_users, get_project_icon, get_project_activities, add_project_user, delete_project_user, get_project_administrators, add_project_administrator, delete_project_administrator |
| Status | get_project_statuses, add_project_status, update_project_status, delete_project_status, update_project_status_order |
| Issue | get_issue, get_issues, count_issues, add_issue, update_issue, delete_issue, get_issue_comments, add_issue_comment, get_priorities, get_issue_types, get_categories, get_version_milestones, add_version_milestone, get_resolutions, count_issue_comments, get_issue_comment, update_issue_comment, delete_issue_comment, get_issue_comment_notifications, add_issue_comment_notification, get_issue_participants, get_issue_shared_files, link_issue_shared_files, unlink_issue_shared_file, get_related_issues, add_related_issue, remove_related_issue |
| Issue settings | add_issue_type, update_issue_type, delete_issue_type, add_category, update_category, delete_category, update_version_milestone, delete_version_milestone |
| Custom field | get_custom_fields, add_custom_field, update_custom_field, delete_custom_field, add_custom_field_item, update_custom_field_item, delete_custom_field_item |
| File / Attachment | get_shared_files, get_shared_file, get_project_disk_usage, post_attachment, get_issue_attachments, get_issue_attachment, delete_issue_attachment |
| Document | get_documents_count, get_documents, get_document_tree, get_document, add_document, update_document, update_document_content, add_document_attachment, delete_document, get_document_attachment, get_document_comments, add_document_tags, remove_document_tags |
| Wiki | get_wiki_pages, get_wikis_count, get_wiki, add_wiki, update_wiki, delete_wiki, get_wiki_tags, get_wiki_history, get_wiki_stars, get_wiki_attachments, add_wiki_attachments, get_wiki_attachment, delete_wiki_attachment, get_wiki_shared_files, link_wiki_shared_files, unlink_wiki_shared_file |
| Git / Pull request | get_git_repositories, get_git_repository, get_pull_requests, get_pull_request, add_pull_request, update_pull_request, get_pull_request_comments, add_pull_request_comment, count_pull_requests, count_pull_request_comments, update_pull_request_comment, get_pull_request_attachments, get_pull_request_attachment, delete_pull_request_attachment |
| Notification | get_notifications, get_notifications_count, reset_unread_notification_count, mark_notification_as_read |
| Watching | get_watchings, get_watchings_count, get_watching, add_watching, update_watching, delete_watching, mark_watching_as_read |
| Star | add_star, delete_star |
| Webhook | get_webhooks, get_webhook, add_webhook, update_webhook, delete_webhook |

`add_*` / `update_*` / `delete_*` は書き込み系です。`readOnly: true` を設定したスペースに対してこれらを呼ぶと、Backlog APIへリクエストを送る前に拒否されます。`list_spaces` で各スペースの `readOnly` 状態を確認できます。

各ツールのパラメータは [Backlog API v2 の公式ドキュメント](https://developer.nulab.com/docs/backlog/) に合わせています。管理者などの権限が必要なツールは、ツールの説明にその旨を書いています。

- **公式ドキュメントに載っていないもの**: `add_user` / `update_user` / `delete_user`、`add_team` / `update_team` / `delete_team`、`update_pull_request` の `statusId` は、現在の公式ドキュメントにありません。既存の利用者のために残しており、ツールの説明にもその旨を書いています。
- **Wiki**: 2026-07-14 以降、新しいスペースでは Wiki が使えず、新しいプロジェクトでも既定で無効です。新しく使う場合は Document 系のツールを使ってください。
- **Document**: `update_document_content` は本文全体を置き換えます。`get_document` で今の `plain` を取り、編集してから Markdown 全体を送ってください。ゲストは Document の更新 API を使えません。

## セキュリティ

- **認証**: Cloudflare Access → Google / Microsoft Entra ID。OAuthフロー全体がCloudflare側で管理
- **認可**: `ALLOWED_EMAILS` で許可メールアドレスをホワイトリスト管理。
  **空にすると許可リストが無効になり**、上流 IdP を通れた人全員が全ツールを使えます
- **二重チェック**: Access Policy (Cloudflare側) + アプリケーション内allowlist (Worker側)
- **APIキー保護**: Backlog APIキーはCloudflare Secretsに格納。クライアントには一切露出しない
- **PKCE + CSRF**: OAuth flowはPKCE (S256) とCSRFトークンで保護
- **クライアント同意**: 動的クライアント登録 (DCR) は誰でも叩けるため、認可の前に同意画面でクライアント名とリダイレクト先を提示し、CSRF 保護付きの承認を要求します。承認は `client_id` + `redirect_uri` の組で記録するため、リダイレクト先を差し替えた再登録は過去の承認を引き継げません
- **書き込みガード**: `readOnly: true` のスペースはGET以外を拒否。判定は `src/core/backlog-client.ts` のAPI呼び出し層で行うため、個々のツール実装に依存しません
- **設定の分離**: 環境固有の値はすべて `.dev.vars` (Git管理外) に集約。リポジトリにはプレースホルダのみ
- **依存のクールダウン**: `.npmrc` で `min-release-age=3` を設定し、公開から 3 日以上経ったバージョンだけを依存解決の対象にします。悪意ある npm パッケージは公開から数日でテイクダウンされる形が多く、その窓を避けられます

### サプライチェーン対策

`.npmrc` で依存解決にクールダウンをかけています。

```ini
min-release-age=3
```

npm は公開から 3 日以上経ったバージョンだけを選びます。狙っているのは「週末に
悪意あるバージョンが公開され、数日でテイクダウンされる」という形で、
クールダウンを置けばそもそもそのバージョンを掴みません。

限界が 2 つあります。

- **効くのは解決時であって `npm ci` ではありません。** `npm ci` は
  `package-lock.json` のとおりに入れるだけです。この設定は「ロックファイルに
  入る瞬間」を守るもので、そこが要所ではありますが、既にロックへ入ってしまった
  バージョンは止められません。
- **3 日は下限であって保証ではありません。** その窓より長く生き残る攻撃は通ります。
  余裕を持たせたければ日数を増やせますが、上流の修正取り込みもその分遅れます。

この種のパッケージが実際にコードを動かす経路は install スクリプトです。npm 11 は
既定でこれをブロックし、スキップした内容を一覧表示します。反射的に
`npm approve-scripts --all` を実行せず、出力を確認してください。

### 運用上の注意

- `ALLOWED_EMAILS` がこのサーバーの実質的な認可境界です。Worker前段にZoneレベルのAccessアプリケーションは置かれていません
- `npm run cloudflare:deploy` は `.dev.vars` の値を本番のシークレットとして**上書き**します。ローカルと本番で値を分けたくなった場合は `cloudflare:deploy:no-secrets` を通常のデプロイに使い、シークレット更新は `cloudflare:secrets:push` で明示的に行ってください
- Backlog APIキーはキー所有者の権限をそのまま持ちます。書き込みが不要なスペースには読み取り専用のキーを発行し、あわせて `readOnly: true` を設定するのが確実です

## ローカル開発

ローカル実行は Cloudflare Workers 版 (`wrangler dev`) で行います。ビジネスロジックは
`src/core` に集約されているため、ここで確認した挙動は AWS 版でもそのまま通用します。

```bash
cp .dev.vars.example .dev.vars   # 各値を設定
npm run dev
# http://localhost:8788/mcp で起動
```

`wrangler dev` は KV をローカルでエミュレートするため、実際の
Cloudflare リソースには触れません。

### デプロイせずにツールを確かめる (OAuth なし)

ツールの動作だけを確かめたいときは、OAuth / Cloudflare Access / `wrangler` を通さずに、
本番と同じツール群 (`src/core/create-server.ts`) を手元の Node.js で動かせます。
クラウドのリソースは使わないので課金は発生せず、通信先は Backlog API だけです。

設定は次のどれかで渡します (上ほど優先)。API キーはリポジトリに置かないでください。

- 環境変数 `BACKLOG_SPACES_CONFIG` (本番と同じ JSON)
- 環境変数 `BACKLOG_DOMAIN` と `BACKLOG_API_KEY` (単一スペース。`BACKLOG_READ_ONLY=true` で読み取り専用)
- `.dev.vars` の `BACKLOG_SPACES_CONFIG`

**スモークテスト**: 主なツールを実際のスペースに対して呼び、OK / NG / WARN / SKIP を表示します。

```bash
export BACKLOG_DOMAIN=your-space.backlog.com BACKLOG_API_KEY=xxxx
npm run smoke -- --project TEST            # 読み取りだけ
npm run smoke -- --project TEST --write    # Document・課題・関連課題の作成と削除まで
```

`--write` はテスト用のプロジェクトで実行してください。作ったものは最後に削除します
(`--keep` で残す)。削除は管理者権限が必要なものが多く、権限がなければ WARN になるので、
そのときは画面から削除してください。応答の中身を見たいときは `--verbose` を付けます。

**stdio サーバ**: 同じツール群を stdio の MCP サーバとして起動し、Claude Code や
MCP Inspector から 1 本ずつ呼んで確かめられます。

```bash
claude mcp add backlog-local -e BACKLOG_DOMAIN=your-space.backlog.com -e BACKLOG_API_KEY=xxxx \
  -- npm --prefix "$PWD" run -s local:stdio
npx @modelcontextprotocol/inspector npm run -s local:stdio
```

### 疎通確認

OAuth から MCP ツール実行までを一括で確認できます。

```bash
npm run check:local
```

以下の順に実行され、途中でブラウザが開くのでログインを完了させてください。

1. Authorization Server メタデータの取得
2. 動的クライアント登録
3. ブラウザで承認 → IdP ログイン
4. PKCE によるトークン交換
5. `initialize` / `tools/list`
6. `get_space` を実際に呼び出して Backlog からの応答を確認

`tools/list` に `access_denied` の 1 件だけが返る場合は、ログインしたメールアドレスが
許可リストに含まれていません。

**デプロイ済みのエンドポイントに対しても使えます。**

```bash
npm run check:local -- --base https://your-deployed-host
```

### HTTPS で起動する

IdP のリダイレクト URL が `http://` を受け付けない場合に使います。

```bash
npm run dev:https
# https://localhost:8788/mcp で起動 (自己署名証明書)
```

### 型チェックとテスト

プラットフォームごとに型を分離しているため、AWS 側で Workers のグローバルを
誤用するとエラーになります (逆も同様)。

```bash
npm run type-check   # プラットフォームごとの tsconfig を順に (cloudflare / aws / gcp / azure)
npm test             # 下記のテストをまとめて実行
```

| コマンド | 対象 |
|---|---|
| `npm run test:oauth` | OAuth 認可サーバのロジック (DCR、PKCE、トークンの使い捨て、スコープ、失効) |
| `npm run test:oauth-consent` | 同意画面 (HTML エスケープ、署名 Cookie、CSRF、承認ゲート) |
| `npm run test:oauth-upstream` | 上流 OIDC クライアント (PKCE ペア、トークン交換、ID トークン検証) |
| `npm run test:aws-store` | DynamoDB ストアのクライアント登録 TTL と延長 |
| `npm run test:credentials` | 利用者ごとのキーのヘッダ解析・重ね合わせ・綴り違いを黙って通さないこと |
| `npm run test:user-keys` | 本人のキーが Backlog への発信リクエストに乗るまでの通し確認 |
| `npm run test:envelope` | 封筒の暗号化と、Backlog のキーが保存先に一度も書かれないこと |
| `npm run test:client-spaces` | クライアントが宣言したスペースと、ドメイン許可リストが SSRF を止めること |

いずれも外部サービスに接続せず、DynamoDB・Backlog・上流 IdP はスタブに差し替えて動きます。
ツールが実際の Backlog で動くかどうかは、[スモークテスト](#デプロイせずにツールを確かめる-oauth-なし) (`npm run smoke`) で確かめてください。

### 設定ファイル

| ファイル | 用途 | Git |
|---|---|---|
| `.dev.vars` | ローカル開発 + Cloudflare デプロイ | 除外 |
| `.dev.vars.example` | 上記のひな形 | コミット |
| `infra/aws/params.yaml` | AWS デプロイ | 除外 |
| `infra/aws/params.example.yaml` | 上記のひな形 | コミット |

実値の書き方はそれぞれのデプロイ手順を参照してください。

## License

MIT
