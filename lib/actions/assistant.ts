"use server";

import { randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { signedIn } from "./_shared";

const CODE_TTL_MS = 15 * 60_000;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** The signed-in user's Telegram link, plus the bot's username for the deep link. */
export async function telegramStatus() {
  const me = await signedIn();
  const link = await db.query.telegramLinks.findFirst({ where: eq(s.telegramLinks.userId, me.userId) });
  return {
    linked: !!link,
    telegramUsername: link?.telegramUsername ?? null,
    botUsername: process.env.TELEGRAM_BOT_USERNAME ?? null,
  };
}

/** A one-time code (valid 15 minutes) that the user sends to the bot as `/start <code>`. */
export async function createTelegramLinkCode() {
  const me = await signedIn();
  const code = Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  await db.delete(s.telegramLinkCodes).where(eq(s.telegramLinkCodes.userId, me.userId));
  await db.insert(s.telegramLinkCodes).values({ code, userId: me.userId, expiresAt: new Date(Date.now() + CODE_TTL_MS) });
  return { code, expiresInMinutes: CODE_TTL_MS / 60_000 };
}

export async function unlinkTelegram() {
  const me = await signedIn();
  await db.delete(s.telegramLinks).where(eq(s.telegramLinks.userId, me.userId));
  return { ok: true };
}
