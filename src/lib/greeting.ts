/** Time-aware, low-key greetings — never saccharine. */
export function greeting(date: Date): string {
  const h = date.getHours()
  if (h < 5) return 'A quiet hour for you'
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  if (h < 21) return 'Good evening'
  return 'Winding down'
}

export function greetingLine(name: string, date: Date): string {
  const g = greeting(date)
  return name ? `${g}, ${name}` : g
}
