import { MediaPage, mediaMetadata } from "@/components/media-page";

type Props = PageProps<"/anime/[id]">;

export function generateMetadata({ params }: Props) {
  return mediaMetadata({ kind: "anime", params });
}

export default function AnimePage({ params, searchParams }: Props) {
  return <MediaPage kind="anime" params={params} searchParams={searchParams} />;
}
