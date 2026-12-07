"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createTelegramLinkCode, telegramStatus, unlinkTelegram } from "@/lib/actions/assistant";

type Status = Awaited<ReturnType<typeof telegramStatus>>;

export default function TelegramPage() {
  const [status, setStatus] = useState<Status | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    telegramStatus().then(setStatus, () => setError("Please sign in first."));
  }, []);
  useEffect(load, [load]);

  const newCode = async () => setCode((await createTelegramLinkCode()).code);
  const unlink = async () => {
    await unlinkTelegram();
    setCode(null);
    load();
  };

  const deepLink = status?.botUsername && code ? `https://t.me/${status.botUsername}?start=${code}` : null;

  return (
    <div className="min-h-screen bg-zinc-50 px-4 py-10">
      <div className="mx-auto max-w-lg rounded-lg border border-zinc-200 bg-white p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-semibold text-zinc-900">Telegram assistant</h1>
          <Link href="/library" className="text-sm text-zinc-600 hover:text-black">Back to library</Link>
        </div>
        <p className="text-sm text-zinc-700">
          Ask for documents in Telegram, for example &ldquo;kirim SKP saya 2024&rdquo; or &ldquo;laporan survei kepuasan triwulan III 2025&rdquo;.
          The assistant searches the library and sends the files to your chat. Restricted files are never sent to Telegram.
        </p>
        {error && <p className="text-sm text-red-700">{error}</p>}
        {status?.linked ? (
          <div className="space-y-3">
            <p className="text-sm text-zinc-900">
              Linked{status.telegramUsername ? ` to @${status.telegramUsername}` : ""}.
              {status.botUsername && (
                <> Open <a className="underline" href={`https://t.me/${status.botUsername}`}>@{status.botUsername}</a> to chat.</>
              )}
            </p>
            <button onClick={unlink} className="rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-800 hover:bg-zinc-100">
              Unlink Telegram
            </button>
          </div>
        ) : status ? (
          <div className="space-y-3">
            {!code ? (
              <button onClick={newCode} className="rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-700">
                Connect Telegram
              </button>
            ) : (
              <div className="space-y-2 text-sm text-zinc-800">
                {deepLink && (
                  <a href={deepLink} className="inline-block rounded-md bg-zinc-900 px-3 py-2 font-medium text-white hover:bg-zinc-700">
                    Open Telegram and link
                  </a>
                )}
                <p>
                  Or send this to {status.botUsername ? `@${status.botUsername}` : "the bot"}:{" "}
                  <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono">/start {code}</code>
                </p>
                <p className="text-zinc-600">The code works once and expires in 15 minutes.</p>
                <button onClick={load} className="rounded-md border border-zinc-300 px-3 py-2 hover:bg-zinc-100">I&rsquo;ve linked it</button>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
