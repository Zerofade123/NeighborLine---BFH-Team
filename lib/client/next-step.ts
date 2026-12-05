import type { StatusInfo } from "./status.ts";

export type FlowRole = "giver" | "recipient";

/** Explain who acts next without treating a suggestion or pending interest as a reservation. */
export function nextStepForStatus(status: StatusInfo, role: FlowRole): { title: string; description: string } {
  if (status.stopped) return { title: "This request has ended.", description: "Check My activity for the outcome. Choose another available item or post a new need if you still need help." };
  switch (status.step) {
    case "given":
      return { title: "All done.", description: "The handoff or need is complete. This record stays in My activity." };
    case "pickup":
      return role === "giver"
        ? { title: "Complete the handoff.", description: "Follow the private pickup plan. Mark the item given only after the recipient collects it." }
        : { title: "Follow the pickup plan.", description: "Check the saved time and public meeting place before heading out." };
    case "chosen":
      return role === "giver"
        ? { title: "Arrange pickup.", description: "Agree on a time and public meeting place, then save the private pickup plan here." }
        : { title: "Wait for the pickup plan.", description: "An item is reserved for you. The giver will save the pickup details in My activity, under Requesting." };
    case "requested":
      return role === "giver"
        ? { title: "Choose a recipient.", description: "Review eligible requests and accept one neighbor. That reserves the item for them." }
        : { title: "Wait for the giver.", description: "Your interest was sent. The item is not reserved until the giver accepts. Track the answer in My activity, under Requesting." };
    case "matched":
      return { title: "Review the suggestion.", description: "A match is a suggestion, not a reservation. If it fits, ask the giver for this item." };
    case "asked":
      return { title: "Wait for matches.", description: "Your need is posted. Ayllo checks new items for you. Review Matches or edit your need in My activity." };
    default:
      return role === "giver"
        ? { title: "Wait for interested neighbors.", description: "Your item is live. Review requests here when they arrive, then choose one recipient." }
        : { title: "Ask the giver.", description: "Check the item details, then ask for this item. The giver decides who receives it." };
  }
}
