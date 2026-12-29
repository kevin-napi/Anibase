import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Privacy and terms",
  description:
    "What Anistub keeps about you, who can see it, how to delete it, and the rules for using the site.",
};

/** Change this along with the text. */
const UPDATED = "December 29, 2026";

const LINK = "underline hover:text-accent-ink";

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 pt-12 sm:px-6">
      <h1 className="font-display text-4xl font-extrabold">
        Privacy and terms
      </h1>
      <p className="mt-2 text-muted">Last changed on {UPDATED}</p>

      <section className="mt-8 rounded-lg bg-panel p-5 shadow-[0_3px_0_var(--color-line)] sm:p-6">
        <h2 className="font-display text-xl font-bold">In short</h2>
        <List>
          <li>We show no ads, and we don&apos;t sell your data.</li>
          <li>You can look around without an account.</li>
          <li>
            We keep what the site needs to work, and you can delete your account
            yourself.
          </li>
          <li>Be kind, and only post what you&apos;re allowed to share.</li>
        </List>
      </section>

      <h2
        id="privacy"
        className="mt-14 scroll-mt-6 font-display text-3xl font-extrabold"
      >
        Privacy
      </h2>

      <Part title="What we keep">
        <List>
          <li>
            <b>From Discord or Google when you sign in:</b> your name, email
            address, picture, and the id of your account there. We never see
            your password, and we don&apos;t keep access to that account. If you
            disconnect one, we keep a scrambled code of it until you delete your
            account, so that nobody gets around a ban that way.
          </li>
          <li>
            <b>When you sign in:</b> your IP address and which browser you use.
            We delete those when you sign out, and otherwise soon after your
            sign-in runs out, which is after 30 days.
          </li>
          <li>
            <b>What you add:</b> your lists, when you finished what (only you
            see that), ratings, reviews, profile, favorites, friends, people you
            blocked, forum posts, pictures, votes, messages, reports, daily
            boxes, gifts you got and settings.
          </li>
          <li>
            <b>What comes with using the site:</b> your notifications, when you
            read a message or notification, and when you posted. For a day, we
            also keep when you reported something, sent a friend request,
            uploaded a picture for your profile or a character, or had one drawn
            of your year, so that nobody can do that without end.
          </li>
          <li>
            <b>If you upload a profile picture:</b> only the part you chose, in
            a smaller size. What cameras hide in photos, such as where they were
            taken, isn&apos;t kept. We also store who may upload one. The same
            goes for pictures you add to a character, along with who added them.
          </li>
          <li>
            <b>If you run a Discord server with our bot:</b> the ids of the
            server, and of the channel and role it uses for new episodes. These
            aren&apos;t part of an account: the bot&apos;s /episodes stop
            command deletes them.
          </li>
          <li>
            <b>If an admin gives you something in our Discord server:</b> what
            it was, the note with it, who gave it, when and in which channel,
            with your Discord ID and theirs. We keep the same when a gift is
            refused, and when someone uses the bot&apos;s commands for running
            that server. This log is there to prevent abuse.
          </li>
        </List>
        <p>
          When you import a list, we save the entries, not the file or the name
          you typed in.
        </p>
        <p>
          If something goes wrong on the site, our error logs say what broke and
          where. We leave out what you were saving, but a piece of it can slip
          through in an error message.
        </p>
      </Part>

      <Part title="Who can see it">
        <List>
          <li>
            <b>Everyone:</b> your public profile, reviews and forum posts. Your
            whole list, with ratings and progress, and your characters are there
            too, unless you turn that off when you{" "}
            <Link href="/account/profile" className={LINK}>
              edit your profile
            </Link>
            . Your reviews show your rating and progress for that title either
            way. If you use your Discord picture on your profile, its web
            address has your Discord ID in it, so people can look up that
            account. Your initial, a character or a picture you uploaded
            doesn&apos;t.
          </li>
          <li>
            <b>Also everyone:</b> pictures you add to a character, though only
            moderators see who added them, the month you joined, and the stamps
            on your profile. Some say how much you did here, such as that you
            have 5 friends, but not who they are, or that you wrote 10 reviews.
            People can also see which stamps you don&apos;t have yet. Characters
            you traded in count too. If you hide your list or your characters,
            the stamps for your list, or for your characters and daily boxes,
            are hidden with them. We don&apos;t save stamps: the site works them
            out when someone opens your profile.
          </li>
          <li>
            <b>Your friends:</b> the messages you write to them. They can still
            read those if you stop being friends.
          </li>
          <li>
            <b>Moderators:</b> what people report. For messages, that&apos;s
            only the reported one and not the rest of the conversation. We
            don&apos;t tell anyone who reported them. They can also still see
            what they removed, with its pictures, but not a profile picture or
            one of a character: those are deleted.
          </li>
          <li>
            <b>Admins:</b> what moderators can see, and the log of gifts and bot
            commands from our Discord server.
          </li>
          <li>
            <b>Only you:</b> your email address, who you blocked, and your
            settings.
          </li>
        </List>
        <p>
          Messages are private, but they aren&apos;t end-to-end encrypted.
          Whoever runs Anistub could technically read them in the database. We
          only look if we have to, to fix a problem, keep people safe or follow
          the law. Please don&apos;t send passwords or anything like that.
        </p>
      </Part>

      <Part title="What we use it for">
        <p>
          To run the site: to sign you in, show your list and posts, tell you
          about news, and stop spam and abuse. We don&apos;t use it for ads, and
          we put no trackers on the site. YouTube&apos;s player has its own
          rules, see Trailers below.
        </p>
      </Part>

      <Part title="Cookies and your browser">
        <p>
          We use cookies for signing in, and one with your account&apos;s id
          that remembers that you hid the welcome on the home page. They last up
          to 30 days, and the second one stays when you sign out. Another one
          remembers for a year whether you like to see other people&apos;s lists
          as covers or as a table, and doesn&apos;t say who you are. Your
          browser also remembers whether you picked light or dark mode, the id
          of the last Anistub account that was open in it, so that two open tabs
          don&apos;t mix up accounts, and a message you haven&apos;t sent yet,
          until you send it, sign out or close the tab.
        </p>
      </Part>

      <Part title="Other companies involved">
        <List>
          <li>
            <b>Vercel</b> runs the site and <b>Neon</b> its database, both in
            the United States. Like any host, they handle technical data such as
            your IP address.
          </li>
          <li>
            <b>Discord and Google</b> handle signing in, if you choose them.
          </li>
          <li>
            <b>AniList</b> provides the anime and manga data. What you search
            for is passed on to it, without saying who you are. If you import a
            list from there, so is the name you type in.
          </li>
          <li>
            <b>Pictures</b> of anime, manga, characters and voice actors load
            straight from AniList, and some profile pictures from Discord or
            Google. Those companies can see your IP address, as with any picture
            on the web.
          </li>
          <li>
            <b>Trailers</b> play from YouTube, which belongs to Google. Nothing
            loads from there until you press play. From then on, YouTube can see
            your IP address, which trailer you play and that you came from
            Anistub. It can save data in your browser and show ads, under
            Google&apos;s own privacy policy.
          </li>
        </List>
        <p>
          Otherwise we only share your data if the law makes us, or if someone
          is in danger.
        </p>
      </Part>

      <Part title="How long we keep it">
        <p>
          Until you delete it, or your whole account. You can do that at the
          bottom of your{" "}
          <Link href="/account" className={LINK}>
            account settings
          </Link>
          .
        </p>
        <p>
          An uploaded profile picture is deleted when you upload or pick another
          one, or take down your profile. Copies that browsers and our host keep
          for speed can last up to two hours longer. Pictures that you added to
          a character stay until you or a moderator removes them. If you delete
          your account, they stay without your name.
        </p>
        <p>
          Some things can&apos;t be deleted one by one: messages, votes, polls,
          episode ratings, reports, daily boxes, topics with replies, posts in
          closed topics, and what a moderator removed.
        </p>
        <p>
          Deleting your account removes these and everything else saved to it,
          except for:
        </p>
        <List>
          <li>
            The titles and polls of topics you started, without your post or
            name. They stay up if other people replied.
          </li>
          <li>
            Quotes: if someone quoted you in their post, the quote and your name
            stay there. That&apos;s also the case when you delete a single post.
          </li>
          <li>
            Messages, reviews and forum posts with an open report. A copy is
            kept until a moderator has looked at it, with its pictures, its
            writer&apos;s name and a scrambled code of their logins, also of
            ones they took off their account before. We also keep a copy when
            you change or delete a single post or review with an open report.
          </li>
          <li>
            If you&apos;re banned or muted, the reason and a scrambled code of
            your logins, so that it also counts for a new account. Once
            it&apos;s over, we clear that out from time to time. If your ban is
            for good, we keep this for good.
          </li>
          <li>
            The log of gifts and bot commands from our Discord server. We delete
            each entry after a year, and nobody can take one out before that.
          </li>
        </List>
        <p>
          Deleted data can also stay in our database&apos;s backups and in error
          logs for a while.
        </p>
      </Part>

      <Part title="Your rights">
        <p>
          You can see and change most of your data on the site. You can also ask
          us for a copy of it, or to correct or delete something you can&apos;t
          reach yourself. Depending on where you live, you may have more rights,
          such as complaining to a data protection authority.
        </p>
      </Part>

      <h2
        id="terms"
        className="mt-16 scroll-mt-6 font-display text-3xl font-extrabold"
      >
        Terms
      </h2>
      <p className="mt-4">By using Anistub, you agree to these.</p>

      <Part title="Your account">
        <List>
          <li>
            You need to be at least 13 to have an account, or older if that is
            what your country asks for.
          </li>
          <li>
            Keep your Discord or Google login safe. What happens with your
            account is up to you.
          </li>
          <li>Don&apos;t make a new account to get around a ban or a block.</li>
        </List>
      </Part>

      <Part title="What isn't allowed">
        <List>
          <li>Harassment, threats, hate, or sharing private information</li>
          <li>
            Anything illegal, and any sexual content that involves minors, drawn
            or not
          </li>
          <li>Pornography or gore</li>
          <li>Spam, scams, and pretending to be someone else</li>
          <li>Links to pirated anime or manga</li>
          <li>
            Breaking into the site, overloading it, or copying it in bulk with
            scripts
          </li>
        </List>
        <p>
          Please mark spoilers, too. If you see something that breaks these
          rules, use the &quot;Report&quot; button on the post, review or
          message.
        </p>
      </Part>

      <Part title="What you post">
        <p>
          It stays yours. You let us store it and show it on Anistub, until you
          delete it, apart from what stays up as described under &quot;How long
          we keep it&quot;. Only post what you made or are allowed to share. The
          same goes for a profile picture you upload, which has to be OK for
          everyone to see.
        </p>
      </Part>

      <Part title="What we can do">
        <p>
          Moderators can remove posts, reviews, messages and uploaded pictures,
          close topics, and ban people for a while or for good. Banned people
          can still look around and keep their list, but not post, vote, rate
          episodes, review, report, send messages, add friends or change their
          profile. Owners and admins can mute others who help run Anistub, for a
          week at most, which does the same. Whoever is banned or muted
          can&apos;t give gifts on Discord or have Shasho post on our server
          either. We can also change the site, or stop running it.
        </p>
      </Part>

      <Part title="No guarantees">
        <p>
          Anistub is free and comes as it is. We do our best, but it can be down
          or wrong, and things can get lost. As far as the law allows,
          we&apos;re not liable for damage that comes from using it. Characters
          and daily boxes are just for fun: they have no money value and
          can&apos;t be bought or sold.
        </p>
        <p>
          Anime, manga, characters and pictures belong to their owners. Anistub
          isn&apos;t part of AniList, Discord, Google or any studio or
          publisher.
        </p>
      </Part>

      <h2 className="mt-16 font-display text-3xl font-extrabold">
        Changes and questions
      </h2>
      <p className="mt-4">
        If we change something important here, we&apos;ll post it in the{" "}
        <Link href="/forum/announcements" className={LINK}>
          announcements
        </Link>
        . Questions are welcome on the{" "}
        <Link href="/forum/feedback" className={LINK}>
          site feedback board
        </Link>
        . Everyone can read it, so don&apos;t put anything private there.
      </p>
    </div>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8 space-y-3">
      <h3 className="font-display text-xl font-bold">{title}</h3>
      {children}
    </section>
  );
}

const List = ({ children }: { children: ReactNode }) => (
  <ul className="mt-3 list-disc space-y-2 pl-5">{children}</ul>
);
