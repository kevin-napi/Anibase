"use client";

import Image from "next/image";
import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  FAVORITE_KINDS,
  MAX_BIO,
  MAX_FAVORITES,
  MAX_NAME,
  galleryHref,
  pictureValue,
  uploadHref,
  type FavoriteKind,
  type Profile,
} from "@/lib/profile";
import { updateProfile, type FavoriteOption } from "@/lib/profile-actions";
import { FavoritesPicker } from "./favorites-picker";
import { useOnLeave } from "./use-on-leave";

const FIELD =
  "mt-1 block w-full rounded-md border border-line bg-panel px-3 py-2";

type Props = {
  profile: Profile | null;
  /** Those that AniList still has. */
  favorites: Record<FavoriteKind, FavoriteOption[]>;
  loginImage: string | null;
  /** Characters that can be used as a picture. */
  characters: { id: number; name: string; image: string }[];
};

export function ProfileForm({
  profile,
  favorites,
  loginImage,
  characters,
}: Props) {
  const [state, action, isPending] = useActionState(updateProfile, {
    error: "",
  });
  // Only what the last try said, and only until they leave the page.
  const [old, setOld] = useState(state);
  useOnLeave(() => setOld(state));
  const picture = pictureValue(profile?.picture ?? { from: "initial" });
  const uploadId =
    profile?.picture.from === "upload" ? profile.picture.id : null;
  const galleryId =
    profile?.picture.from === "character" ? profile.picture.galleryId : null;

  // Next.js looks for the part that a link points to before this has loaded.
  const favoritesSection = useRef<HTMLElement>(null);
  useEffect(() => {
    if (location.hash === "#favorites") {
      favoritesSection.current?.scrollIntoView();
    }
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    // Submitting through the action attribute would clear the fields on errors.
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(() => action(form));
  }

  return (
    <form onSubmit={submit} className="mt-8 space-y-8">
      <label className="block font-semibold">
        Username
        <input
          name="handle"
          required
          minLength={3}
          maxLength={20}
          pattern="[A-Za-z0-9_]+"
          title="Letters, numbers and underscores"
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          defaultValue={profile?.handle}
          className={`${FIELD} font-normal`}
        />
        <span className="mt-1 block text-sm font-normal text-muted">
          Your page will be at /u/username.
        </span>
      </label>
      <label className="block font-semibold">
        Display name
        <input
          name="name"
          maxLength={MAX_NAME}
          autoComplete="off"
          placeholder="Same as your username"
          defaultValue={profile?.name}
          className={`${FIELD} font-normal placeholder:text-muted`}
        />
      </label>
      <label className="block font-semibold">
        Description
        <textarea
          name="bio"
          rows={4}
          maxLength={MAX_BIO}
          defaultValue={profile?.bio}
          className={`${FIELD} font-normal`}
        />
        <span className="mt-1 block text-sm font-normal text-muted">
          Up to {MAX_BIO} characters.
        </span>
      </label>

      <fieldset>
        <legend className="font-semibold">Picture</legend>
        <p className="mt-1 text-sm text-muted">
          Use one of the 50 rarest characters in your collection. Open your
          daily box to get more. Some have other pictures to use on their own
          page.
          {uploadId &&
            " If you save another picture, the one you uploaded is deleted."}
        </p>
        {/* As it's now, so that saving leaves alone what wasn't changed. */}
        <input type="hidden" name="picture-before" value={picture} />
        <div className="mt-3 flex max-h-80 flex-wrap gap-3 overflow-y-auto p-1">
          <PictureOption value="initial" label="Your initial" current={picture}>
            <span className="grid size-full place-items-center font-display text-2xl font-bold">
              Aa
            </span>
          </PictureOption>
          {uploadId && (
            <PictureOption
              value={picture}
              label="The picture you uploaded"
              current={picture}
            >
              <Picture src={uploadHref(uploadId)} />
            </PictureOption>
          )}
          {galleryId && (
            <PictureOption
              value={picture}
              label="The one from a character's page"
              current={picture}
            >
              <Picture src={galleryHref(galleryId)} />
            </PictureOption>
          )}
          {loginImage && (
            <PictureOption
              value="login"
              label="Your Discord or Google picture"
              current={picture}
            >
              <Picture src={loginImage} />
            </PictureOption>
          )}
          {characters.map(({ id, name, image }) => (
            <PictureOption
              key={id}
              value={`character:${id}`}
              label={name}
              current={picture}
            >
              <Picture src={image} />
            </PictureOption>
          ))}
        </div>
      </fieldset>

      <section id="favorites" ref={favoritesSection} className="scroll-mt-6">
        <h2 className="font-display text-2xl font-bold">Favorites</h2>
        <p className="mt-1 text-sm text-muted">
          Up to {MAX_FAVORITES} of each, best first. The banner of your first
          anime goes at the top of your profile.
        </p>
        <div className="mt-5 space-y-8">
          {FAVORITE_KINDS.map((kind) => (
            <FavoritesPicker
              key={kind}
              kind={kind}
              saved={favorites[kind]}
              savedIds={profile?.favorites[kind] ?? []}
            />
          ))}
        </div>
      </section>

      <fieldset className="space-y-3">
        <legend className="mb-3 font-semibold">Show on your profile</legend>
        <Checkbox name="showList" isOn={profile?.showList ?? true}>
          Your whole anime and manga lists, with ratings and progress, the
          stamps you got for them, and how similar they are to a visitor&apos;s
        </Checkbox>
        <Checkbox name="showCollection" isOn={profile?.showCollection ?? true}>
          Your character collection, and the stamps for it and your daily boxes
        </Checkbox>
      </fieldset>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          disabled={isPending}
          className="rounded-md bg-accent px-5 py-2.5 font-semibold text-ink hover:bg-fg hover:text-page disabled:opacity-60"
        >
          {profile ? "Save profile" : "Create public profile"}
        </button>
        <p role="alert">{state !== old && state.error}</p>
      </div>
      <p className="text-sm text-muted">
        Anyone can see your profile. We never show your email. If you use your
        Discord picture, its web address has your Discord ID in it.
      </p>
    </form>
  );
}

function Picture({ src }: { src: string }) {
  return (
    <Image
      src={src}
      alt=""
      fill
      sizes="72px"
      referrerPolicy="no-referrer"
      className="object-cover"
    />
  );
}

function PictureOption({
  value,
  label,
  current,
  children,
}: {
  value: string;
  label: string;
  current: string;
  children: React.ReactNode;
}) {
  return (
    <label
      title={label}
      className="relative size-18 cursor-pointer overflow-hidden rounded-lg bg-panel ring-accent has-checked:ring-4 has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-fg"
    >
      <input
        type="radio"
        name="picture"
        value={value}
        aria-label={label}
        defaultChecked={value === current}
        className="sr-only"
      />
      {children}
    </label>
  );
}

function Checkbox({
  name,
  isOn,
  children,
}: {
  name: string;
  isOn: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="flex items-center gap-3">
      <input
        type="checkbox"
        name={name}
        defaultChecked={isOn}
        className="size-5 shrink-0 accent-accent"
      />
      {children}
    </label>
  );
}
