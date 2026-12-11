/**
 * Small, honest pieces of copy — nothing here is data.
 *
 * These used to live beside the fictional demonstration dataset, which made a
 * piece of editorial writing look like it belonged to a fake account. They are
 * plain language shown to whoever is signed in.
 */

export const WELLNESS_MESSAGES = [
  'Your body keeps a rhythm even when your week refuses to.',
  'Small, kind observations become a pattern you can trust.',
  'Rest is part of the cycle, not a break from it.',
  'You do not have to feel the same every day. That is the design.',
  'A note to yourself today is a gift to next month\u2019s you.',
  'Attention, not control. That is the whole practice.',
  'Your energy has seasons. Let them be.',
]

/** Deterministic per person, so the line does not change on every render. */
export function dailyWellnessMessage(seed: string): string {
  const n = [...seed].reduce((acc, ch) => acc + ch.charCodeAt(0), 0)
  return WELLNESS_MESSAGES[n % WELLNESS_MESSAGES.length]
}
