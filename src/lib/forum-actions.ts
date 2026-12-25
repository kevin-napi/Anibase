"use server";

import { refresh } from "next/cache";
import { getCurrentUser, type CurrentUser } from "./auth";
import { banMessage } from "./ban";
import { getBan, refuseOwnCase } from "./ban-data";
import { isScore } from "./episodes";
import {
  areRowIds,
  findBoard,
  isRowId,
  MAX_QUOTES,
  parsePoll,
  parsePost,
  parseTitle,
  postHref,
  type PollInput,
  type PostInput,
} from "./forum";
import {
  addPoll,
  decidePost,
  deletePost,
  findPost,
  getPostWriter,
  getTopicStarter,
  insertReply,
  insertTopic,
  PostError,
  reportPost,
  renameTopic,
  saveRating,
  saveVote,
  setPollClosed,
  setTopicFlags,
  setTopicRemoved,
  updatePost,
} from "./forum-data";
import { saveImage } from "./image-data";
import { cleanGif, readImage } from "./image-file";
import { getOwnProfile } from "./profile-data";
import { isModerator } from "./report-data";
import { isReportReason, type ReportReason } from "./review";

export type ForumResult = { error?: string; href?: string };

const FAILED = "That didn't save. Please try again.";
const BAD_REQUEST = {
  error: "That didn't work. Reload the page and try again.",
};

/** Runs an action for the signed-in user and turns failures into messages. */
async function run(
  action: (user: CurrentUser) => Promise<ForumResult | void>,
): Promise<ForumResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "You've been signed out. Sign in and try again." };
  try {
    const result = (await action(user)) ?? {};
    if (!result.error) refresh();
    return result;
  } catch (error) {
    if (error instanceof PostError) return { error: error.message };
    console.error("A forum action failed", error);
    return { error: FAILED };
  }
}

async function refuseBanned(user: CurrentUser) {
  const ban = await getBan(user.id);
  if (ban) throw new PostError(banMessage(ban));
}

/** Posts are signed with a public profile. */
async function requireWriter(user: CurrentUser) {
  await refuseBanned(user);
  if (!(await getOwnProfile(user.id))) {
    throw new PostError("Create your public profile first.");
  }
}

export async function startTopic(
  boardId: string,
  input: { title: string; post: PostInput; poll: PollInput | null },
): Promise<ForumResult> {
  return run(async (user) => {
    const board = findBoard(boardId);
    if (!board) return BAD_REQUEST;
    const title = parseTitle(input?.title);
    if (typeof title !== "string") return title;
    const post = parsePost(input.post);
    if ("error" in post) return post;
    const poll = input.poll ? parsePoll(input.poll) : null;
    if (poll && "error" in poll) return poll;
    if (board.isAutomatic) return BAD_REQUEST;
    if (board.isStaffOnly && !(await isModerator(user.id))) {
      return { error: "Only moderators start topics here." };
    }
    await requireWriter(user);
    const id = await insertTopic(user.id, board.id, title, post, poll);
    return { href: `/forum/topic/${id}` };
  });
}

export async function reply(
  topicId: number,
  input: PostInput,
  quotedIds: number[],
): Promise<ForumResult> {
  return run(async (user) => {
    if (!isRowId(topicId) || !areRowIds(quotedIds, MAX_QUOTES)) {
      return BAD_REQUEST;
    }
    const post = parsePost(input);
    if ("error" in post) return post;
    await requireWriter(user);
    const id = await insertReply(user.id, topicId, post, quotedIds);
    const place = await findPost(id);
    return { href: postHref(topicId, id, place?.before ?? 0) };
  });
}

export async function editPost(
  postId: number,
  input: PostInput,
): Promise<ForumResult> {
  return run(async (user) => {
    if (!isRowId(postId)) return BAD_REQUEST;
    const post = parsePost(input);
    if ("error" in post) return post;
    await refuseBanned(user);
    await updatePost(user.id, postId, post);
  });
}

export async function removeOwnPost(
  postId: number,
  boardId: string,
): Promise<ForumResult> {
  return run(async (user) => {
    const board = findBoard(boardId);
    if (!isRowId(postId) || !board) return BAD_REQUEST;
    const isTopicGone = await deletePost(user.id, postId);
    if (isTopicGone) return { href: `/forum/${board.id}` };
  });
}

export async function editTitle(
  topicId: number,
  input: string,
): Promise<ForumResult> {
  return run(async (user) => {
    if (!isRowId(topicId)) return BAD_REQUEST;
    const title = parseTitle(input);
    if (typeof title !== "string") return title;
    await refuseBanned(user);
    await renameTopic(user.id, topicId, title, await isModerator(user.id));
  });
}

/** Takes one picture for a post that is being written. */
export async function uploadImage(
  form: FormData,
): Promise<{ id: string } | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "You've been signed out. Sign in and try again." };
  const file = form.get("file");
  if (!(file instanceof File)) return BAD_REQUEST;
  try {
    const data = Buffer.from(await file.arrayBuffer());
    const info = readImage(data);
    if (!info) return { error: "That isn't an image we can show." };
    await requireWriter(user);
    const clean =
      info.type === "image/gif" ? Buffer.from(cleanGif(data)) : data;
    return await saveImage(user.id, info, clean);
  } catch (error) {
    if (error instanceof PostError) return { error: error.message };
    console.error("Could not save an image", error);
    return { error: "That image didn't upload. Please try again." };
  }
}

export async function createPoll(
  topicId: number,
  input: PollInput,
): Promise<ForumResult> {
  return run(async (user) => {
    if (!isRowId(topicId)) return BAD_REQUEST;
    const poll = parsePoll(input);
    if ("error" in poll) return poll;
    await refuseBanned(user);
    await addPoll(user.id, topicId, poll);
  });
}

export async function vote(
  topicId: number,
  position: number,
): Promise<ForumResult> {
  return run(async (user) => {
    if (!isRowId(topicId) || !isRowId(position + 1)) return BAD_REQUEST;
    await refuseBanned(user);
    await saveVote(user.id, topicId, position);
  });
}

export async function rateEpisode(
  topicId: number,
  score: number,
): Promise<ForumResult> {
  return run(async (user) => {
    if (!isRowId(topicId) || !isScore(score)) return BAD_REQUEST;
    await refuseBanned(user);
    await saveRating(user.id, topicId, score);
  });
}

export async function closePoll(
  topicId: number,
  isClosed: boolean,
): Promise<ForumResult> {
  return run(async (user) => {
    if (!isRowId(topicId)) return BAD_REQUEST;
    await refuseBanned(user);
    await setPollClosed(user.id, topicId, isClosed === true);
  });
}

export async function sendPostReport(
  postId: number,
  reason: ReportReason,
): Promise<ForumResult> {
  return run(async (user) => {
    if (!isRowId(postId) || !isReportReason(reason)) return BAD_REQUEST;
    await refuseBanned(user);
    await reportPost(user.id, postId, reason);
  });
}

// For moderators ------------------------------------------------------------

const NOT_MODERATOR = { error: "Only moderators can do that." };

export type PostDecision = "keep" | "remove" | "restore";
const DECISIONS: PostDecision[] = ["keep", "remove", "restore"];

export async function decideOnPost(
  postId: number,
  decision: PostDecision,
): Promise<ForumResult> {
  return run(async (user) => {
    if (!(await isModerator(user.id))) return NOT_MODERATOR;
    if (!isRowId(postId) || !DECISIONS.includes(decision)) return BAD_REQUEST;
    const refusal = await refuseOwnCase(user.id, await getPostWriter(postId));
    if (refusal) return { error: refusal };
    await decidePost(postId, decision);
  });
}

export type TopicSwitch =
  | "pin"
  | "unpin"
  | "lock"
  | "unlock"
  | "remove"
  | "restore";

export async function switchTopic(
  topicId: number,
  action: TopicSwitch,
): Promise<ForumResult> {
  return run(async (user) => {
    if (!(await isModerator(user.id))) return NOT_MODERATOR;
    if (!isRowId(topicId)) return BAD_REQUEST;
    const refusal = await refuseOwnCase(
      user.id,
      await getTopicStarter(topicId),
    );
    if (refusal) return { error: refusal };
    switch (action) {
      case "pin":
      case "unpin":
        return setTopicFlags(topicId, { isPinned: action === "pin" });
      case "lock":
      case "unlock":
        return setTopicFlags(topicId, { isLocked: action === "lock" });
      case "remove":
      case "restore":
        return setTopicRemoved(topicId, action === "remove");
      default:
        return BAD_REQUEST;
    }
  });
}
