import { findSteamId, getLinuxAnchorColumn, hasExtraPlaytimeColumn, hasLeadingIndexColumn } from "@/lib/gameTable";
import { whenGamesDecorated } from "@/lib/gameRows";
import { getHltbGame } from "@/lib/hltbService";
import { getList } from "@/lib/listService";
import { gmRequest } from "@/lib/request";
import { getSteamHuntersTime } from "@/lib/steamHunters";
import { options } from "@/lib/store.svelte";
import { formatDuration, formatLongDuration, removeAllNodesIfExist } from "@/lib/utilities";
import { getGamesContainer, type GamesContainer } from "@/lib/waitUntilGamesContainerLoaded";
import { enabledColumns, type HltbColumn } from "./hltbTimes";

type GameTotalsEntry = {
  element: HTMLElement;
  steamId: number | undefined;
  playtime: number | undefined;
  monthPlaytime: number | undefined;
  unlocked: number;
  achievements: number;
  hltb: (number | undefined)[];
  steamHunters: number | undefined;
};

type TimeTotal = { seconds: number; count: number };

type Totals = {
  games: number;
  unlocked: number;
  achievements: number;
  playtime: TimeTotal;
  monthPlaytime: TimeTotal;
  hltb: TimeTotal[];
  steamHunters: TimeTotal;
};

type TotalsState = {
  gamesContainer: GamesContainer;
  entries: GameTotalsEntry[];
  hltbColumns: HltbColumn[];
  oneColumnMode: boolean;
  showSteamHunters: boolean;
  output: HTMLElement;
  playtimeMessage: string;
};

let state: TotalsState | null = null;

function readTableTime(row: HTMLElement, column: number): number | undefined {
  const minutes = (row.children[column] as HTMLElement | undefined)?.dataset.value;

  return minutes === undefined ? undefined : Number(minutes) * 60;
}

function readEntry(element: HTMLElement, type: GamesContainer["type"], playtimeIndex: number, hltbColumns: HltbColumn[]): GameTotalsEntry {
  const steamId = findSteamId(element);
  const achievementsText = element.querySelector(type === "table" ? ".achievements" : type === "list" ? ".media-body" : ".caption")?.textContent ?? "";
  const [, unlocked = 0, achievements = 0] = achievementsText.match(type === "table" ? /(\d+) of (\d+)/ : /(\d+) of (\d+) achievement/) ?? [];
  const hltbGame = steamId === undefined ? null : getHltbGame(steamId);
  const hasSingleplayer = hltbGame?.type.includes("sp");

  return {
    element,
    steamId,
    playtime: type === "table" ? readTableTime(element, playtimeIndex) : undefined,
    monthPlaytime: type === "table" ? readTableTime(element, playtimeIndex - 1) : undefined,
    unlocked: Number(unlocked),
    achievements: Number(achievements),
    hltb: hltbColumns.map(({ field }) => (hasSingleplayer ? hltbGame?.[field] : undefined)),
    steamHunters: steamId === undefined ? undefined : getSteamHuntersTime(steamId),
  };
}

function addTime(total: TimeTotal, seconds: number | undefined) {
  if (seconds !== undefined && seconds >= 0) {
    total.seconds += seconds;
    total.count++;
  }
}

function calculateTotals({ entries, hltbColumns }: TotalsState): Totals {
  const emptyTime = (): TimeTotal => ({ seconds: 0, count: 0 });
  const totals: Totals = { games: 0, unlocked: 0, achievements: 0, playtime: emptyTime(), monthPlaytime: emptyTime(), hltb: hltbColumns.map(emptyTime), steamHunters: emptyTime() };

  for (const { element, playtime, monthPlaytime, unlocked, achievements, hltb, steamHunters } of entries) {
    if (!element.checkVisibility()) {
      continue;
    }

    totals.games++;
    totals.unlocked += unlocked;
    totals.achievements += achievements;
    addTime(totals.playtime, playtime);
    addTime(totals.monthPlaytime, monthPlaytime);
    hltb.forEach((time, index) => addTime(totals.hltb[index], time || undefined));
    addTime(totals.steamHunters, steamHunters);
  }

  return totals;
}

function formatGameCount(count: number): string {
  return `${count} game${count === 1 ? "" : "s"}`;
}

function formatAchievementPercent({ unlocked, achievements }: Totals): string {
  return `${achievements ? Math.round((unlocked / achievements) * 100) : 0}%`;
}

function timeTitle({ seconds, count }: TimeTotal, totals: Totals): string {
  return `${formatDuration(seconds)}, based on ${count} of ${formatGameCount(totals.games)} with a known time`;
}

function getTableHtml({ gamesContainer, hltbColumns, oneColumnMode }: TotalsState, totals: Totals): string {
  const headerRow = gamesContainer.container.querySelector("tr");
  const nameIndex = hasLeadingIndexColumn(headerRow) ? 1 : 0;
  const playtimeIndex = getLinuxAnchorColumn(headerRow) - 1;
  const hasMonthPlaytime = hasExtraPlaytimeColumn(headerRow);
  const timeCell = (time: TimeTotal) => `<td class="text-right" title="${timeTitle(time, totals)}">${formatLongDuration(time.seconds)}</td>`;
  let hltbIndex = 0;

  const cells = Array.from(headerRow?.children ?? [], (header, index) => {
    if (index === nameIndex) {
      return `<td>Total (${formatGameCount(totals.games)})</td>`;
    }

    if (index === nameIndex + 1) {
      return `<td class="achievements"><span>${formatAchievementPercent(totals)}</span> <span>(${totals.unlocked} of ${totals.achievements})</span></td>`;
    }

    if (index === playtimeIndex) {
      return timeCell(totals.playtime);
    }

    if (hasMonthPlaytime && index === playtimeIndex - 1) {
      return timeCell(totals.monthPlaytime);
    }

    if (header.classList.contains("bp-steamhunters-element")) {
      return timeCell(totals.steamHunters);
    }

    if (header.classList.contains("bp-hltb-element")) {
      if (oneColumnMode) {
        const times = hltbColumns.map(
          ({ label }, column) => `<div class="bp-hltb-one-column" title="${timeTitle(totals.hltb[column], totals)}"><span class="bp-hltb-one-column-label">${label}:</span> ${formatLongDuration(totals.hltb[column].seconds)}</div>`,
        );
        return `<td class="text-right">${times.join("")}</td>`;
      }

      return timeCell(totals.hltb[hltbIndex++]);
    }

    return "<td></td>";
  });

  return `<tr>${cells.join("")}</tr>`;
}

function getSectionHtml({ hltbColumns, showSteamHunters, playtimeMessage }: TotalsState, totals: Totals): string {
  const timeStat = (label: string, time: TimeTotal) => ({ label, value: formatLongDuration(time.seconds), title: timeTitle(time, totals) });
  const stats = [
    playtimeMessage ? { label: "Playtime", value: playtimeMessage, title: "" } : timeStat("Playtime", totals.playtime),
    { label: "Achievements", value: `${totals.unlocked} of ${totals.achievements} (${formatAchievementPercent(totals)})`, title: "" },
  ];

  hltbColumns.forEach(({ header }, index) => stats.push(timeStat(header, totals.hltb[index])));

  if (showSteamHunters) {
    stats.push(timeStat("SH 100% achievements median", totals.steamHunters));
  }

  const items = stats.map(({ label, value, title }) => `<div title="${title}"><dt>${label}</dt><dd>${value}</dd></div>`);

  return `<h4>Total (${formatGameCount(totals.games)})</h4><dl>${items.join("")}</dl>`;
}

export function updateTotals() {
  if (!state) {
    return;
  }

  const totals = calculateTotals(state);
  state.output.innerHTML = state.gamesContainer.type === "table" ? getTableHtml(state, totals) : getSectionHtml(state, totals);
}

async function fetchPlaytimes(): Promise<Map<number, number>> {
  const { pathname } = window.location;
  const listId = pathname.match(/^\/lists\/(\w+)/)?.[1];
  let games: { steam_id: number; playtime: number }[];

  if (listId) {
    games = (await getList(listId)).games;
  } else {
    const gamesPath = pathname.match(/^\/users\/[^/]+\/games(?:\/(?:wont-play|never-played|unfinished|beaten|completed)(?=\/?$))?/)?.[0];

    if (!gamesPath) {
      throw new Error("This page has no game data to load playtimes from");
    }

    const url = `https://www.backlog-assassins.net${gamesPath}.json`;
    games = (await gmRequest({ method: "GET", url, responseType: "json" })).response.games;
  }

  return new Map(games.map((game) => [game.steam_id, game.playtime * 60]));
}

async function loadPlaytimes(current: TotalsState, request: Promise<Map<number, number>>) {
  try {
    const playtimes = await request;

    for (const entry of current.entries) {
      entry.playtime = entry.steamId === undefined ? undefined : playtimes.get(entry.steamId);
    }

    current.playtimeMessage = "";
  } catch (error) {
    current.playtimeMessage = "Unavailable";
    console.error("BLAEO+: failed to load playtimes for totals", error);
  }

  if (state === current) {
    updateTotals();
  }
}

function insertOutput({ type, container }: GamesContainer): HTMLElement {
  const output = document.createElement(type === "table" ? "tfoot" : "div");
  output.className = "bp-totals";

  if (type === "table" || container.id === "main") {
    container.append(output);
  } else {
    container.after(output);
  }

  return output;
}

function handleProgressBarClick(event: Event) {
  if ((event.target as Element).closest(".list-progress")) {
    updateTotals();
  }
}

export async function initTotals() {
  const gamesContainer = getGamesContainer();

  if (!gamesContainer || document.querySelector("ul#list[data-sortable]")) {
    return;
  }

  const { hltbIntegration, steamHuntersIntegration } = options.modules.games;
  const hltbColumns = enabledColumns;
  const { oneColumnMode } = hltbIntegration;
  const showSteamHunters = steamHuntersIntegration.enabled;

  const { type, container } = gamesContainer;
  const playtimesRequest = type === "table" ? null : fetchPlaytimes();
  playtimesRequest?.catch(() => {});

  await whenGamesDecorated();

  const playtimeIndex = getLinuxAnchorColumn(container.querySelector("tr")) - 1;
  const entries = Array.from(container.querySelectorAll<HTMLElement>(".game"), (game) => readEntry(game, type, playtimeIndex, hltbColumns));

  state = { gamesContainer, entries, hltbColumns, oneColumnMode, showSteamHunters, output: insertOutput(gamesContainer), playtimeMessage: "Loading..." };
  updateTotals();

  document.querySelector("#main")?.addEventListener("click", handleProgressBarClick);

  if (playtimesRequest) {
    await loadPlaytimes(state, playtimesRequest);
  }
}

export function cleanupTotals() {
  state = null;
  removeAllNodesIfExist(".bp-totals");
}
