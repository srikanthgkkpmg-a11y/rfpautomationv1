// `rank` is the position among all reps, so a user outside the top 5 keeps their real rank.
export function selectRepLeaderboard<T extends { name: string; attainment: number }>(reps: T[], userName: string): (T & { rank: number })[] {
  const ranked = [...reps]
    .sort((a, b) => b.attainment - a.attainment || a.name.localeCompare(b.name))
    .map((rep, i) => ({ ...rep, rank: i + 1 }));
  const userIndex = ranked.findIndex((rep) => rep.name === userName);
  return userIndex >= 5 ? [...ranked.slice(0, 4), ranked[userIndex]] : ranked.slice(0, 5);
}
