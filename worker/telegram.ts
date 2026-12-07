/**
 * Telegram assistant: users link their leziman account once (`/start <code>` from the
 * website's Telegram page), then ask for documents in plain language. A model on Amazon
 * Bedrock (OpenAI-compatible chat completions on the bedrock-mantle endpoint) searches the
 * library with the tools in lib/library/assistant.ts and the bot sends the files it picks.
 * Restricted files are never available here.
 *
 *   npx tsx worker/telegram.ts
 *
 * Env: TELEGRAM_BOT_TOKEN, AWS_REGION (e.g. ap-southeast-2), AWS_BEARER_TOKEN_BEDROCK,
 * optional ASSISTANT_MODEL (default openai.gpt-oss-120b; any model GET /v1/models lists
 * in that region), APP_URL.
 */
import { and, eq, gt } from "drizzle-orm";
import { z } from "zod";
import * as s from "@/db/schema";
import { runTool, toolSchemas, visibleFiles, type Viewer } from "@/lib/library/assistant";
import { downloadObject, presignDownload } from "@/lib/s3/core";
import { createDb } from "./common";

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
if (!TOKEN) throw new Error("TELEGRAM_BOT_TOKEN is not set");
const MODEL = process.env.ASSISTANT_MODEL ?? "openai.gpt-oss-120b";
const BEDROCK_KEY = process.env.AWS_BEARER_TOKEN_BEDROCK;
if (!BEDROCK_KEY) throw new Error("AWS_BEARER_TOKEN_BEDROCK is not set");
const CHAT_URL = `https://bedrock-mantle.${process.env.AWS_REGION ?? "ap-southeast-2"}.api.aws/v1/chat/completions`;
const APP_URL = process.env.APP_URL ?? "";
const TG = `https://api.telegram.org/bot${TOKEN}`;
const MAX_SEND_BYTES = 49 * 1024 * 1024; // Telegram bots may upload up to 50 MB
const MAX_TOOL_ROUNDS = 8;
const HISTORY_TURNS = 6;
const HISTORY_IDLE_MS = 60 * 60_000;

const { db } = createDb(undefined, 5);

// --- Telegram API -------------------------------------------------------------------

type TgMessage = { chat: { id: number; type: string }; from?: { id: number; username?: string }; text?: string };
type TgUpdate = { update_id: number; message?: TgMessage };

async function tg<T = unknown>(method: string, body: Record<string, unknown> | FormData): Promise<T> {
  const res = await fetch(`${TG}/${method}`, {
    method: "POST",
    ...(body instanceof FormData ? { body } : { body: JSON.stringify(body), headers: { "content-type": "application/json" } }),
  });
  const json = (await res.json()) as { ok: boolean; result: T; description?: string };
  if (!json.ok) throw new Error(`Telegram ${method}: ${json.description}`);
  return json.result;
}

async function say(chatId: number, text: string) {
  for (let i = 0; i < text.length; i += 4000) {
    await tg("sendMessage", { chat_id: chatId, text: text.slice(i, i + 4000), link_preview_options: { is_disabled: true } });
  }
}

async function sendFile(chatId: number, file: typeof s.libraryFiles.$inferSelect) {
  if (file.size > MAX_SEND_BYTES) {
    const url = await presignDownload(file.s3Key, file.name, true);
    await say(chatId, `${file.name} terlalu besar untuk Telegram (${Math.round(file.size / 1048576)} MB). Unduh di sini (berlaku 5 menit):\n${url}`);
    return;
  }
  await tg("sendChatAction", { chat_id: chatId, action: "upload_document" }).catch(() => {});
  const bytes = await downloadObject(file.s3Key);
  const form = new FormData();
  form.set("chat_id", String(chatId));
  form.set("document", new Blob([new Uint8Array(bytes)], { type: file.mime }), file.name);
  await tg("sendDocument", form);
}

// --- Linking ---------------------------------------------------------------------------

async function linkedUser(telegramUserId: number) {
  const [row] = await db
    .select({ userId: s.users.id, username: s.users.username })
    .from(s.telegramLinks)
    .innerJoin(s.users, eq(s.users.id, s.telegramLinks.userId))
    .where(eq(s.telegramLinks.telegramUserId, telegramUserId));
  return row ?? null;
}

async function link(msg: TgMessage, code: string) {
  const from = msg.from!;
  const [row] = await db
    .delete(s.telegramLinkCodes)
    .where(and(eq(s.telegramLinkCodes.code, code.toUpperCase()), gt(s.telegramLinkCodes.expiresAt, new Date())))
    .returning({ userId: s.telegramLinkCodes.userId });
  if (!row) return say(msg.chat.id, "Kode tidak valid atau sudah kedaluwarsa. Buat kode baru di halaman Telegram leziman.");
  await db.transaction(async (tx) => {
    await tx.delete(s.telegramLinks).where(eq(s.telegramLinks.telegramUserId, from.id));
    await tx.delete(s.telegramLinks).where(eq(s.telegramLinks.userId, row.userId));
    await tx.insert(s.telegramLinks).values({ telegramUserId: from.id, userId: row.userId, telegramUsername: from.username ?? null });
  });
  const user = await linkedUser(from.id);
  history.delete(msg.chat.id);
  return say(
    msg.chat.id,
    `Terhubung sebagai ${user?.username}. Silakan minta dokumen, misalnya:\n• kirim SKP Mita Rosaliza 2024\n• laporan survei kepuasan triwulan III 2025\n• apa isi perjanjian kinerja wakil dekan I?`,
  );
}

// --- Assistant model ---------------------------------------------------------------------

const SYSTEM = `Kamu adalah asisten arsip dokumen FISIP Universitas Riau di Telegram. Pengguna meminta dokumen dari perpustakaan dokumen leziman (SKP, SK, laporan, notulen, perjanjian kinerja, bukti Zona Integritas, SAKIP, dll.).

Cara kerja:
- Selalu cari dengan search_files sebelum menjawab tentang dokumen; jangan mengarang nama file atau isi dokumen.
- Coba beberapa kata kunci yang berbeda bila hasil pertama tidak cocok (nama orang, jenis dokumen, tahun, unit).
- Bila pengguna meminta file dan pilihannya jelas, panggil send_files dengan id file tersebut (paling banyak 5). Bila ada beberapa kandidat yang mirip, tampilkan daftar singkat bernomor (nama file, tahun) dan tanyakan yang mana.
- Untuk pertanyaan tentang isi dokumen, gunakan read_file_text lalu jawab singkat dengan menyebut nama file sumbernya.
- Jangan pernah menuliskan NIP, NIK, nomor telepon, alamat, gaji, atau nilai kinerja seseorang, meskipun ada di teks dokumen.
- Jawab dalam bahasa pengguna (biasanya Bahasa Indonesia), singkat dan ramah. Telegram menampilkan teks polos: jangan pakai Markdown, tabel, atau tanda **.
- Setelah send_files, cukup sebutkan file apa yang dikirim; file akan muncul di chat setelah pesanmu.`;

const sendFilesInput = { ids: z.array(z.string().uuid()).min(1).max(5).describe("File ids from search_files, in the order to send") };

type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };
type ChatResponse = {
  choices: { finish_reason: string; message: { content: string | null; tool_calls?: ToolCall[] } }[];
  usage?: { prompt_tokens: number; completion_tokens: number };
};

const TOOLS = [
  ...Object.entries(toolSchemas).map(([name, def]) => ({ name, description: def.description, input: def.input })),
  { name: "send_files", description: "Send library files to the user's Telegram chat. Use when the user asks for the file itself.", input: sendFilesInput },
].map(({ name, description, input }) => ({ type: "function", function: { name, description, parameters: z.toJSONSchema(z.object(input)) } }));

async function chat(messages: ChatMessage[]): Promise<ChatResponse> {
  const res = await fetch(CHAT_URL, {
    method: "POST",
    headers: { authorization: `Bearer ${BEDROCK_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: 4096, messages: [{ role: "system", content: SYSTEM }, ...messages], tools: TOOLS }),
  });
  if (!res.ok) throw new Error(`Bedrock ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return (await res.json()) as ChatResponse;
}

/** Telegram shows plain text; some models still emit Markdown emphasis, headings and tables. */
const plainText = (t: string) =>
  t
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/^[ \t]*\|?([ \t]*:?-{3,}:?[ \t]*\|)+[ \t]*:?-*:?[ \t]*$\n?/gm, "") // table separator rows
    .replace(/^[ \t]*\|(.*)\|[ \t]*$/gm, (_, row: string) => "• " + row.split("|").map((c) => c.trim()).filter(Boolean).join(" – "));

/** Text-only history per chat (tool calls stay inside one request). */
const history = new Map<number, { turns: ChatMessage[]; at: number }>();

async function answer(chatId: number, viewer: Viewer, question: string) {
  const prev = history.get(chatId);
  const turns = prev && Date.now() - prev.at < HISTORY_IDLE_MS ? prev.turns : [];
  const messages: ChatMessage[] = [...turns, { role: "user", content: question }];
  const toSend: string[] = [];
  let reply = "";

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    await tg("sendChatAction", { chat_id: chatId, action: "typing" }).catch(() => {});
    const res = await chat(messages);
    const choice = res.choices[0];
    console.log(`[${chatId}] round ${round} ${choice.finish_reason} in=${res.usage?.prompt_tokens ?? 0} out=${res.usage?.completion_tokens ?? 0}`);

    const text = choice.message.content?.trim();
    if (text) reply = plainText(text);
    const calls = choice.message.tool_calls ?? [];
    if (!calls.length) break;

    messages.push({ role: "assistant", content: choice.message.content ?? "", tool_calls: calls });
    const results = await Promise.all(
      calls.map(async (call): Promise<ChatMessage> => {
        let input: unknown;
        try {
          input = JSON.parse(call.function.arguments || "{}");
        } catch {
          return { role: "tool", tool_call_id: call.id, content: "Error: arguments are not valid JSON" };
        }
        if (call.function.name === "send_files") {
          const parsed = z.object(sendFilesInput).safeParse(input);
          if (!parsed.success) return { role: "tool", tool_call_id: call.id, content: `Error: ${parsed.error.message}` };
          const files = await visibleFiles(db, parsed.data.ids, viewer);
          toSend.push(...files.map((f) => f.id));
          return { role: "tool", tool_call_id: call.id, content: JSON.stringify({ queued: files.map((f) => f.name), notAvailable: parsed.data.ids.length - files.length }) };
        }
        const r = await runTool(db, call.function.name, input, viewer);
        return { role: "tool", tool_call_id: call.id, content: r.isError ? `Error: ${r.text}` : r.text };
      }),
    );
    messages.push(...results);
  }

  if (!reply && !toSend.length) reply = "Maaf, saya belum menemukan jawabannya. Coba kata kunci lain.";
  if (reply) await say(chatId, reply);
  const files = await visibleFiles(db, [...new Set(toSend)].slice(0, 5), viewer);
  for (const f of files) {
    try {
      await sendFile(chatId, f);
    } catch (err) {
      console.error(`[${chatId}] send ${f.id}:`, err instanceof Error ? err.message : err);
      await say(chatId, `Gagal mengirim ${f.name}.`);
    }
  }

  const next: ChatMessage[] = [...turns, { role: "user", content: question }, { role: "assistant", content: reply || "(file dikirim)" }];
  history.set(chatId, { turns: next.slice(-HISTORY_TURNS * 2), at: Date.now() });
}

// --- Update loop -------------------------------------------------------------------------

async function handle(msg: TgMessage) {
  const chatId = msg.chat.id;
  const text = msg.text?.trim();
  if (!text || !msg.from) return;
  if (msg.chat.type !== "private") return say(chatId, "Bot ini hanya melayani chat pribadi.");

  const start = /^\/start(?:@\w+)?\s+(\S+)/.exec(text);
  if (start) return link(msg, start[1]);

  const user = await linkedUser(msg.from.id);
  if (!user) {
    return say(
      chatId,
      `Akun Telegram ini belum terhubung ke leziman. Masuk ke ${APP_URL ? `${APP_URL}/telegram` : "leziman, buka halaman Telegram"}, klik "Connect Telegram", lalu kirim /start <kode> ke sini.`,
    );
  }
  if (/^\/start\b/.test(text)) return say(chatId, `Halo ${user.username}! Sebutkan dokumen yang Anda cari.`);
  if (/^\/(reset|baru)\b/.test(text)) {
    history.delete(chatId);
    return say(chatId, "Percakapan dimulai ulang.");
  }
  if (/^\/unlink\b/.test(text)) {
    await db.delete(s.telegramLinks).where(eq(s.telegramLinks.telegramUserId, msg.from.id));
    history.delete(chatId);
    return say(chatId, "Akun Telegram ini sudah dilepas dari leziman.");
  }
  await answer(chatId, { userId: user.userId, isAdmin: false }, text.slice(0, 2000));
}

/** One message at a time per chat; chats run in parallel. */
const queues = new Map<number, Promise<void>>();
function enqueue(msg: TgMessage) {
  const id = msg.chat.id;
  const next = (queues.get(id) ?? Promise.resolve())
    .then(() => handle(msg))
    .catch(async (err) => {
      console.error(`[${id}]`, err instanceof Error ? err.message : err);
      await say(id, "Maaf, terjadi kesalahan. Coba lagi sebentar lagi.").catch(() => {});
    });
  queues.set(id, next);
  void next.finally(() => queues.get(id) === next && queues.delete(id));
}

async function main() {
  await tg("setMyCommands", {
    commands: [
      { command: "start", description: "Mulai / hubungkan akun" },
      { command: "reset", description: "Mulai percakapan baru" },
      { command: "unlink", description: "Lepaskan akun Telegram dari leziman" },
    ],
  });
  const me = await tg<{ username: string }>("getMe", {});
  console.log(`@${me.username} running with ${MODEL}`);
  let offset = 0;
  for (;;) {
    try {
      const updates = await tg<TgUpdate[]>("getUpdates", { offset, timeout: 50, allowed_updates: ["message"] });
      for (const u of updates) {
        offset = u.update_id + 1;
        if (u.message) enqueue(u.message);
      }
    } catch (err) {
      console.error("poll:", err instanceof Error ? err.message : err);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}

void main();
