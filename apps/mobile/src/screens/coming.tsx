import { Headline, Muted, Screen } from "@/ui";

/** A tab whose board is built next. Replace the route file's content with the real screen. */
export function Coming({ title, board }: { title: string; board: string }) {
  return (
    <Screen>
      <Headline size={31}>{title}</Headline>
      <Muted style={{ marginTop: 8 }}>Board {board} is built next.</Muted>
    </Screen>
  );
}
