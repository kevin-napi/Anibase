import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { getDb } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { getBan } from "@/lib/ban-data";
import { MAX_GALLERY } from "@/lib/gallery";
import { getGallery } from "@/lib/gallery-data";
import { canUpload } from "@/lib/picture-data";
import { galleryHref } from "@/lib/profile";
import { getOwnProfile, ownsCharacter } from "@/lib/profile-data";
import { isModerator } from "@/lib/report-data";
import { GalleryAdder } from "./gallery-adder";
import { GalleryPicker } from "./gallery-picker";

type Props = { id: number; name: string; image: string | null };

/** More pictures of a character, for the profiles of people with the card. */
export async function CharacterGallery(props: Props) {
  const user = await getCurrentUser();
  if (!getDb()) return null;
  try {
    return await Gallery({ ...props, userId: user?.id ?? null });
  } catch (error) {
    unstable_rethrow(error); // Next.js signals prerendering with errors.
    console.error("Could not load a gallery", error);
    return null;
  }
}

async function Gallery({
  id,
  name,
  image,
  userId,
}: Props & { userId: string | null }) {
  const [added, isOwned, profile, mayAdd, isStaff, ban] = await Promise.all([
    getGallery(id),
    userId !== null && ownsCharacter(userId, id),
    userId ? getOwnProfile(userId) : null,
    userId !== null && canUpload(userId, true),
    userId !== null && isModerator(userId),
    userId ? getBan(userId) : null,
  ]);
  const canAdd = mayAdd && !ban;
  if (added.length === 0 && !canAdd) return null;

  const { picture } = profile ?? {};
  const isCurrent = picture?.from === "character" && picture.id === id;
  const room = MAX_GALLERY - added.length;
  return (
    <section className="mt-14">
      <h2 className="font-display text-2xl font-bold">Pictures of {name}</h2>
      {added.length === 0 && (
        <p className="mt-1 text-muted">Nobody has added any yet.</p>
      )}
      {added.length > 0 && (
        <>
          <p className="mt-1 text-muted">
            {!isOwned ? (
              "Get this card from your daily box to use one as your profile picture."
            ) : profile ? (
              "You own this card, so you can use any of these as your profile picture."
            ) : (
              <>
                You own this card.{" "}
                <Link
                  href="/account/profile"
                  className="underline hover:text-accent-ink"
                >
                  Create your profile
                </Link>{" "}
                to use one of these as your picture.
              </>
            )}
          </p>
          <GalleryPicker
            // Starts over once their picture changes elsewhere.
            key={isCurrent ? (picture.galleryId ?? "anilist") : ""}
            characterId={id}
            name={name}
            current={isCurrent ? (picture.galleryId ?? "") : null}
            canUse={isOwned && profile !== null && !ban}
            hasUpload={picture?.from === "upload"}
            pictures={[
              ...(image ? [{ id: "", src: image, canRemove: false }] : []),
              ...added.map((it) => ({
                id: it.id,
                src: galleryHref(it.id),
                canRemove: isStaff || it.addedBy === userId,
              })),
            ]}
          />
        </>
      )}
      {canAdd &&
        (room > 0 ? (
          <GalleryAdder characterId={id} name={name} room={room} />
        ) : (
          <p className="mt-4 text-sm text-muted">
            That&apos;s all {MAX_GALLERY} pictures a character can have. Remove
            one to add another.
          </p>
        ))}
    </section>
  );
}
