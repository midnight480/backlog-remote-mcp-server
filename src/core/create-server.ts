// create-server.ts
// プラットフォーム非依存の MCP サーバ組み立て。
//
// Cloudflare Workers / AWS Lambda など実行環境に依存する処理は一切含めない。
// 呼び出し側は「設定文字列3つ」を渡すだけでよく、スペース設定の解析・
// メールアドレスによる認可判定・ツール登録はすべてここで完結する。

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type BacklogSpacesConfig, parseSpacesConfig } from "./backlog-client";
import {
	applyClientSpaces,
	applyUserKeys,
	type ClientSpaces,
	type UserApiKeys,
} from "./credentials";
import { registerDocumentTools } from "./tools/document-tools";
import { registerCustomFieldTools } from "./tools/custom-field-tools";
import { registerFileTools } from "./tools/file-tools";
import { registerGitTools } from "./tools/git-tools";
import { registerIssueMetadataTools } from "./tools/issue-metadata-tools";
import { registerIssueTools } from "./tools/issue-tools";
import { registerNotificationTools } from "./tools/notification-tools";
import { registerProjectTools } from "./tools/project-tools";
import { registerSpaceTools } from "./tools/space-tools";
import { registerStarTools } from "./tools/star-tools";
import { registerStatusTools } from "./tools/status-tools";
import { registerTeamTools } from "./tools/team-tools";
import { registerUserTools } from "./tools/user-tools";
import { registerWatchingTools } from "./tools/watching-tools";
import { registerWebhookTools } from "./tools/webhook-tools";
import { registerWikiTools } from "./tools/wiki-tools";

export const SERVER_NAME = "Backlog Remote MCP Server";
export const SERVER_VERSION = "1.0.0";

export interface CreateServerOptions {
	/** BACKLOG_SPACES_CONFIG の生の値 (JSON文字列) */
	spacesConfig: string;
	/** ALLOWED_EMAILS の生の値 (JSON配列文字列)。空なら許可リストなしとして全員通す */
	allowedEmails?: string;
	/** 認証済みユーザーのメールアドレス */
	userEmail?: string;
	/**
	 * 利用者本人の Backlog API キー (スペース名 → キー)。
	 * リクエストごとにクライアントから運ばれてくるもので、サーバは保存しない。
	 * 指定されたスペースでは設定側の共有キーより優先される。
	 *
	 * 配列を渡すと、優先度の低い順に並んでいるものとして扱う。
	 * 運搬経路が複数ある場合 (トークンの封筒とヘッダ) に、後のものを優先させる。
	 */
	userKeys?: UserApiKeys | UserApiKeys[];
	/**
	 * クライアントが宣言した自分のスペース (スペース名 → ドメイン)。
	 * 設定側が allowClientSpaces を有効にしている場合のみ受け付ける。
	 */
	clientSpaces?: ClientSpaces;
}

/**
 * ALLOWED_EMAILS を小文字化した Set に変換する。
 * 不正な値 (JSON として壊れている、配列でない、文字列以外を含む) は null を返す。
 * null は isAccessDenied で「全員拒否」として扱う。設定ミスで認可境界が
 * 消える (全員通る) ことを防ぐため、壊れた設定は必ず閉じる側に倒す。
 */
export function parseAllowedEmails(raw?: string): Set<string> | null {
	try {
		const parsed = JSON.parse(raw || "[]");
		if (!Array.isArray(parsed)) return null;
		if (!parsed.every((e) => typeof e === "string")) return null;
		return new Set(parsed.map((e: string) => e.trim().toLowerCase()));
	} catch {
		return null;
	}
}

/**
 * ユーザーを拒否すべきなら true。
 * - 設定が壊れている (null) なら全員拒否する。
 * - 許可リストが空のときは制限なしとして扱う (既存の挙動を維持)。
 * - メールアドレスが空のユーザーは、許可リストがある限り通さない。
 */
export function isAccessDenied(allowedEmails: Set<string> | null, userEmail: string): boolean {
	if (allowedEmails === null) return true;
	if (allowedEmails.size === 0) return false;
	return !userEmail || !allowedEmails.has(userEmail.toLowerCase());
}

/**
 * MCP サーバを組み立てて返す。
 * 認可されていないユーザーには access_denied ツールのみを登録する。
 */
export function createMcpServer(options: CreateServerOptions): McpServer {
	const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });
	registerTools(server, options);
	return server;
}

/**
 * 既存の McpServer インスタンスにツールを登録する。
 * server インスタンスを実行環境側が自前で保持する場合に使う。
 */
export function registerTools(server: McpServer, options: CreateServerOptions): void {
	const userEmail = (options.userEmail || "").toLowerCase();
	const allowedEmails = parseAllowedEmails(options.allowedEmails);

	if (isAccessDenied(allowedEmails, userEmail)) {
		server.tool("access_denied", "You are not authorized to use this server.", {}, async () => ({
			content: [
				{
					type: "text",
					text: `Access denied. User ${userEmail} is not authorized.`,
				},
			],
		}));
		return;
	}

	// 共有キーの上に本人のキーを重ねる。以降のツールは出所を意識しない。
	const sources = Array.isArray(options.userKeys)
		? options.userKeys
		: options.userKeys
			? [options.userKeys]
			: [];
	// スペースの集合を確定してからキーを重ねる。順序が逆だと、宣言された
	// スペース向けのキーが「知らないスペース」として弾かれる。
	const config: BacklogSpacesConfig = applyUserKeys(
		applyClientSpaces(parseSpacesConfig(options.spacesConfig), options.clientSpaces ?? {}),
		...sources,
	);
	registerSpaceTools(server, config);
	registerProjectTools(server, config);
	registerIssueTools(server, config);
	registerWikiTools(server, config);
	registerDocumentTools(server, config);
	registerGitTools(server, config);
	registerNotificationTools(server, config);
	registerFileTools(server, config);
	registerWebhookTools(server, config);
	registerWatchingTools(server, config);
	registerStatusTools(server, config);
	registerCustomFieldTools(server, config);
	registerTeamTools(server, config);
	registerStarTools(server, config);
	registerUserTools(server, config);
	registerIssueMetadataTools(server, config);
}
