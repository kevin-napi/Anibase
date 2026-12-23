import { ThemePage, themeMetadata } from "@/components/theme-pages";

type Props = PageProps<"/anime/themes/[theme]">;

export const generateMetadata = ({ params }: Props) =>
  themeMetadata({ kind: "anime", params });

export default function Page(props: Props) {
  return <ThemePage kind="anime" {...props} />;
}
