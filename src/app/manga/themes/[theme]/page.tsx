import { ThemePage, themeMetadata } from "@/components/theme-pages";

type Props = PageProps<"/manga/themes/[theme]">;

export const generateMetadata = ({ params }: Props) =>
  themeMetadata({ kind: "manga", params });

export default function Page(props: Props) {
  return <ThemePage kind="manga" {...props} />;
}
