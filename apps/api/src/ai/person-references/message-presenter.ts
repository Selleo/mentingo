import { personTokens } from "./ai-person-references.service";

/** Read-side projection for chat responses. Never persist these labels in the conversation. */
export async function messagePresenter(
  texts: string[],
  loadLabels: () => Promise<{ ref: string; displayName: string }[]>,
) {
  const labels = new Map<string, string>();
  if (texts.some((text) => personTokens(text).length > 0)) {
    for (const person of await loadLabels()) labels.set(person.ref, person.displayName);
  }
  return <Message extends { text: string }>(message: Message) => ({
    ...message,
    mentions: personTokens(message.text).flatMap((ref) => {
      const displayName = labels.get(ref);
      return displayName ? [{ ref, displayName }] : [];
    }),
  });
}
