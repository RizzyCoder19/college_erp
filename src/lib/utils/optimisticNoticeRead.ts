/** Apply a read marker immediately, then reconcile it with the server result. */
export async function confirmNoticeRead(
  request: () => Promise<{ success: boolean; error?: string }>,
  onPending: () => void,
  onConfirmed: () => void,
  onRejected: (message: string) => void
): Promise<void> {
  onPending();
  try {
    const result = await request();
    if (result.success) onConfirmed();
    else onRejected(result.error || "Could not mark this notice as read.");
  } catch {
    onRejected("Could not mark this notice as read.");
  }
}
