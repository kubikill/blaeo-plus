export function splitArrayIntoChunks(array: Array<any>, chunkSize: number) {
  if (chunkSize <= 0) {
    throw new Error("Chunk size must be 1 or higher");
  }

  let chunks = [];

  for (let i = 0; i < array.length; i += chunkSize) {
    chunks.push(array.slice(i, i + chunkSize));
  }

  return chunks;
}

export function isObject(item: any) {
  return item && typeof item === "object" && !Array.isArray(item);
}

export function mergeDeep(target: any, ...sources: any[]) {
  if (!sources.length) return target;
  const source = sources.shift();

  if (isObject(target) && isObject(source)) {
    for (const key in source) {
      if (isObject(source[key])) {
        if (!target[key]) Object.assign(target, { [key]: {} });
        mergeDeep(target[key], source[key]);
      } else {
        Object.assign(target, { [key]: source[key] });
      }
    }
  }

  return mergeDeep(target, ...sources);
}

export function removeNodeIfExists(selectors: string) {
  const querySelectorResult = document.querySelector(selectors);

  if (querySelectorResult) {
    querySelectorResult.remove();
  }
}

export function removeAllNodesIfExist(selectors: string) {
  const querySelectorResult = document.querySelectorAll(selectors);

  querySelectorResult.forEach((element) => {
    element.remove();
  });
}

export function getAuthenticityToken(): string {
  const authenticityTokenElement = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]');

  if (authenticityTokenElement) {
    return authenticityTokenElement.content;
  }

  return "";
}

export function reformatBlaeoGameListToSteamIdColumn(blaeoGameList: BlaeoGamesJson): BlaeoGamesSteamIdJson {
  const gameList: any = {};

  for (let game of blaeoGameList) {
    gameList[game.steam_id.toString()] = game;
  }

  return gameList;
}

export function tryJsonParse<T>(jsonString: string, fallbackValue: T): T {
  try {
    return JSON.parse(jsonString) as T;
  } catch (error) {
    console.error("Failed to parse JSON! Using fallback!", error);
    return fallbackValue;
  }
}

const htmlEscapes: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => htmlEscapes[char]);
}

export function stripLeadingArticle(title: string): string {
  return title.replace(/^(?:a|the)\s+/i, "");
}

export function progressClass(progress: string | undefined): string {
  return (progress || "uncategorized").replaceAll(" ", "-");
}

export function formatDuration(seconds: number, sampleCount = Infinity): string {
  const countWarning = sampleCount <= 10 ? "!" : sampleCount <= 100 ? "~" : "";

  return `${countWarning}${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}min`;
}

const MINUTES_PER_MONTH = 730 * 60;

const LONG_DURATION_UNITS = [
  { label: "y", minutes: 12 * MINUTES_PER_MONTH },
  { label: "mo", minutes: MINUTES_PER_MONTH },
  { label: "d", minutes: 24 * 60 },
  { label: "h", minutes: 60 },
  { label: "min", minutes: 1 },
];

export function formatLongDuration(seconds: number): string {
  let remainingMinutes = Math.floor(seconds / 60);
  const units = remainingMinutes < MINUTES_PER_MONTH ? LONG_DURATION_UNITS : LONG_DURATION_UNITS.slice(0, -1);
  const parts: string[] = [];

  for (const { label, minutes } of units) {
    const amount = Math.floor(remainingMinutes / minutes);
    remainingMinutes %= minutes;

    if (amount > 0) {
      parts.push(`${amount}${label}`);
    }
  }

  return parts.join(" ") || "0h";
}
