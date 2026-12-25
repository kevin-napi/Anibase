"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "./auth";
import { refuseOwnCase } from "./ban-data";
import { isRowId } from "./forum";
import { PostError } from "./forum-data";
import {
  decideMessage,
  getMessageWriter,
  insertMessage,
  reportMessage,
} from "./message-data";
import { isUserId, parseMessage, type Message } from "./messages";
import { isModerator } from "./report-data";
import { isReportReason, type ReportReason } from "./review";

const SIGNED_OUT = { error: "You've been signed out. Sign in and try again." };
const BAD_REQUEST = {
  error: "That didn't work. Reload the page and try again.",
};
const FAILED = { error: "That didn't send. Please try again." };

function explain(error: unknown) {
  if (error instanceof PostError) return { error: error.message };
  console.error("A message action failed", error);
  return FAILED;
}

// The first two don't refresh the page, as that could lose what someone is
// writing.

/**
 * The viewer is who the page was made for. Someone else may have signed in
 * since, in another tab, and shouldn't send what the first one wrote.
 */
export async function sendMessage(
  viewerId: string,
  otherId: string,
  input: string,
  sendKey: string,
): Promise<{ sent: Message } | { error: string }> {
  const user = await getCurrentUser();
  if (!user || user.id !== viewerId) return SIGNED_OUT;
  if (!isUserId(otherId) || otherId === user.id || !isUserId(sendKey)) {
    return BAD_REQUEST;
  }
  const parsed = parseMessage(input);
  if ("error" in parsed) return parsed;
  try {
    return {
      sent: await insertMessage(user.id, otherId, parsed.body, sendKey),
    };
  } catch (error) {
    return explain(error);
  }
}

export async function sendMessageReport(
  messageId: number,
  reason: ReportReason,
): Promise<{ error?: string }> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  if (!isRowId(messageId) || !isReportReason(reason)) return BAD_REQUEST;
  try {
    await reportMessage(user.id, messageId, reason);
    return {};
  } catch (error) {
    return explain(error);
  }
}

export type MessageDecision = "keep" | "remove" | "restore";
const DECISIONS: MessageDecision[] = ["keep", "remove", "restore"];

export async function decideOnMessage(
  messageId: number,
  decision: MessageDecision,
): Promise<{ error?: string }> {
  const user = await getCurrentUser();
  try {
    if (!user || !(await isModerator(user.id))) {
      return { error: "Only moderators can do that." };
    }
    if (!isRowId(messageId) || !DECISIONS.includes(decision)) {
      return BAD_REQUEST;
    }
    const refusal = await refuseOwnCase(
      user.id,
      await getMessageWriter(messageId),
    );
    if (refusal) return { error: refusal };
    await decideMessage(messageId, decision);
    refresh();
    return {};
  } catch (error) {
    console.error("Could not settle a report", error);
    return { error: "That didn't save. Please try again." };
  }
}
