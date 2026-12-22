import { MediaPage, mediaMetadata } from "@/components/media-page";

type Props = PageProps<"/manga/[id]">;

export function generateMetadata({ params }: Props) {
  return mediaMetadata({ kind: "manga", params });
}

export default function MangaPage({ params }: Props) {
  return <MediaPage kind="manga" params={params} />;
}
