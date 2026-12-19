// What to show for a signed-in user: the name if there is one, else the email; the avatar letter is its first letter.
export function displayName(user: { name?: string | null; email?: string | null }): string {
  return (user.name || "").trim() || user.email || "";
}

export function avatarLetter(user: { name?: string | null; email?: string | null }): string {
  const first = Array.from(displayName(user))[0] ?? "?";
  return first.toLocaleUpperCase();
}
