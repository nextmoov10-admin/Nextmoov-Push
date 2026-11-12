import {
  Activity,
  Binoculars,
  BriefcaseBusiness,
  Building2,
  ClipboardList,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import type { ContactCharacter } from "@/lib/catalogue";

const icons: Record<ContactCharacter, LucideIcon> = {
  coach: ClipboardList,
  scout: Binoculars,
  staff: UsersRound,
  trainer: Activity,
  director: BriefcaseBusiness,
  welcome: Building2,
};

/** A contact is shown by what they do: no invented face for a real person. */
export function RoleMark({ role }: { role: ContactCharacter }) {
  const Icon = icons[role];
  return (
    <span className="role-mark" aria-hidden="true">
      <Icon size={20} strokeWidth={1.75} />
    </span>
  );
}

const initial = (word = "") => word.trim().charAt(0).toLocaleUpperCase("fr");

/** The player without a photo: their initials, or a neutral icon before they have a name. */
export function PlayerInitials({
  firstName,
  lastName,
}: {
  firstName?: string;
  lastName?: string;
}) {
  const letters = initial(firstName) + initial(lastName);
  return (
    <span className="player-initials" aria-hidden="true">
      {letters || <UserRound size="50%" strokeWidth={1.5} />}
    </span>
  );
}
