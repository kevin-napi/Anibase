import { authErrorMessage } from "@/lib/providers";

export function AuthError({ code }: { code?: string | string[] }) {
  if (!code) return null;
  return (
    <p role="alert" className="mt-6 rounded-md border border-accent px-4 py-3">
      {authErrorMessage(Array.isArray(code) ? code[0] : code)}
    </p>
  );
}
