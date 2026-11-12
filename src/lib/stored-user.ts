import type { User } from "@supabase/supabase-js";

/** Reads the saved session without loading the Supabase client: pages that only need to know stay light. */
export function storedUser(): User | null {
  try {
    for (const key of Object.keys(localStorage))
      if (/^sb-.+-auth-token$/.test(key)) {
        const user = (JSON.parse(localStorage.getItem(key) ?? "{}") as {
          user?: User;
        }).user;
        if (user?.id) return user;
      }
  } catch {}
  return null;
}
