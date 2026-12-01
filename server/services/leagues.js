export async function createLeague(ownerId, { name, startDate, endDate }) {
  throw new Error(`createLeague is not implemented yet (${ownerId}, ${name}, ${startDate}, ${endDate})`);
}

export async function getLeaderboard(leagueId) {
  throw new Error(`getLeaderboard(${leagueId}) is not implemented yet`);
}
