import { LOL_MODES, type LolMode } from '@shared/types';
import { compact } from './answer';
import { download, registerMedia, releaseMedia } from './media';
import type { QuestionFactory } from './questions';

// Données officielles de Riot (Data Dragon), publiques et sans clé, en français.
const DDRAGON = 'https://ddragon.leagueoflegends.com';
const TTL_MS = 12 * 60 * 60_000;

interface Champion {
  id: string; // ex. « MonkeyKing »
  name: string; // ex. « Wukong »
  title: string;
}
interface Item {
  id: string;
  name: string;
}
interface LolData {
  version: string;
  champions: Champion[];
  items: Item[];
  at: number;
}

let cache: LolData | null = null;
let loading: Promise<LolData> | null = null;

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`Data Dragon ${res.status} sur ${url}`);
  return (await res.json()) as T;
}

/** Charge (et met en cache 12 h) la liste des champions et des objets dans la dernière version du jeu. */
export async function loadLol(): Promise<LolData> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache;
  loading ??= (async () => {
    try {
      const [version] = await getJson<string[]>(`${DDRAGON}/api/versions.json`);
      const [champs, items] = await Promise.all([
        getJson<{ data: Record<string, Champion> }>(`${DDRAGON}/cdn/${version}/data/fr_FR/champion.json`),
        getJson<{ data: Record<string, RawItem> }>(`${DDRAGON}/cdn/${version}/data/fr_FR/item.json`),
      ]);
      cache = {
        version,
        champions: Object.values(champs.data).map((c) => ({ id: c.id, name: c.name, title: c.title })),
        items: completedItems(items.data),
        at: Date.now(),
      };
      console.log(`🎮 LoL ${version} : ${cache.champions.length} champions, ${cache.items.length} objets`);
      return cache;
    } finally {
      loading = null;
    }
  })();
  return loading;
}

interface RawItem {
  name: string;
  gold?: { total?: number; purchasable?: boolean };
  maps?: Record<string, boolean>;
  into?: string[];
  requiredChampion?: string;
  requiredAlly?: string;
  inStore?: boolean;
  tags?: string[];
}

/** Objets complets achetables sur la Faille de l'invocateur, un seul par nom. */
function completedItems(data: Record<string, RawItem>): Item[] {
  const byName = new Map<string, Item>();
  for (const [id, it] of Object.entries(data)) {
    if (!it.maps?.['11'] || !it.gold?.purchasable || it.inStore === false) continue;
    if ((it.gold.total ?? 0) < 2000 || it.into?.length || it.requiredChampion || it.requiredAlly) continue;
    if (it.tags?.includes('Consumable') || it.tags?.includes('Trinket')) continue;
    const name = it.name.replace(/<[^>]+>/g, '').trim();
    if (name && !byName.has(name)) byName.set(name, { id, name });
  }
  return [...byName.values()];
}

/** Surnoms courants acceptés en plus du nom officiel. */
const CHAMPION_ALIASES: Record<string, string[]> = {
  Nunu: ['Nunu'],
  Renata: ['Renata'],
  JarvanIV: ['Jarvan', 'J4'],
  DrMundo: ['Mundo'],
  MasterYi: ['Yi', 'Master Yi'],
  MissFortune: ['MF'],
  TwistedFate: ['TF'],
  AurelionSol: ['Aurelion', 'ASol'],
  TahmKench: ['Tahm', 'Kench'],
  XinZhao: ['Xin'],
  LeeSin: ['Lee'],
  MonkeyKing: ['Wukong'],
  KogMaw: ['Kog'],
  Chogath: ['Cho'],
};

const modeMeta = (mode: LolMode) => LOL_MODES.find((m) => m.id === mode)!;
const SPELL_KEYS = ['Q', 'W', 'E', 'R'];

/** Fabriques de questions pour un mini-jeu LoL donné. */
export function lolQuestionFactories(mode: LolMode, data: LolData): QuestionFactory[] {
  const meta = modeMeta(mode);
  const base = { category: 'lol' as const, themeLabel: `LoL · ${meta.label}`, themeEmoji: meta.emoji };
  const championNames = new Set(data.champions.flatMap((c) => [c.name, ...(CHAMPION_ALIASES[c.id] ?? [])]).map(compact));
  const answersFor = (c: Champion) => [c.name, ...(CHAMPION_ALIASES[c.id] ?? []), c.id];
  const cdn = `${DDRAGON}/cdn/${data.version}`;

  if (mode === 'lol-objet') {
    const itemNames = new Set(data.items.map((i) => compact(i.name)));
    return data.items.map((item) => ({
      difficulty: 'moyen',
      make: (id) => {
        let media: string | undefined;
        const q = {
          id,
          answers: [item.name],
          rejects: itemNames,
          reveal: { text: item.name, image: undefined as string | undefined },
          public: { ...base, prompt: 'Comment s’appelle cet objet ?', imageStyle: 'icon' as const, image: undefined as string | undefined },
          async prepare() {
            media = registerMedia(await download(`${cdn}/img/item/${item.id}.png`), 'image/png');
            q.public.image = media;
          },
          dispose: () => releaseMedia(media),
        };
        return q;
      },
    }));
  }

  return data.champions.map((c) => ({
    difficulty: 'moyen',
    make: (id) => {
      if (mode === 'lol-titre') {
        return {
          id,
          answers: answersFor(c),
          rejects: championNames,
          reveal: { text: c.name, detail: c.title },
          public: { ...base, prompt: `Quel champion est surnommé « ${c.title} » ?` },
        };
      }

      let media: string | undefined;
      const q = {
        id,
        answers: answersFor(c),
        rejects: championNames,
        reveal: { text: c.name, detail: c.title as string | undefined },
        public: {
          ...base,
          prompt: mode === 'lol-splash' ? 'Quel est ce champion ?' : 'À quel champion appartient ce sort ?',
          imageStyle: (mode === 'lol-splash' ? 'splash' : 'icon') as 'splash' | 'icon',
          image: undefined as string | undefined,
          // Point de départ du zoom : plutôt au centre/haut de l'illustration, là où est le champion.
          zoom: mode === 'lol-splash' ? { x: 30 + Math.random() * 40, y: 20 + Math.random() * 35 } : undefined,
        },
        async prepare() {
          if (mode === 'lol-splash') {
            media = registerMedia(await download(`${DDRAGON}/cdn/img/champion/splash/${c.id}_0.jpg`), 'image/jpeg');
          } else {
            // Un sort au hasard (Q, W, E, R ou passif) : l'icône seule, sans son nom.
            const detail = await fetch(`${cdn}/data/fr_FR/champion/${c.id}.json`, { signal: AbortSignal.timeout(10_000) });
            const champ = ((await detail.json()) as { data: Record<string, ChampionDetail> }).data[c.id];
            const choices = [
              ...champ.spells.map((s, i) => ({ key: SPELL_KEYS[i], name: s.name, url: `${cdn}/img/spell/${s.image.full}` })),
              { key: 'Passif', name: champ.passive.name, url: `${cdn}/img/passive/${champ.passive.image.full}` },
            ];
            const spell = choices[Math.floor(Math.random() * choices.length)];
            media = registerMedia(await download(spell.url), 'image/png');
            q.public.prompt = `À quel champion appartient ce sort ? (${spell.key === 'Passif' ? 'passif' : `touche ${spell.key}`})`;
            q.reveal.detail = `${spell.key === 'Passif' ? 'Passif' : spell.key} : ${spell.name}`;
          }
          q.public.image = media;
        },
        dispose: () => releaseMedia(media),
      };
      return q;
    },
  }));
}

interface ChampionDetail {
  spells: { name: string; image: { full: string } }[];
  passive: { name: string; image: { full: string } };
}
