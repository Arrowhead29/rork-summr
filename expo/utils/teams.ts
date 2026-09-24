/**
 * Teams, for the way a scanned bet names them: a professional team by its
 * nickname ("Toronto Blue Jays" → "Blue Jays", "PHI Phillies" → "Phillies"),
 * a college team by its school ("Ohio State Buckeyes" → "Ohio State"). And
 * for the league a slip is in when it doesn't say: the White Sox at the
 * Royals is baseball.
 *
 * Pure data and string matching — no React, no storage — so it's unit tested.
 */

export interface ProTeam {
  league: 'NFL' | 'NBA' | 'MLB' | 'NHL' | 'WNBA';
  nickname: string;
  /** Every way a book prints the city in front: "Tampa Bay", "TB", "TBR". */
  cities: string[];
  /** Other ways the nickname itself is printed: "D-backs", "A's". */
  aliases?: string[];
}

const T = (league: ProTeam['league'], nickname: string, cities: string, aliases?: string): ProTeam => ({
  league,
  nickname,
  cities: cities.split('|'),
  aliases: aliases ? aliases.split('|') : undefined,
});

/**
 * Every team in the big four and the WNBA, with the cities it has played in
 * lately — an old screenshot still says "Oakland Raiders".
 */
export const PRO_TEAMS: ProTeam[] = [
  // ------------------------------------------------------------------ NFL
  T('NFL', 'Cardinals', 'Arizona|ARI|AZ'),
  T('NFL', 'Falcons', 'Atlanta|ATL'),
  T('NFL', 'Ravens', 'Baltimore|BAL'),
  T('NFL', 'Bills', 'Buffalo|BUF'),
  T('NFL', 'Panthers', 'Carolina|CAR'),
  T('NFL', 'Bears', 'Chicago|CHI'),
  T('NFL', 'Bengals', 'Cincinnati|CIN'),
  T('NFL', 'Browns', 'Cleveland|CLE'),
  T('NFL', 'Cowboys', 'Dallas|DAL'),
  T('NFL', 'Broncos', 'Denver|DEN'),
  T('NFL', 'Lions', 'Detroit|DET'),
  T('NFL', 'Packers', 'Green Bay|GB|GNB'),
  T('NFL', 'Texans', 'Houston|HOU'),
  T('NFL', 'Colts', 'Indianapolis|IND'),
  T('NFL', 'Jaguars', 'Jacksonville|JAX|JAC'),
  T('NFL', 'Chiefs', 'Kansas City|KC|KAN'),
  T('NFL', 'Raiders', 'Las Vegas|LV|LVR|Oakland|OAK'),
  T('NFL', 'Chargers', 'Los Angeles|LA|LAC|San Diego|SD'),
  T('NFL', 'Rams', 'Los Angeles|LA|LAR|St Louis|STL'),
  T('NFL', 'Dolphins', 'Miami|MIA'),
  T('NFL', 'Vikings', 'Minnesota|MIN'),
  T('NFL', 'Patriots', 'New England|NE'),
  T('NFL', 'Saints', 'New Orleans|NO|NOR'),
  T('NFL', 'Giants', 'New York|NY|NYG'),
  T('NFL', 'Jets', 'New York|NY|NYJ'),
  T('NFL', 'Eagles', 'Philadelphia|PHI'),
  T('NFL', 'Steelers', 'Pittsburgh|PIT'),
  T('NFL', '49ers', 'San Francisco|SF', 'Niners'),
  T('NFL', 'Seahawks', 'Seattle|SEA'),
  T('NFL', 'Buccaneers', 'Tampa Bay|Tampa|TB', 'Bucs'),
  T('NFL', 'Titans', 'Tennessee|TEN'),
  T('NFL', 'Commanders', 'Washington|WAS|WSH'),

  // ------------------------------------------------------------------ NBA
  T('NBA', 'Hawks', 'Atlanta|ATL'),
  T('NBA', 'Celtics', 'Boston|BOS'),
  T('NBA', 'Nets', 'Brooklyn|BKN|BRK|New Jersey|NJ'),
  T('NBA', 'Hornets', 'Charlotte|CHA|CHO'),
  T('NBA', 'Bulls', 'Chicago|CHI'),
  T('NBA', 'Cavaliers', 'Cleveland|CLE', 'Cavs'),
  T('NBA', 'Mavericks', 'Dallas|DAL', 'Mavs'),
  T('NBA', 'Nuggets', 'Denver|DEN'),
  T('NBA', 'Pistons', 'Detroit|DET'),
  T('NBA', 'Warriors', 'Golden State|GS|GSW'),
  T('NBA', 'Rockets', 'Houston|HOU'),
  T('NBA', 'Pacers', 'Indiana|IND'),
  T('NBA', 'Clippers', 'Los Angeles|LA|LAC'),
  T('NBA', 'Lakers', 'Los Angeles|LA|LAL'),
  T('NBA', 'Grizzlies', 'Memphis|MEM|Vancouver'),
  T('NBA', 'Heat', 'Miami|MIA'),
  T('NBA', 'Bucks', 'Milwaukee|MIL'),
  T('NBA', 'Timberwolves', 'Minnesota|MIN', 'Wolves'),
  T('NBA', 'Pelicans', 'New Orleans|NO|NOP'),
  T('NBA', 'Knicks', 'New York|NY|NYK'),
  T('NBA', 'Thunder', 'Oklahoma City|OKC'),
  T('NBA', 'Magic', 'Orlando|ORL'),
  T('NBA', '76ers', 'Philadelphia|PHI', 'Sixers'),
  T('NBA', 'Suns', 'Phoenix|PHX|PHO'),
  T('NBA', 'Trail Blazers', 'Portland|POR', 'Blazers'),
  T('NBA', 'Kings', 'Sacramento|SAC'),
  T('NBA', 'Spurs', 'San Antonio|SA|SAS'),
  T('NBA', 'Raptors', 'Toronto|TOR'),
  T('NBA', 'Jazz', 'Utah|UTA|UTAH'),
  T('NBA', 'Wizards', 'Washington|WAS|WSH'),

  // ------------------------------------------------------------------ MLB
  T('MLB', 'Diamondbacks', 'Arizona|ARI|AZ', 'D-backs|Dbacks'),
  T('MLB', 'Braves', 'Atlanta|ATL'),
  T('MLB', 'Orioles', 'Baltimore|BAL'),
  T('MLB', 'Red Sox', 'Boston|BOS'),
  T('MLB', 'Cubs', 'Chicago|CHI|CHC'),
  T('MLB', 'White Sox', 'Chicago|CHI|CWS|CHW'),
  T('MLB', 'Reds', 'Cincinnati|CIN'),
  T('MLB', 'Guardians', 'Cleveland|CLE'),
  T('MLB', 'Rockies', 'Colorado|COL'),
  T('MLB', 'Tigers', 'Detroit|DET'),
  T('MLB', 'Astros', 'Houston|HOU'),
  T('MLB', 'Royals', 'Kansas City|KC|KAN'),
  T('MLB', 'Angels', 'Los Angeles|LA|LAA|Anaheim|ANA'),
  T('MLB', 'Dodgers', 'Los Angeles|LA|LAD'),
  T('MLB', 'Marlins', 'Miami|MIA|Florida|FLA'),
  T('MLB', 'Brewers', 'Milwaukee|MIL'),
  T('MLB', 'Twins', 'Minnesota|MIN'),
  T('MLB', 'Mets', 'New York|NY|NYM'),
  T('MLB', 'Yankees', 'New York|NY|NYY'),
  T('MLB', 'Athletics', 'Oakland|OAK|ATH|Sacramento|SAC|Las Vegas|LV', "A's"),
  T('MLB', 'Phillies', 'Philadelphia|PHI'),
  T('MLB', 'Pirates', 'Pittsburgh|PIT'),
  T('MLB', 'Padres', 'San Diego|SD'),
  T('MLB', 'Giants', 'San Francisco|SF'),
  T('MLB', 'Mariners', 'Seattle|SEA'),
  T('MLB', 'Cardinals', 'St Louis|STL'),
  T('MLB', 'Rays', 'Tampa Bay|Tampa|TB|TBR'),
  T('MLB', 'Rangers', 'Texas|TEX'),
  T('MLB', 'Blue Jays', 'Toronto|TOR', 'Jays'),
  T('MLB', 'Nationals', 'Washington|WAS|WSH', 'Nats'),

  // ------------------------------------------------------------------ NHL
  T('NHL', 'Ducks', 'Anaheim|ANA'),
  T('NHL', 'Bruins', 'Boston|BOS'),
  T('NHL', 'Sabres', 'Buffalo|BUF'),
  T('NHL', 'Flames', 'Calgary|CGY'),
  T('NHL', 'Hurricanes', 'Carolina|CAR', 'Canes'),
  T('NHL', 'Blackhawks', 'Chicago|CHI'),
  T('NHL', 'Avalanche', 'Colorado|COL', 'Avs'),
  T('NHL', 'Blue Jackets', 'Columbus|CBJ|CLB'),
  T('NHL', 'Stars', 'Dallas|DAL'),
  T('NHL', 'Red Wings', 'Detroit|DET'),
  T('NHL', 'Oilers', 'Edmonton|EDM'),
  T('NHL', 'Panthers', 'Florida|FLA'),
  T('NHL', 'Kings', 'Los Angeles|LA|LAK'),
  T('NHL', 'Wild', 'Minnesota|MIN'),
  T('NHL', 'Canadiens', 'Montreal|Montréal|MTL|MON', 'Habs'),
  T('NHL', 'Predators', 'Nashville|NSH|NAS', 'Preds'),
  T('NHL', 'Devils', 'New Jersey|NJ|NJD'),
  T('NHL', 'Islanders', 'New York|NY|NYI'),
  T('NHL', 'Rangers', 'New York|NY|NYR'),
  T('NHL', 'Senators', 'Ottawa|OTT', 'Sens'),
  T('NHL', 'Flyers', 'Philadelphia|PHI'),
  T('NHL', 'Penguins', 'Pittsburgh|PIT', 'Pens'),
  T('NHL', 'Sharks', 'San Jose|SJ|SJS'),
  T('NHL', 'Kraken', 'Seattle|SEA'),
  T('NHL', 'Blues', 'St Louis|STL'),
  T('NHL', 'Lightning', 'Tampa Bay|Tampa|TB|TBL', 'Bolts'),
  T('NHL', 'Maple Leafs', 'Toronto|TOR', 'Leafs'),
  T('NHL', 'Mammoth', 'Utah|UTA'),
  T('NHL', 'Canucks', 'Vancouver|VAN'),
  T('NHL', 'Golden Knights', 'Vegas|Las Vegas|VGK|LV'),
  T('NHL', 'Capitals', 'Washington|WAS|WSH', 'Caps'),
  T('NHL', 'Jets', 'Winnipeg|WPG|WIN'),
  T('NHL', 'Coyotes', 'Arizona|ARI'),

  // ----------------------------------------------------------------- WNBA
  T('WNBA', 'Dream', 'Atlanta|ATL'),
  T('WNBA', 'Sky', 'Chicago|CHI'),
  T('WNBA', 'Sun', 'Connecticut|CON|CONN|CT'),
  T('WNBA', 'Wings', 'Dallas|DAL'),
  T('WNBA', 'Valkyries', 'Golden State|GS|GSV'),
  T('WNBA', 'Fever', 'Indiana|IND'),
  T('WNBA', 'Aces', 'Las Vegas|LV|LVA'),
  T('WNBA', 'Sparks', 'Los Angeles|LA|LAS'),
  T('WNBA', 'Lynx', 'Minnesota|MIN'),
  T('WNBA', 'Liberty', 'New York|NY|NYL'),
  T('WNBA', 'Mercury', 'Phoenix|PHX|PHO'),
  T('WNBA', 'Fire', 'Portland|POR'),
  T('WNBA', 'Storm', 'Seattle|SEA'),
  T('WNBA', 'Tempo', 'Toronto|TOR'),
  T('WNBA', 'Mystics', 'Washington|WAS|WSH'),
];

/**
 * College nicknames, for taking one off the end of a school's name:
 * "Alabama Crimson Tide" is Alabama. Only ever used on a team's own bet, so
 * a player can't lose half his name to it.
 */
const COLLEGE_NICKNAMES = [
  // Football, FBS
  'Buckeyes', 'Wolverines', 'Spartans', 'Nittany Lions', 'Hawkeyes', 'Badgers', 'Golden Gophers',
  'Gophers', 'Cornhuskers', 'Huskers', 'Fighting Illini', 'Illini', 'Boilermakers', 'Hoosiers',
  'Terrapins', 'Terps', 'Scarlet Knights', 'Wildcats', 'Bruins', 'Trojans', 'Ducks', 'Huskies',
  'Crimson Tide', 'Tigers', 'Bulldogs', 'Gators', 'Volunteers', 'Vols', 'Gamecocks', 'Razorbacks',
  'Rebels', 'Aggies', 'Commodores', 'Longhorns', 'Sooners', 'Seminoles', 'Noles', 'Hurricanes',
  'Canes', 'Yellow Jackets', 'Cavaliers', 'Hokies', 'Tar Heels', 'Wolfpack', 'Blue Devils',
  'Demon Deacons', 'Cardinals', 'Orange', 'Panthers', 'Fighting Irish', 'Eagles', 'Golden Bears',
  'Cardinal', 'Mustangs', 'Utes', 'Sun Devils', 'Buffaloes', 'Buffs', 'Cougars', 'Bearcats',
  'Horned Frogs', 'Red Raiders', 'Bears', 'Cyclones', 'Jayhawks', 'Mountaineers', 'Knights',
  'Cowboys', 'Broncos', 'Aztecs', 'Rams', 'Falcons', 'Lobos', 'Wolf Pack', 'Rainbow Warriors',
  'Beavers', 'Mean Green', 'Roadrunners', 'Owls', 'Golden Hurricane', 'Green Wave', 'Blazers',
  'Pirates', '49ers', 'Bulls', 'Midshipmen', 'Black Knights', 'Golden Eagles', 'Thundering Herd',
  'Chanticleers', 'Monarchs', 'Dukes', "Ragin' Cajuns", 'Ragin Cajuns', 'Warhawks', 'Red Wolves',
  'Jaguars', 'Bobcats', 'Hilltoppers', 'Blue Raiders', 'Flames', 'Bearkats', 'Miners', 'Rockets',
  'Zips', 'Golden Flashes', 'Chippewas', 'RedHawks', 'Minutemen', 'Blue Hens', 'Hornets',
  // FCS, and the other sports' regulars
  'Bison', 'Jackrabbits', 'Grizzlies', 'Coyotes', 'Fighting Hawks', 'Salukis', 'Leathernecks',
  'Sycamores', 'Redbirds', 'Phoenix', 'Tribe', 'Seahawks', 'Paladins', 'Catamounts', 'Mocs',
  'Terriers', 'Keydets', 'Buccaneers', 'Bengals', 'Vandals', 'Lumberjacks', 'Thunderbirds',
  'Lions', 'Gaels', 'Crusaders', 'Big Green', 'Big Red', 'Crimson', 'Quakers', 'Colonials',
  'Pride', 'Dragons', 'Musketeers', 'Friars', 'Hoyas', 'Red Storm', 'Blue Demons', 'Bluejays',
  'Shockers', 'Billikens', 'Flyers', 'Explorers', 'Bonnies', 'Spiders', 'Hawks', 'Toreros',
  'Waves', 'Dons', 'Pilots', 'Titans', 'Anteaters', 'Gauchos', 'Highlanders', 'Matadors',
  'Tritons', 'Racers', 'Ramblers', 'Antelopes', 'Norse', 'Penguins', 'Vikings', 'Mastodons',
  'Golden Grizzlies', 'Purple Aces', 'Beacons', 'Braves', 'Mavericks', 'Roos', 'Tommies',
  'Pioneers', 'Hatters', 'Dolphins', 'Ospreys', 'Seawolves', 'Retrievers', 'Great Danes',
  'River Hawks', 'Black Bears', 'Patriots', 'Lakers', 'Nanooks', 'Chargers', 'Golden Lions',
  'Delta Devils', 'Jaspers', 'Stags', 'Peacocks', 'Red Foxes', 'Purple Eagles', 'Greyhounds',
  'Mountain Hawks', 'Leopards', 'Pride', 'Warriors', 'Lancers', 'Blue Hose', 'Buccaneers',
  'Skyhawks', 'Governors', 'Ravens', 'Hornets', 'Tigers', 'Wolves', 'Aggies', 'Lobos',
];

const norm = (s: string) => s.toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim();

/** Nickname (and alias), lowercased → the teams going by it. */
const BY_NICKNAME = new Map<string, ProTeam[]>();
/** Aliases, lowercased: "Bolts", "Wolves" — which other leagues' teams go by too. */
const ALIASES = new Set<string>();
PRO_TEAMS.forEach(team => {
  [team.nickname, ...(team.aliases ?? [])].forEach(n => {
    const key = norm(n);
    BY_NICKNAME.set(key, [...(BY_NICKNAME.get(key) ?? []), team]);
  });
  team.aliases?.forEach(a => ALIASES.add(norm(a)));
});

/** The leagues the table has. */
const TABLE_LEAGUES = new Set<string>(PRO_TEAMS.map(t => t.league));

/** A college league: "NCAAF", "NCAAM", "NCAA Softball", "College Football". */
const COLLEGE_LEAGUE_RE = /^ncaa|college/i;

/**
 * Pros outside the big four whose nicknames a college has too — "New York
 * Red Bulls", "BC Lions" — so a slip that doesn't say its league doesn't cut
 * them down to a city.
 */
const OTHER_PROS = new Set([
  'new york red bulls', 'ny red bulls', 'orlando pride', 'bc lions', 'michigan panthers',
  'hershey bears', 'providence bruins', 'chicago red stars',
].map(norm));

const MASCOTS = Array.from(new Set(COLLEGE_NICKNAMES.map(norm)))
  .sort((a, b) => b.length - a.length);

/**
 * The professional team a name is: its city (or the book's abbreviation of
 * it) and its nickname, "Toronto Blue Jays", "TOR Blue Jays" — or the
 * nickname alone, when only one team goes by it. `leagues` narrows a name more
 * than one league has ("Giants" is the NFL's and baseball's).
 */
export function findProTeam(name: string, leagues?: readonly string[]): ProTeam | null {
  const full = norm(name);
  const words = full.split(' ');
  const inLeague = (t: ProTeam) => !leagues || leagues.length === 0 || leagues.includes(t.league);
  // Nicknames run one or two words: "Rays", "Blue Jays".
  for (const take of [2, 1]) {
    if (words.length < take) continue;
    const nick = words.slice(-take).join(' ');
    const teams = (BY_NICKNAME.get(nick) ?? []).filter(inLeague);
    if (teams.length === 0) continue;
    const city = words.slice(0, -take).join(' ');
    if (city === '') {
      // A nickname alone only if one team has it — and a shortened one
      // ("Bolts", "Wolves") only in the team's own league, since another
      // league's team may go by it.
      if (teams.length !== 1) continue;
      if (ALIASES.has(nick) && !(leagues && leagues.includes(teams[0].league))) continue;
      return teams[0];
    }
    const hit = teams.find(t => t.cities.some(c => norm(c) === city));
    if (hit) return hit;
  }
  return null;
}

/** The school a college team's name leaves once its nickname is off: "Ohio State Buckeyes" → "Ohio State". */
function collegeSchool(name: string): string | null {
  const full = norm(name);
  for (const mascot of MASCOTS) {
    if (!full.endsWith(` ${mascot}`)) continue;
    const school = name.trim().slice(0, name.trim().length - mascot.length).trim();
    // Words to stand on its own: not a stray letter or an abbreviation's last part.
    return /[a-z]{2}/i.test(school) ? school : null;
  }
  return null;
}

/**
 * A team the way a scanned bet names it: a pro team by its nickname, a college
 * team by its school. `teamBet` says the bet is on the team itself — a
 * moneyline, a spread, a team total — which is the only time a college
 * nickname is taken off, so that no player's name is ever cut short.
 * Anything it doesn't know comes back as it came.
 */
export function standardTeamName(name: string, teamBet: boolean, leagues?: readonly string[]): string {
  return standardTeamNameTraced(name, teamBet, leagues).name;
}

/** The same, saying which rule gave it: a pro team's nickname, or a college's school. */
export function standardTeamNameTraced(
  name: string,
  teamBet: boolean,
  leagues?: readonly string[],
): { name: string; rule: 'proTeam' | 'college' | null } {
  // A bet's league, when it's one the table has, is the only one looked in:
  // an NFL bet's "Bolts" are the Chargers, not the Lightning.
  const known = (leagues ?? []).filter(l => TABLE_LEAGUES.has(l));
  const pro = findProTeam(name, known.length > 0 ? known : undefined);
  if (pro) return { name: pro.nickname, rule: pro.nickname === name.trim() ? null : 'proTeam' };
  if (!teamBet) return { name, rule: null };
  // A college's nickname comes off only in a college league — or where the
  // league isn't known, and the team isn't a pro that shares one.
  const given = (leagues ?? []).filter(l => l.trim() !== '');
  const college = given.length === 0 ? !OTHER_PROS.has(norm(name)) : given.some(l => COLLEGE_LEAGUE_RE.test(l));
  const school = college ? collegeSchool(name) : null;
  return school ? { name: school, rule: 'college' } : { name, rule: null };
}

/** Whether `name` is a pro team's nickname exactly as the standard has it: "Blue Jays". */
export function isProNickname(name: string): boolean {
  return PRO_TEAMS.some(t => t.nickname.toLowerCase() === name.trim().toLowerCase());
}

/**
 * The league the named teams play in, when they all agree on one: the White
 * Sox and the Royals are MLB. A name no team has, or one several leagues
 * share with nothing to tell them apart, says nothing.
 */
export function leagueOfTeams(names: readonly string[]): ProTeam['league'] | null {
  let league: ProTeam['league'] | null = null;
  for (const name of names) {
    const team = findProTeam(name);
    if (!team) continue;
    if (league && league !== team.league) return null;
    league = team.league;
  }
  return league;
}

/**
 * A game named inside a longer line — "Ben Rice 1+ Home Runs TB Rays at NY
 * Yankees (Was +420)" — as its two teams, when both are ones this knows.
 */
export function gameInText(text: string): [string, string] | null {
  const at = /\s(?:@|at|vs\.?|v\.?)\s/i.exec(text);
  if (!at) return null;
  const before = text.slice(0, at.index).trim().split(/\s+/);
  const after = text.slice(at.index + at[0].length).replace(/\(.*$/, '').trim().split(/\s+/);
  let away: string | null = null;
  for (let take = Math.min(4, before.length); take >= 1 && !away; take--) {
    const name = before.slice(-take).join(' ');
    if (findProTeam(name)) away = name;
  }
  let home: string | null = null;
  for (let take = Math.min(4, after.length); take >= 1 && !home; take--) {
    const name = after.slice(0, take).join(' ');
    if (findProTeam(name)) home = name;
  }
  return away && home ? [away, home] : null;
}
